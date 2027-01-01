import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  Optional,
  Logger,
} from '@nestjs/common';
import { DatabaseService } from '../../common/database/database.service';
import { OutboxDispatcher } from '../../common/outbox/outbox-dispatcher.service';
import {
  masterOrders,
  orders,
  orderItems,
  orderFinancialBreakdown,
  orderStatusHistory,
} from './orders.schema';
import { shipments, shipmentEvents } from './shipment.schema';
import { paymentRecords } from '../payments/payments.schema';
import { PaymentsService } from '../payments/payments.service';
import { isSupportedPaymentMethod, SUPPORTED_PAYMENT_METHODS } from '../payments/index';
import { carts, cartItems } from './cart.schema';
import { CartService } from './cart.service';
import { getOrderQuantityViolation } from './order-quantity';
import { products, productVariants } from '../catalog/catalog.schema';
import { merchantOffers } from '../catalog/catalog.offer.schema';
import {
  resolveOfferPrices,
  resolveSelectedOfferPrices,
  selectedOfferPriceKey,
} from '../pricing/price-resolution';
import { inventoryItems, stockMovements } from '../inventory/inventory.schema';
import { outboxEvents } from '../audit/audit.schema';
import { warehouses, stores } from '../merchant/merchant.schema';
import { PromotionsService } from '../promotions/promotions.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { ShippingService } from '../shipping/shipping.service';
import { ZoneMatchInput } from '../shipping/shipping-cost.resolver';
import { organizationMembers, organizations } from '../identity/identity.schema';
import {
  computeOrderFinancials,
  resolveDeliveryFeeMinor,
  DEFAULT_VAT_RATE,
  DEFAULT_COMMISSION_RATE,
  DEFAULT_PLATFORM_DELIVERY_FEE_MINOR,
} from './order-pricing';
import {
  attachBuyerContacts,
  attachItemCounts,
  attachOrderIdentity,
  totalsByCurrency,
} from './order-identity';
import { eq, and, desc, inArray, sql } from 'drizzle-orm';
import crypto, { createHash } from 'node:crypto';
import {
  CallerContext,
  assertActiveOrgMembership,
  assertOrderAccessible,
  assertMasterOrderAccessible,
  assertStoreInOrg,
  isTenantPrivileged,
} from '../../common/tenant-scope';

/**
 * Orders service — checkout, FSM, accept/reject/confirm/cancel.
 *
 * Order FSM (16 statuses — canonical per Implementation Plan §5):
 *   DRAFT → SUBMITTED → PENDING_CONFIRMATION → ACCEPTED | PARTIALLY_ACCEPTED | REJECTED | CANCELLED
 *   ACCEPTED/PARTIAL → PREPARING → READY → OUT_FOR_DELIVERY → DELIVERED → COMPLETED
 *   Future: PAYMENT_PENDING (P3), ASSIGNED/PICKED_UP (P2), DISPUTED (P1 lite)
 *   Any pre-DELIVERED → CANCELLED
 *
 * Key invariants:
 * - unit_price_minor is SNAPSHOT at checkout (never re-read from price_tiers)
 * - Financial breakdown written atomically with order
 * - Status history append-only (every transition logged)
 * - Idempotency key prevents duplicate checkout
 */
@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly outbox: OutboxDispatcher,
    private readonly promotions: PromotionsService,
    // Optional so existing unit tests that build the service with the three core
    // deps keep compiling; supplied by the @Global RealtimeModule at runtime.
    @Optional() private readonly realtime?: RealtimeGateway,
    // A4-7: reorder replays an old order through the same validated cart path.
    // Optional only so the existing specs (which construct the service directly)
    // keep compiling — `reorder` refuses loudly rather than silently doing
    // nothing if the provider is ever missing.
    @Optional() private readonly cart?: CartService,
    // Merchant "new order" alerts. Optional so the many specs that construct
    // this service by hand keep compiling; supplied by the @Global
    // NotificationsModule at runtime. Fan-out is skipped entirely when absent.
    @Optional() private readonly notifications?: NotificationsService,
    // M7.2.2: Per-store shipping resolution. Optional so existing specs that
    // construct the service by hand keep compiling. When absent, checkout
    // falls back to the legacy global fulfillment-method / delivery-fee path.
    @Optional() private readonly shipping?: ShippingService,
    // P12: Payment integration. Optional so existing specs keep compiling.
    @Optional() private readonly payments?: PaymentsService,
  ) {}

  private withUserActorContext<T>(
    actor: CallerContext,
    operation: () => Promise<T>,
  ): Promise<T> {
    if (!actor?.sub?.trim() || !actor?.role?.trim()) {
      throw new ForbiddenException('Authenticated user actor context is required');
    }
    return this.db.withActorContext(
      {
        actorKind: 'user',
        actorId: actor.sub,
        actorRole: actor.role,
        activeOrgId: actor.activeOrg ?? null,
      },
      operation,
    );
  }

  // ── Checkout ─────────────────────────────────────────────────

  /**
   * Build a server-authoritative, non-persistent checkout estimate.
   * Checkout repeats validation and resolves all mutable terms again before commit.
   */
  async previewCheckout(input: CheckoutInput) {
    const cart = await this.db.db.query.carts.findFirst({
      where: and(eq(carts.userId, input.buyerId), eq(carts.status, 'ACTIVE')),
    });
    if (!cart) throw new BadRequestException('No active cart found');
    const items = await this.db.db.query.cartItems.findMany({
      where: eq(cartItems.cartId, cart['id']),
    });
    if (items.length === 0) throw new BadRequestException('Cart is empty');

    const offerIds = [...new Set(items.map((item) => item['offerId']).filter(Boolean) as string[])];
    const offers =
      offerIds.length > 0
        ? await this.db.db.query.merchantOffers.findMany({
            where: inArray(merchantOffers.id, offerIds),
          })
        : [];
    const offerById = new Map(offers.map((offer) => [offer.id, offer]));
    for (const item of items) {
      const variant = item['variantId']
        ? await this.db.db.query.productVariants.findFirst({ where: eq(productVariants.id, item['variantId'] as string) })
        : null;
      const product = item['productId']
        ? await this.db.db.query.products.findFirst({ where: eq(products.id, item['productId'] as string) })
        : variant
          ? await this.db.db.query.products.findFirst({ where: eq(products.id, variant.productId) })
          : null;
      if (!product || (item['variantId'] && !variant)) {
        throw new BadRequestException('A product in your cart is no longer available');
      }
      const offerId = item['offerId'] as string | null;
      const offer = offerId ? offerById.get(offerId) : undefined;
      if (
        (!item['variantId'] && !offerId) ||
        (offerId &&
          (!offer ||
            offer.status !== 'ACTIVE' ||
            !offer.isAvailable ||
            offer.storeId !== item['storeId'] ||
            offer.productId !== product.id ||
            (item['variantId'] == null ? offer.variantId != null : (offer.variantId != null && offer.variantId !== item['variantId']))))
      ) {
        throw new BadRequestException(
          'A seller offer in your cart is no longer available. Please review your cart.',
        );
      }
      if (!item['variantId'] && (!Number.isSafeInteger(offer?.basePriceMinor) || (offer?.basePriceMinor ?? 0) <= 0)) {
        throw new BadRequestException('The product-level offer has no valid price');
      }
      const violation = getOrderQuantityViolation(
        item['quantity'],
        offer?.moq ?? product.moq ?? 1,
        offer?.orderIncrement ?? null,
      );
      if (violation) throw new BadRequestException(`${product.title || 'This item'}: ${violation}`);
    }

    const grouped = new Map<string, typeof items>();
    for (const item of items) {
      const storeId = item['storeId'] as string;
      if (!grouped.has(storeId)) grouped.set(storeId, []);
      grouped.get(storeId)!.push(item);
    }
    const storeIds = [...grouped.keys()];
    const selectionsByStore = new Map<
      string,
      { fulfillmentMethod: string; shippingMethodId?: string }
    >();
    if (input.shippingSelections && input.shippingSelections.length > 0) {
      const selectedIds = input.shippingSelections.map((selection) => selection.storeId);
      const uniqueIds = new Set(selectedIds);
      if (uniqueIds.size !== selectedIds.length) {
        throw new BadRequestException('Duplicate shipping selections for the same store');
      }
      for (const selection of input.shippingSelections) {
        if (!grouped.has(selection.storeId)) {
          throw new BadRequestException(
            `Selection references store ${selection.storeId} not in cart`,
          );
        }
        selectionsByStore.set(selection.storeId, {
          fulfillmentMethod: selection.fulfillmentMethod,
          shippingMethodId: selection.shippingMethodId,
        });
      }
      for (const storeId of storeIds) {
        if (!uniqueIds.has(storeId)) {
          throw new BadRequestException(`Missing shipping selection for store ${storeId}`);
        }
      }
    } else {
      const legacyMethod = input.fulfillmentMethod || 'PLATFORM_DELIVERY';
      for (const storeId of storeIds) {
        selectionsByStore.set(storeId, { fulfillmentMethod: legacyMethod });
      }
    }

    const eligiblePreviewStores = storeIds.length > 0
      ? await this.db.db
          .select({ id: stores.id })
          .from(stores)
          .innerJoin(organizations, eq(stores.orgId, organizations.id))
          .where(and(
            inArray(stores.id, storeIds),
            eq(stores.status, 'ACTIVE'),
            eq(stores.verificationStatus, 'VERIFIED'),
            eq(organizations.isActive, true),
            eq(organizations.verificationStatus, 'VERIFIED'),
          ))
      : [];
    if (eligiblePreviewStores.length !== storeIds.length) {
      throw new BadRequestException('A seller is no longer available to buyers. Please review your cart.');
    }

    const vatRate = Number(process.env['VAT_RATE'] ?? DEFAULT_VAT_RATE);
    const commissionRate = Number(process.env['COMMISSION_RATE'] ?? DEFAULT_COMMISSION_RATE);
    const platformDeliveryFee = Number(
      process.env['PLATFORM_DELIVERY_FEE_MINOR'] ?? DEFAULT_PLATFORM_DELIVERY_FEE_MINOR,
    );
    const resolvedFeeByStore = new Map<string, number>();
    for (const [storeId, selection] of selectionsByStore) {
      if (this.shipping) {
        await this.shipping.validateCheckoutSelection(
          storeId,
          selection.fulfillmentMethod,
          selection.shippingMethodId,
          input.deliveryAddress as ZoneMatchInput,
        );
      }
      const subtotal = grouped.get(storeId)!.reduce((sum, item) => sum + item['lineTotalMinor'], 0);
      if (selection.fulfillmentMethod.toUpperCase() === 'PICKUP') {
        resolvedFeeByStore.set(storeId, 0);
      } else if (selection.shippingMethodId && this.shipping) {
        const resolved = await this.shipping.resolveAuthoritativeFee(
          storeId,
          selection.shippingMethodId,
          subtotal,
        );
        resolvedFeeByStore.set(storeId, resolved.feeMinor);
      } else {
        resolvedFeeByStore.set(
          storeId,
          resolveDeliveryFeeMinor(selection.fulfillmentMethod, platformDeliveryFee),
        );
      }
    }

    const storeRows = await this.db.db.query.stores.findMany({
      where: inArray(stores.id, storeIds),
      columns: { id: true, currency: true },
    });
    const currencyByStore = new Map(storeRows.map((store) => [store.id, store.currency]));
    const breakdowns: Array<{
      storeId: string;
      currency: string | null;
      fulfillmentMethod: string;
      shippingMethodId: string | null;
      subtotalMinor: number;
      discountMinor: number;
      deliveryFeeMinor: number;
      taxMinor: number;
      totalMinor: number;
    }> = [];
    const totalsByCurrency: Record<string, number> = {};
    let hasUnpricedAmounts = false;

    for (const [storeId, storeItems] of grouped) {
      const subtotal = storeItems.reduce((sum, item) => sum + item['lineTotalMinor'], 0);
      const hasPromo = Boolean(cart['promotionId'] || cart['promoCode']);
      const promo = hasPromo
        ? await this.promotions.resolveApplicable(storeId, {
            promotionId: cart['promotionId'],
            code: cart['promoCode'],
            userId: input.buyerId,
          })
        : null;
      const discount = promo ? this.promotions.calculateDiscount(promo, subtotal) : 0;
      const selection = selectionsByStore.get(storeId)!;
      const deliveryFee = resolvedFeeByStore.get(storeId) ?? 0;
      const financials = computeOrderFinancials({
        subtotalMinor: subtotal,
        discountMinor: discount,
        deliveryFeeMinor: deliveryFee,
        vatRate,
        commissionRate,
      });
      const currency = currencyByStore.get(storeId) ?? null;
      if (currency) {
        totalsByCurrency[currency] = (totalsByCurrency[currency] ?? 0) + financials.totalMinor;
      } else {
        hasUnpricedAmounts = true;
      }
      breakdowns.push({
        storeId,
        currency,
        fulfillmentMethod: selection.fulfillmentMethod,
        shippingMethodId: selection.shippingMethodId ?? null,
        subtotalMinor: financials.productsMinor,
        discountMinor: financials.discountMinor,
        deliveryFeeMinor: financials.deliveryFeeMinor,
        taxMinor: financials.taxMinor,
        totalMinor: financials.totalMinor,
      });
    }
    return { isEstimate: true, vatRate, stores: breakdowns, totalsByCurrency, hasUnpricedAmounts };
  }

  async checkout(input: CheckoutInput, actor: CallerContext) {
    if (actor.sub !== input.buyerId) {
      throw new ForbiddenException('Checkout buyer must match the authenticated user');
    }
    // Capture the optional value before callbacks: TypeScript cannot preserve
    // property narrowing for a mutable input object across async closures.
    const idempotencyKey = input.idempotencyKey;
    // PHASE 1.1: Early return for matching idempotency key (before expensive
    // cart/offer work).
    // - Legacy orders (no fingerprint): return immediately on key match.
    // - DRAFT orders: fall through (may be incomplete, allow re-checkout).
    // - Non-legacy non-DRAFT + no active cart: return existing (retry path).
    // - Non-legacy non-DRAFT + active cart: fall through to compute fingerprint
    //   and compare, so same-key-different-cart → 409 Conflict.
    if (idempotencyKey) {
      const existingByKey = await this.withUserActorContext(actor, () =>
        this.db.db.query.masterOrders.findFirst({
          where: and(
            eq(masterOrders.idempotencyKey, idempotencyKey),
            eq(masterOrders.buyerId, input.buyerId),
          ),
        }),
      );
      if (existingByKey && existingByKey['status'] !== 'DRAFT') {
        const storedFp = existingByKey['requestFingerprint'] as string | null;
        if (!storedFp) return this.withUserActorContext(actor, () => this.getMasterOrder(existingByKey['id']));
        // Non-legacy: check if an active cart exists for fingerprint comparison.
        // No active cart → the cart was already converted → this is a retry.
        const activeCart = await this.withUserActorContext(actor, () =>
          this.db.db.query.carts.findFirst({
            where: and(eq(carts.userId, input.buyerId), eq(carts.status, 'ACTIVE')),
          }),
        );
        if (!activeCart) return this.withUserActorContext(actor, () => this.getMasterOrder(existingByKey['id']));
        // Active cart exists → fall through to load items, compute fingerprint, compare.
      }
    }

    // Get active cart with items
    const cart = await this.withUserActorContext(actor, () =>
      this.db.db.query.carts.findFirst({
        where: and(eq(carts.userId, input.buyerId), eq(carts.status, 'ACTIVE')),
      }),
    );
    if (!cart) {
      // PHASE 1.1: If an idempotency key was provided, the cart may have been
      // CONVERTED by a concurrent request that already created the order.
      // Return the existing order instead of throwing.
      if (idempotencyKey) {
        const existingByKey = await this.withUserActorContext(actor, () =>
          this.db.db.query.masterOrders.findFirst({
            where: and(
              eq(masterOrders.idempotencyKey, idempotencyKey),
              eq(masterOrders.buyerId, input.buyerId),
            ),
          }),
        );
        if (existingByKey && existingByKey['status'] !== 'DRAFT') {
          return this.getMasterOrder(existingByKey['id']);
        }
      }
      throw new BadRequestException('No active cart found');
    }

    const items = await this.withUserActorContext(actor, () =>
      this.db.db.query.cartItems.findMany({
        where: eq(cartItems.cartId, cart['id']),
      }),
    );
    if (items.length === 0) throw new BadRequestException('Cart is empty');

    // ── PHASE 11: Offer Re-Validation ────────────────────────────────────
    // Verify every referenced merchant offer is still ACTIVE; a suspended or
    // withdrawn offer means the cart's price snapshot is stale.
    // PHASE 15 upgrade: also build an immutable per-offer snapshot to persist
    // on order_items.offer_snapshot so historical orders survive later edits.
    // TRANSACTION FOUNDATION: Offer loading moved before MOQ validation so
    // MOQ is checked against offer.moq (offer layer) instead of product.moq.
    const offerIds = items.map((i) => i['offerId']).filter(Boolean) as string[];
    const offerSnapshotById = new Map<
      string,
      {
        id: string;
        storeId: string;
        priceListId: string | null;
        warehouseId: string | null;
        basePriceMinor: number | null;
        compareAtPriceMinor: number | null;
        currency: string;
        moq: number;
        orderIncrement: number | null;
        leadTimeDays: number | null;
        snapshotStatus: string;
        capturedAt: string;
      }
    >();
    if (offerIds.length > 0) {
      const fullOffers = await this.withUserActorContext(actor, () =>
        this.db.db.query.merchantOffers.findMany({
          where: inArray(merchantOffers.id, offerIds),
        }),
      );
      const activeSet = new Set(fullOffers.filter((o) => o.status === 'ACTIVE').map((o) => o.id));
      for (const item of items) {
        const oid = item['offerId'] as string | null;
        if (oid && !activeSet.has(oid)) {
          throw new BadRequestException(
            "A seller's offer for one of your items is no longer active. Please review your cart.",
          );
        }
      }
      // Build the snapshot for every referenced ACTIVE offer. `capturedAt` is
      // taken once per checkout so all lines share a logical commit timestamp.
      const capturedAt = new Date().toISOString();
      for (const o of fullOffers) {
        offerSnapshotById.set(o.id, {
          id: o.id,
          storeId: o.storeId,
          priceListId: o.priceListId ?? null,
          warehouseId: o.warehouseId ?? null,
          basePriceMinor: o.basePriceMinor ?? null,
          compareAtPriceMinor: o.compareAtPriceMinor ?? null,
          currency: o.currency,
          moq: o.moq,
          orderIncrement: o.orderIncrement ?? null,
          leadTimeDays: o.leadTimeDays ?? null,
          snapshotStatus: o.status,
          capturedAt,
        });
      }
    }

    // ── MOQ Validation ──────────────────────────────────────────
    // Check that each cart item meets the minimum order quantity.
    // TRANSACTION FOUNDATION: Use offer.moq when available (offer layer is
    // source of truth). Fall back to product.moq for legacy items without offerId.
    for (const item of items) {
      const { variant, product } = await this.withUserActorContext(actor, async () => {
        const variant = item['variantId'] ? await this.db.db.query.productVariants.findFirst({ where: eq(productVariants.id, item['variantId']) }) : null;
        const productId = item['productId'] as string | null;
        const product = productId
          ? await this.db.db.query.products.findFirst({ where: eq(products.id, productId) })
          : variant ? await this.db.db.query.products.findFirst({ where: eq(products.id, variant['productId']) }) : null;
        if (!product || (item['variantId'] && !variant)) throw new BadRequestException('A product in your cart is no longer available');
        return { variant, product };
      });

      // Determine authoritative MOQ: offer.moq wins, product.moq is legacy fallback
      const offerId = item['offerId'] as string | null;
      const offerSnapshot = offerId ? offerSnapshotById.get(offerId) : null;
      const authoritativeMoq = offerSnapshot?.moq ?? product?.['moq'] ?? 1;

      const productName = product?.['title'] || 'this item';
      const quantityViolation = getOrderQuantityViolation(
        item['quantity'],
        authoritativeMoq,
        offerSnapshot?.orderIncrement ?? null,
      );
      if (quantityViolation) {
        throw new BadRequestException(`${productName}: ${quantityViolation}`);
      }
    }

    // Group items by store_id (supplier grouping)
    const grouped = new Map<string, typeof items>();
    for (const item of items) {
      const storeId = item['storeId'];
      if (!grouped.has(storeId)) grouped.set(storeId, []);
      grouped.get(storeId)!.push(item);
    }

    // ── Pricing policy (env-overridable; see order-pricing.ts for Phase 1 defaults)
    const vatRate = Number(process.env['VAT_RATE'] ?? DEFAULT_VAT_RATE);
    const commissionRate = Number(process.env['COMMISSION_RATE'] ?? DEFAULT_COMMISSION_RATE);
    const platformDeliveryFee = Number(
      process.env['PLATFORM_DELIVERY_FEE_MINOR'] ?? DEFAULT_PLATFORM_DELIVERY_FEE_MINOR,
    );

    // ── M7.2.2: Per-store shipping resolution ──────────────────────────
    // Build a normalised selection per store.  If the caller supplied explicit
    // shippingSelections they are validated; otherwise the legacy global
    // fulfillmentMethod is fanned out to every store (backward-compat path).
    const storeIdsInCart = [...grouped.keys()];
    const selectionsByStore = new Map<
      string,
      { fulfillmentMethod: string; shippingMethodId?: string }
    >();
    const resolvedFeeByStore = new Map<string, number>();

    if (input.shippingSelections && input.shippingSelections.length > 0) {
      // Validate: exactly one selection per store in the cart
      const selStoreIds = input.shippingSelections.map((s) => s.storeId);
      const uniqueSelStores = new Set(selStoreIds);
      if (selStoreIds.length !== uniqueSelStores.size) {
        throw new BadRequestException('Duplicate shipping selections for the same store');
      }
      for (const sel of input.shippingSelections) {
        if (!grouped.has(sel.storeId)) {
          throw new BadRequestException(`Selection references store ${sel.storeId} not in cart`);
        }
      }
      for (const cartStoreId of storeIdsInCart) {
        if (!uniqueSelStores.has(cartStoreId)) {
          throw new BadRequestException(`Missing shipping selection for store ${cartStoreId}`);
        }
      }
      for (const sel of input.shippingSelections) {
        selectionsByStore.set(sel.storeId, {
          fulfillmentMethod: sel.fulfillmentMethod,
          shippingMethodId: sel.shippingMethodId,
        });
      }
    } else {
      // Legacy path: fan out global fulfillmentMethod to all stores
      const legacyMethod = input.fulfillmentMethod || 'PLATFORM_DELIVERY';
      for (const storeId of storeIdsInCart) {
        selectionsByStore.set(storeId, { fulfillmentMethod: legacyMethod });
      }
    }

    // ── M7.2.2 Remediation: Validate each store's shipping selection ─────
    // For delivery methods: zone enforcement, method availability, fulfillment
    // compatibility.  For PICKUP: no shipping method allowed.
    // Server-authoritative — never relies on UI to prevent invalid selections.
    if (this.shipping) {
      for (const [storeId, selection] of selectionsByStore) {
        await this.withUserActorContext(actor, () =>
          this.shipping!.validateCheckoutSelection(
            storeId,
            selection.fulfillmentMethod,
            selection.shippingMethodId,
            input.deliveryAddress as ZoneMatchInput,
          ),
        );
      }
    }

    // Resolve authoritative fees per store (server-authoritative — never trust client fees)
    for (const [storeId, selection] of selectionsByStore) {
      const storeItems = grouped.get(storeId)!;
      const storeSubtotal = storeItems.reduce((sum, i) => sum + i['lineTotalMinor'], 0);

      if (selection.fulfillmentMethod === 'PICKUP') {
        // PICKUP: no shipping fee
        resolvedFeeByStore.set(storeId, 0);
      } else if (selection.shippingMethodId && this.shipping) {
        // M7.2.2: resolve fee from shipping_methods table via ShippingService
        try {
          const result = await this.withUserActorContext(actor, () =>
            this.shipping!.resolveAuthoritativeFee(
              storeId,
              selection.shippingMethodId!,
              storeSubtotal,
            ),
          );
          resolvedFeeByStore.set(storeId, result.feeMinor);
        } catch (err: any) {
          if (err instanceof BadRequestException) throw err; // re-throw validation errors as-is
          throw new BadRequestException(
            `Shipping resolution failed for store ${storeId}: ${err.message}`,
          );
        }
      } else {
        // Legacy: use the flat platform delivery fee convention
        resolvedFeeByStore.set(
          storeId,
          resolveDeliveryFeeMinor(selection.fulfillmentMethod, platformDeliveryFee),
        );
      }
    }

    // Primary fulfillment method for fingerprint (legacy compat — use first selection)
    const fulfillmentMethod = input.fulfillmentMethod || 'PLATFORM_DELIVERY';

    // ── PHASE 1.1: Idempotency Fingerprint ─────────────────────────────
    // Compute a server-side fingerprint of the logical checkout request from
    // authoritative data (cart items, per-store shipping selections, delivery address).
    // If the same idempotency key was used for a DIFFERENT request, reject
    // with 409 Conflict instead of silently returning the first order.
    const requestFingerprint = idempotencyKey
      ? this.computeCheckoutFingerprint(items, input.deliveryAddress, selectionsByStore)
      : null;
    if (idempotencyKey) {
      const existingByKey = await this.withUserActorContext(actor, () =>
        this.db.db.query.masterOrders.findFirst({
          where: and(
            eq(masterOrders.idempotencyKey, idempotencyKey),
            eq(masterOrders.buyerId, input.buyerId),
          ),
        }),
      );
      if (existingByKey && existingByKey['status'] !== 'DRAFT') {
        const storedFp = existingByKey['requestFingerprint'] as string | null;
        if (storedFp && storedFp !== requestFingerprint) {
          throw new ConflictException({
            type: 'https://errors.scs.local/idempotency-conflict',
            title: 'Idempotency Key Conflict',
            status: 409,
            detail: 'This idempotency key was already used for a different checkout operation',
          });
        }
        if (!storedFp) return this.withUserActorContext(actor, () => this.getMasterOrder(existingByKey['id'])); // Legacy
        return this.withUserActorContext(actor, () => this.getMasterOrder(existingByKey['id'])); // Fingerprint matches
      }
    }

    // Read store metadata before the transaction (read-only, safe outside).
    const currencyByStore = new Map<string, string>();
    const orgIdByStore = new Map<string, string>();
    const storeRows = await this.withUserActorContext(actor, () =>
      this.db.db.query.stores.findMany({
        where: and(
          inArray(stores.id, [...grouped.keys()]),
          eq(stores.status, 'ACTIVE'),
          eq(stores.verificationStatus, 'VERIFIED'),
        ),
        columns: { id: true, currency: true, orgId: true },
      }),
    );
    if (storeRows.length !== grouped.size) {
      throw new BadRequestException('A store in your cart is no longer available');
    }
    for (const store of storeRows) {
      currencyByStore.set(store['id'], store['currency']);
      if (store['orgId']) orgIdByStore.set(store['id'], store['orgId']);
    }

    // Pre-compute per-store promotions outside the transaction (the promotion
    // service manages its own DB connection).
    const promoDataByStore = new Map<string, { promo: any; discount: number }>();
    for (const [storeId, storeItems] of grouped) {
      const subtotal = storeItems.reduce((sum, i) => sum + i['lineTotalMinor'], 0);
      const hasPromo = Boolean(cart['promotionId'] || cart['promoCode']);
      const promo = hasPromo
        ? await this.withUserActorContext(actor, () =>
            this.promotions.resolveApplicable(storeId, {
              promotionId: cart['promotionId'],
              code: cart['promoCode'],
              userId: input.buyerId,
            }),
          )
        : null;
      const discount = promo ? this.promotions.calculateDiscount(promo, subtotal) : 0;
      promoDataByStore.set(storeId, { promo, discount });
    }

    // ── CHECKOUT TRANSACTION ──────────────────────────────────────────────
    // All writes (master order, sub-orders, items, financials, payment records,
    // status history, cart conversion) are atomic. If any step fails, everything
    // rolls back. TRANSACTION FOUNDATION: Idempotency race protection — if two
    // concurrent requests arrive with the same key, the unique constraint on
    // idempotency_key prevents duplicate inserts.
    const masterId = crypto.randomUUID();
    const subOrderIds: string[] = [];
    const subOrderData: { id: string; storeId: string; totalMinor: number; itemCount: number }[] =
      [];
    let grandTotalMinor = 0;

    // P12: Resolve payment method (default to CASH_ON_DELIVERY for legacy compat)
    const paymentMethod = input.paymentMethod || 'CASH_ON_DELIVERY';
    if (!isSupportedPaymentMethod(paymentMethod)) {
      throw new BadRequestException(
        `Unsupported payment method: ${paymentMethod}. Supported methods: ${SUPPORTED_PAYMENT_METHODS.join(', ')}`,
      );
    }
    if (paymentMethod === 'BANK_TRANSFER' && !this.payments) {
      throw new BadRequestException(
        'Bank transfer checkout is unavailable because payment processing is not configured',
      );
    }

    try {
      await this.withUserActorContext(actor, () =>
        this.db.db.transaction(async (tx) => {
        // Re-read and lock the commercial terms inside the order transaction.
        // Cart-time validation is for fast feedback; this locked read is the
        // authoritative checkout gate and prevents a concurrent seller edit
        // from changing MOQ/increment between validation and order persistence.
        const checkoutVariantIds = [...new Set(items.map((item) => item['variantId']).filter((id): id is string => typeof id === 'string'))];
        const checkoutVariants = checkoutVariantIds.length > 0
          ? await tx.query.productVariants.findMany({
              where: inArray(productVariants.id, checkoutVariantIds),
              columns: { id: true, productId: true, isActive: true },
            })
          : [];
        const checkoutProductIds = [...new Set([
          ...items.map((item) => item['productId']).filter((id): id is string => typeof id === 'string'),
          ...checkoutVariants.map((variant) => variant.productId),
        ])];
        const checkoutProducts =
          checkoutProductIds.length > 0
            ? await tx
                .select()
                .from(products)
                .where(inArray(products.id, checkoutProductIds))
                .for('update')
            : [];
        const checkoutOffers =
          offerIds.length > 0
            ? await tx
                .select()
                .from(merchantOffers)
                .where(inArray(merchantOffers.id, offerIds))
                .for('update')
            : [];
        // Final buyer-eligibility gate: lock stores and owning organizations
        // inside the same transaction as order creation. A concurrent review
        // cannot revoke organization eligibility between this check and commit.
        const checkoutStoreIds = [...grouped.keys()];
        const eligibleStoreRows = checkoutStoreIds.length > 0
          ? await tx
              .select({ id: stores.id })
              .from(stores)
              .innerJoin(organizations, eq(stores.orgId, organizations.id))
              .where(and(
                inArray(stores.id, checkoutStoreIds),
                eq(stores.status, 'ACTIVE'),
                eq(stores.verificationStatus, 'VERIFIED'),
                eq(organizations.isActive, true),
                eq(organizations.verificationStatus, 'VERIFIED'),
              ))
              .for('update')
          : [];
        if (eligibleStoreRows.length !== checkoutStoreIds.length) {
          throw new BadRequestException('A seller is no longer available to buyers. Please review your cart.');
        }
        const checkoutVariantById = new Map(
          checkoutVariants.map((variant) => [variant.id, variant]),
        );
        const checkoutProductById = new Map(
          checkoutProducts.map((product) => [product.id, product]),
        );
        const checkoutOfferById = new Map(checkoutOffers.map((offer) => [offer.id, offer]));
        const transactionCapturedAt = new Date().toISOString();

        offerSnapshotById.clear();
        for (const offer of checkoutOffers) {
          if (offer.status !== 'ACTIVE' || !offer.isAvailable) {
            throw new BadRequestException(
              "A seller's offer for one of your items is no longer available. Please review your cart.",
            );
          }
          offerSnapshotById.set(offer.id, {
            id: offer.id,
            storeId: offer.storeId,
            priceListId: offer.priceListId ?? null,
            warehouseId: offer.warehouseId ?? null,
            basePriceMinor: offer.basePriceMinor ?? null,
            compareAtPriceMinor: offer.compareAtPriceMinor ?? null,
            currency: offer.currency,
            moq: offer.moq,
            orderIncrement: offer.orderIncrement ?? null,
            leadTimeDays: offer.leadTimeDays ?? null,
            snapshotStatus: offer.status,
            capturedAt: transactionCapturedAt,
          });
        }

        for (const item of items) {
          const variant = item['variantId'] ? checkoutVariantById.get(item['variantId'] as string) : undefined;
          const product = checkoutProductById.get(item['productId'] as string) ?? (variant ? checkoutProductById.get(variant.productId) : undefined);
          if (
            (item['variantId'] != null && (!variant || !variant.isActive)) ||
            !product ||
            product.deletedAt ||
            !['ACTIVE', 'PUBLISHED'].includes(product.status)
          ) {
            throw new BadRequestException('A product in your cart is no longer available');
          }
          const itemOfferId = item['offerId'] as string | null;
          const offer = itemOfferId ? checkoutOfferById.get(itemOfferId) : undefined;

          // Canonical products have no owning store: the selected merchant offer
          // supplies the cart line's store. Merchant-owned products, by contrast,
          // must remain in their owning store. Keep this predicate aligned with
          // CartService.addItem's variant-level and product-level offer matching.
          const productStoreMismatch =
            product.storeId != null && product.storeId !== item['storeId'];
          const missingOwningStore =
            !itemOfferId && (product.storeId == null || product.storeId !== item['storeId']);
          if (productStoreMismatch || missingOwningStore) {
            throw new BadRequestException('A product in your cart is no longer available');
          }

          if (
            itemOfferId &&
            (!offer ||
              offer.status !== 'ACTIVE' ||
              !offer.isAvailable ||
              offer.storeId !== item['storeId'] ||
              offer.productId !== product.id ||
              (item['variantId'] == null ? offer.variantId != null : (offer.variantId != null && offer.variantId !== item['variantId'])))
          ) {
            throw new BadRequestException(
              "A seller's offer for one of your items is no longer available. Please review your cart.",
            );
          }
          const violation = getOrderQuantityViolation(
            item['quantity'],
            offer?.moq ?? product.moq ?? 1,
            offer?.orderIncrement ?? null,
          );
          if (violation) {
            throw new BadRequestException(`${product.title || 'This item'}: ${violation}`);
          }
        }

        await tx.insert(masterOrders).values({
          id: masterId,
          buyerId: input.buyerId,
          status: 'SUBMITTED',
          deliveryAddress: input.deliveryAddress,
          notes: input.notes || null,
          idempotencyKey: idempotencyKey || null,
          requestFingerprint: requestFingerprint || null,
        });

        for (const [storeId, storeItems] of grouped) {
          const subOrderId = crypto.randomUUID();
          const subtotal = storeItems.reduce((sum, i) => sum + i['lineTotalMinor'], 0);
          const { promo, discount } = promoDataByStore.get(storeId)!;
          const storeSelection = selectionsByStore.get(storeId)!;
          const storeDeliveryFee = resolvedFeeByStore.get(storeId) ?? 0;

          const fin = computeOrderFinancials({
            subtotalMinor: subtotal,
            discountMinor: discount,
            deliveryFeeMinor: storeDeliveryFee,
            vatRate,
            commissionRate,
          });
          grandTotalMinor += fin.totalMinor;

          await tx.insert(orders).values({
            id: subOrderId,
            masterOrderId: masterId,
            storeId,
            buyerId: input.buyerId,
            status: 'SUBMITTED',
            fulfillmentMethod: storeSelection.fulfillmentMethod,
            promoCode: promo ? cart['promoCode'] || promo['code'] : null,
            promotionId: promo ? promo['id'] : null,
            subtotalMinor: fin.productsMinor,
            discountMinor: fin.discountMinor,
            deliveryFeeMinor: fin.deliveryFeeMinor,
            taxMinor: fin.taxMinor,
            totalMinor: fin.totalMinor,
            currency: currencyByStore.get(storeId) ?? null,
            paymentMethod,
            paymentStatus:
              paymentMethod === 'CASH_ON_DELIVERY'
                ? 'AWAITING_PAYMENT'
                : paymentMethod === 'VOUCHER'
                  ? 'AWAITING_VERIFICATION'
                  : 'CREATED',
            slaAt: new Date(Date.now() + 12 * 60 * 60 * 1000),
            metadata: storeSelection.shippingMethodId
              ? { shippingMethodId: storeSelection.shippingMethodId }
              : {},
          });

          for (const item of storeItems) {
            const variant = item['variantId'] ? await tx.query.productVariants.findFirst({ where: eq(productVariants.id, item['variantId']) }) : null;
            const product = await tx.query.products.findFirst({ where: eq(products.id, item['productId']) });
            if (!product || (item['variantId'] && !variant)) throw new BadRequestException('A product in your cart is no longer available');

            const itemOfferId = (item['offerId'] as string | null) ?? null;
            const offerSnapshot = itemOfferId ? (offerSnapshotById.get(itemOfferId) ?? null) : null;
            await tx.insert(orderItems).values({
              id: crypto.randomUUID(),
              orderId: subOrderId,
              productId: product.id,
              variantId: item['variantId'] ?? null,
              sku: variant?.sku || product.mpn || product.id,
              title: variant?.title || product.title || product.mpn || product.id,
              quantity: item['quantity'],
              unitPriceMinor: item['priceMinor'],
              tierMinQty: item['tierMinQty'],
              offerId: itemOfferId,
              offerSnapshot,
              promoSnapshot: item['promoSnapshot'] || {},
              lineTotalMinor: item['lineTotalMinor'],
            });
          }

          await tx.insert(orderFinancialBreakdown).values({
            id: crypto.randomUUID(),
            orderId: subOrderId,
            productsMinor: fin.productsMinor,
            discountMinor: fin.discountMinor,
            deliveryFeeMinor: fin.deliveryFeeMinor,
            taxMinor: fin.taxMinor,
            commissionMinor: fin.commissionMinor,
            merchantNetMinor: fin.merchantNetMinor,
          });

          // P12: Create payment record per sub-order (inside checkout transaction)
          if (this.payments) {
            await this.payments.createPaymentInTransaction(
              tx,
              subOrderId,
              fin.totalMinor,
              currencyByStore.get(storeId) || 'SYP',
              paymentMethod as any,
              idempotencyKey ? `${idempotencyKey}:${storeId}` : crypto.randomUUID(),
              input.buyerId,
            );
          }

          // Inline status history write (uses tx, not this.db.db)
          await tx.insert(orderStatusHistory).values({
            id: crypto.randomUUID(),
            orderId: subOrderId,
            fromStatus: null,
            toStatus: 'SUBMITTED',
            changedBy: input.buyerId,
            actorType: 'BUYER',
            reason: 'Checkout',
          });

          if (paymentMethod === 'BANK_TRANSFER') {
            await tx
              .update(orders)
              .set({
                status: 'PAYMENT_PENDING',
                paymentStatus: 'AWAITING_PAYMENT',
                updatedAt: new Date(),
              })
              .where(eq(orders.id, subOrderId));
            await tx.insert(orderStatusHistory).values({
              id: crypto.randomUUID(),
              orderId: subOrderId,
              fromStatus: 'SUBMITTED',
              toStatus: 'PAYMENT_PENDING',
              changedBy: input.buyerId,
              actorType: 'SYSTEM',
              reason: 'Awaiting bank transfer proof upload',
            });
            await this.outbox.publish(
              'order.payment_pending',
              subOrderId,
              {
                orderId: subOrderId,
                masterOrderId: masterId,
                buyerId: input.buyerId,
                paymentMethod: 'BANK_TRANSFER',
              },
              {},
              null,
              tx,
            );
          }

          subOrderIds.push(subOrderId);
          subOrderData.push({
            id: subOrderId,
            storeId,
            totalMinor: fin.totalMinor,
            itemCount: storeItems.length,
          });
        }

        // Mark cart as CONVERTED
        const convertedCart = await tx
          .update(carts)
          .set({ status: 'CONVERTED', updatedAt: new Date() })
          .where(
            and(
              eq(carts.id, cart['id']),
              eq(carts.userId, input.buyerId),
              eq(carts.status, 'ACTIVE'),
            ),
          )
          .returning({ id: carts.id });
        if (convertedCart.length === 0) {
          throw new ConflictException('Cart was already converted by another checkout');
        }

        // Write outbox event inside the transaction (transactional outbox pattern)
        await tx.insert(outboxEvents).values({
          id: crypto.randomUUID(),
          eventType: 'order.submitted',
          aggregateId: masterId,
          payload: {
            masterOrderId: masterId,
            buyerId: input.buyerId,
            subOrderIds,
            totalMinor: grandTotalMinor,
          },
          metadata: {},
          status: 'PENDING',
        });
        }),
      );
    } catch (err: any) {
      // TRANSACTION FOUNDATION: Handle idempotency race condition.
      // If two concurrent requests arrive with the same idempotency key, the
      // unique constraint on master_orders.idempotency_key prevents duplicate
      // inserts. PostgreSQL raises error code 23505 (unique_violation). We catch
      // it and return the existing order instead of failing.
      // PHASE 1.1: Also compare fingerprints — if the concurrent request had a
      // different logical intent, throw 409 instead of silently returning.
      if (idempotencyKey && err?.code === '23505') {
        const existing = await this.withUserActorContext(actor, () =>
          this.db.db.query.masterOrders.findFirst({
            where: and(
              eq(masterOrders.idempotencyKey, idempotencyKey),
              eq(masterOrders.buyerId, input.buyerId),
            ),
          }),
        );
        if (existing && existing['status'] !== 'DRAFT') {
          const storedFp = existing['requestFingerprint'] as string | null;
          if (storedFp && requestFingerprint && storedFp !== requestFingerprint) {
            throw new ConflictException({
              type: 'https://errors.scs.local/idempotency-conflict',
              title: 'Idempotency Key Conflict',
              status: 409,
              detail: 'This idempotency key was already used for a different checkout operation',
            });
          }
          return this.withUserActorContext(actor, () => this.getMasterOrder(existing['id']));
        }
      }
      throw err; // Re-throw if not an idempotency conflict
    }

    // ── Post-transaction side effects (best-effort, never fail a committed checkout) ──

    // Promotion redemption (promotion service manages its own DB connection)
    for (const [storeId, storeItems] of grouped) {
      const { promo, discount } = promoDataByStore.get(storeId)!;
      const sub = subOrderData.find((s) => s.storeId === storeId);
      if (promo && discount > 0 && sub) {
        try {
          await this.withUserActorContext(actor, () =>
            this.promotions.redeemPromotion(promo['id'], input.buyerId, sub.id, discount),
          );
        } catch {
          /* best-effort — order is already committed */
        }
      }
    }

    // P12: COD/VOUCHER post-checkout gating. BANK_TRANSFER's order/payment
    // transition and their immutable history/outbox records were committed with
    // checkout above, so no best-effort state mutation remains after commit.
    for (const sub of subOrderData) {
      if (paymentMethod !== 'BANK_TRANSFER') {
        await this.autoAdvanceToPendingConfirmation(sub.id, input.buyerId, sub.storeId, actor);
      }
    }

    // ── Merchant alerting (best-effort side effects of a committed order) ──
    // Push a realtime "new order" banner into each selling store's room and
    // persist an in-app notification per org member (the gateway also pushes
    // those, refreshing the nav unread badge). The order, financials and outbox
    // event are already committed above, so nothing here may fail the checkout:
    // each call is guarded by the optional deps and swallows its own errors.
    const orderAlertedAt = new Date().toISOString();
    for (const s of subOrderData) {
      try {
        this.realtime?.emitNewOrder?.(s.storeId, {
          masterOrderId: masterId,
          orderId: s.id,
          storeId: s.storeId,
          totalMinor: s.totalMinor,
          itemCount: s.itemCount,
          createdAt: orderAlertedAt,
        });
      } catch {
        /* realtime is best-effort — never fail a placed order */
      }
    }
    await this.notifyStoreMerchants(masterId, subOrderData, orgIdByStore, actor);

    return this.withUserActorContext(actor, () => this.getMasterOrder(masterId));
  }

  /**
   * Auto-advance order from SUBMITTED to PENDING_CONFIRMATION.
   * Notifies the merchant and starts the SLA timer for response.
   */
  private async autoAdvanceToPendingConfirmation(
    orderId: string,
    buyerId: string,
    storeId: string,
    actor: CallerContext,
  ) {
    return this.withUserActorContext(actor, async () => {
      await this.db.db
        .update(orders)
        .set({ status: 'PENDING_CONFIRMATION', updatedAt: new Date() })
        .where(eq(orders.id, orderId));

      await this.recordStatusChange(
        orderId,
        'SUBMITTED',
        'PENDING_CONFIRMATION',
        buyerId,
        'SYSTEM',
        'Auto-advance: merchant notified, SLA timer started',
      );

      await this.outbox.publish('order.pending_confirmation', orderId, {
        orderId,
        storeId,
        buyerId,
        slaDeadlineMinutes: 15,
      });
    });
  }

  private async notifyStoreMerchants(
    masterOrderId: string,
    subOrders: { id: string; storeId: string; itemCount: number }[],
    orgIdByStore: Map<string, string>,
    actor: CallerContext,
  ) {
    if (!this.notifications) return;

    // Read recipients in a short caller actor scope; notification delivery is
    // external work and must happen after the database transaction has closed.
    try {
      const targets = await this.withUserActorContext(actor, async () => {
        if (!this.db.db.query?.organizationMembers) return [];
        const membersByOrg = new Map<string, string[]>();
        const result: Array<{
          userId: string;
          orderId: string;
          storeId: string;
          itemCount: number;
        }> = [];
        for (const subOrder of subOrders) {
          const orgId = orgIdByStore.get(subOrder.storeId);
          if (!orgId) continue;
          let userIds = membersByOrg.get(orgId);
          if (!userIds) {
            const members = await this.db.db.query.organizationMembers.findMany({
              where: and(
                eq(organizationMembers.orgId, orgId),
                eq(organizationMembers.status, 'ACTIVE'),
              ),
              columns: { userId: true },
            });
            userIds = members.map((member) => member['userId']);
            membersByOrg.set(orgId, userIds);
          }
          for (const userId of userIds) {
            result.push({
              userId,
              orderId: subOrder.id,
              storeId: subOrder.storeId,
              itemCount: subOrder.itemCount,
            });
          }
        }
        return result;
      });

      for (const target of targets) {
        try {
          await this.notifications.send(target.userId, 'order.submitted', {
            orderId: target.orderId,
            storeId: target.storeId,
            masterOrderId,
            itemCount: target.itemCount,
          });
        } catch (error) {
          this.logger.warn(
            `Order notification delivery failed for ${target.userId}: ${(error as Error)?.message}`,
          );
        }
      }
    } catch (err) {
      this.logger.warn(
        `[Orders] new-order merchant notification fan-out failed (non-fatal): ${(err as Error)?.message}`,
      );
    }
  }

  // ── Merchant Actions ─────────────────────────────────────────

  async acceptOrder(orderId: string, merchantUserId: string, caller?: CallerContext) {
    if (
      !caller ||
      typeof caller.sub !== 'string' ||
      caller.sub.trim().length === 0 ||
      typeof caller.role !== 'string' ||
      caller.role.trim().length === 0
    ) {
      throw new ForbiddenException('Authenticated database actor context is missing');
    }
    const actor = caller;
    // P2 concurrency fix: use optimistic locking via atomic UPDATE WHERE to
    // serialise concurrent accepts.  Only one caller can flip the status from
    // PENDING_CONFIRMATION to ACCEPTED; the other sees rowCount=0 and throws.
    const order = await this.getOrder(orderId);
    if (caller) await assertOrderAccessible(this.db, caller, order);

    let currentStatus = order['status'];
    if (currentStatus === 'SUBMITTED') {
      await this.autoAdvanceToPendingConfirmation(orderId, order['buyerId'], order['storeId'], actor);
      currentStatus = 'PENDING_CONFIRMATION';
    }
    this.assertTransition(currentStatus, 'ACCEPTED');

    // ── Re-Price Guard ──────────────────────────────────────────
    const priceDeltas = await this.checkPriceDeltas(orderId, order['storeId']);
    const significantDeltas = priceDeltas.filter((d) => Math.abs(d.deltaPercent) > 5);
    if (significantDeltas.length > 0) {
      throw new ConflictException({
        type: 'https://errors.scs.local/price-changed',
        title: 'Price Changed Since Order',
        status: 409,
        detail: `${significantDeltas.length} item(s) have changed price by more than 5%`,
        deltas: significantDeltas,
      });
    }

    // ── Optimistic lock: flip status atomically ──────────────────
    const flipResult = await this.db.db
      .update(orders)
      .set({ status: 'ACCEPTED', slaConfirmedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(orders.id, orderId), eq(orders.status, currentStatus)))
      .returning({ id: orders.id });

    if (flipResult.length === 0) {
      throw new ConflictException('Order status already changed — concurrent accept rejected');
    }

    // ── Stock Reservation ────────────────────────────────────────
    await this.reserveStock(orderId, order['storeId']);

    await this.recordStatusChange(orderId, currentStatus, 'ACCEPTED', merchantUserId, 'MERCHANT');

    // ── Shipment Creation ─────────────────────────────────────────
    await this.createShipment(orderId, order['storeId'], merchantUserId);

    await this.outbox.publish('order.accepted', orderId, { orderId, storeId: order['storeId'] });

    // M7.3-A: Recalculate master order status after acceptance
    await this.recalculateMasterOrderStatus(order['masterOrderId'] as string);

    return this.getOrder(orderId);
  }

  async partiallyAcceptOrder(
    orderId: string,
    merchantUserId: string,
    confirmations: ItemConfirmation[],
    caller?: CallerContext,
  ) {
    if (
      !caller ||
      typeof caller.sub !== 'string' ||
      caller.sub.trim().length === 0 ||
      typeof caller.role !== 'string' ||
      caller.role.trim().length === 0
    ) {
      throw new ForbiddenException('Authenticated database actor context is missing');
    }
    const actor = caller;
    const order = await this.getOrder(orderId);
    if (caller) await assertOrderAccessible(this.db, caller, order);
    let currentStatus = order['status'];
    if (currentStatus === 'SUBMITTED') {
      await this.autoAdvanceToPendingConfirmation(orderId, order['buyerId'], order['storeId'], actor);
      currentStatus = 'PENDING_CONFIRMATION';
    }
    this.assertTransition(currentStatus, 'PARTIALLY_ACCEPTED');

    // Update qty_confirmed for each item
    for (const conf of confirmations) {
      await this.db.db
        .update(orderItems)
        .set({ qtyConfirmed: conf.qtyConfirmed, updatedAt: new Date() })
        .where(and(eq(orderItems.id, conf.itemId), eq(orderItems.orderId, orderId)));
    }

    // Recalculate totals based on confirmed quantities
    const items = await this.db.db.query.orderItems.findMany({
      where: eq(orderItems.orderId, orderId),
    });
    let newSubtotal = 0;
    for (const item of items) {
      const confirmed = item['qtyConfirmed'] ?? item['quantity'];
      newSubtotal += confirmed * item['unitPriceMinor'];
    }

    // ADVERSARIAL FIX: recalculate tax and delivery through the same financial
    // engine used at checkout. The old code set totalMinor = newSubtotal,
    // violating the invariant total = subtotal - discount + tax + delivery.
    const vatRate = Number(process.env['VAT_RATE'] ?? DEFAULT_VAT_RATE);
    const fin = computeOrderFinancials({
      subtotalMinor: newSubtotal,
      discountMinor: Number(order['discountMinor'] ?? 0),
      deliveryFeeMinor: Number(order['deliveryFeeMinor'] ?? 0),
      vatRate,
      commissionRate: Number(process.env['COMMISSION_RATE'] ?? DEFAULT_COMMISSION_RATE),
    });

    await this.db.db
      .update(orders)
      .set({
        status: 'PARTIALLY_ACCEPTED',
        subtotalMinor: fin.productsMinor,
        discountMinor: fin.discountMinor,
        taxMinor: fin.taxMinor,
        totalMinor: fin.totalMinor,
        slaConfirmedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(orders.id, orderId));

    // P12: Financial immutability guard — if payment is already confirmed
    // (finalizedAt set), the breakdown MUST NOT be mutated. The difference
    // between confirmed and partial amounts is handled via refund instead.
    const existingBreakdown = await this.db.db.query.orderFinancialBreakdown.findFirst({
      where: eq(orderFinancialBreakdown.orderId, orderId),
    });
    if (existingBreakdown && !(existingBreakdown as any).finalizedAt) {
      await this.db.db
        .update(orderFinancialBreakdown)
        .set({
          productsMinor: fin.productsMinor,
          discountMinor: fin.discountMinor,
          taxMinor: fin.taxMinor,
          commissionMinor: fin.commissionMinor,
          merchantNetMinor: fin.merchantNetMinor,
          updatedAt: new Date(),
        })
        .where(eq(orderFinancialBreakdown.orderId, orderId));
    }

    await this.recordStatusChange(
      orderId,
      currentStatus,
      'PARTIALLY_ACCEPTED',
      merchantUserId,
      'MERCHANT',
    );
    await this.outbox.publish('order.partially_accepted', orderId, { orderId, confirmations });

    // M7.3-A: Recalculate master order status after partial acceptance
    await this.recalculateMasterOrderStatus(order['masterOrderId'] as string);

    return this.getOrder(orderId);
  }

  async rejectOrder(
    orderId: string,
    merchantUserId: string,
    reason: string,
    caller: CallerContext,
  ) {
    if (
      !caller ||
      typeof caller.sub !== 'string' ||
      caller.sub.trim().length === 0 ||
      typeof caller.role !== 'string' ||
      caller.role.trim().length === 0
    ) {
      throw new ForbiddenException('Authenticated database actor context is missing');
    }
    if (merchantUserId !== caller.sub) {
      throw new ForbiddenException('Rejection actor must match the authenticated caller');
    }
    const actorId: string = caller.sub;
    const actorRole: string = caller.role;
    const runAsCaller = <T>(operation: () => Promise<T>): Promise<T> =>
      this.db.withActorContext(
        {
          actorKind: 'user',
          actorId,
          actorRole,
          activeOrgId: caller.activeOrg ?? null,
        },
        operation,
      );

    // Order, inventory, history and rejection outbox changes are one
    // transaction-bound actor phase. No provider/storage work belongs here.
    const order = await runAsCaller(async () => {
      const order = await this.getOrder(orderId);
      await assertOrderAccessible(this.db, caller, order);
      let currentStatus = order['status'];
      if (currentStatus === 'SUBMITTED') {
        await this.autoAdvanceToPendingConfirmation(orderId, order['buyerId'], order['storeId'], caller);
        currentStatus = 'PENDING_CONFIRMATION';
      }
      this.assertTransition(currentStatus, 'REJECTED');

      await this.db.db.transaction(async (tx) => {
        await this.settleStockForStatus(orderId, 'REJECTED', merchantUserId, tx);

        const flip = await tx
          .update(orders)
          .set({ status: 'REJECTED', rejectionReason: reason, updatedAt: new Date() })
          .where(and(eq(orders.id, orderId), eq(orders.status, currentStatus)))
          .returning({ id: orders.id });
        if (flip.length === 0) {
          throw new ConflictException(
            'Order status already changed — concurrent rejection rejected',
          );
        }

        await tx.insert(orderStatusHistory).values({
          id: crypto.randomUUID(),
          orderId,
          fromStatus: currentStatus,
          toStatus: 'REJECTED',
          changedBy: merchantUserId,
          actorType: 'MERCHANT',
          reason,
        });

        await this.outbox.publish(
          'order.rejected',
          orderId,
          { orderId, storeId: order['storeId'], reason },
          {},
          null,
          tx,
        );
      });

      return order;
    });

    // Refund request creation is a separate DB-only actor phase. It persists
    // a refund row/event/outbox entry; the current generic dispatcher only logs
    // this event and does not execute a payment-provider refund.
    // The stable key makes retries of this rejection idempotent.
    if (this.payments) {
      try {
        await runAsCaller(async () => {
          const payment = await this.payments!.getPaymentForOrder(orderId);
          if (payment && ['CONFIRMED', 'CAPTURED', 'PARTIALLY_REFUNDED'].includes(payment.status)) {
            const refundableAmount = Number(
              payment.confirmedAmountMinor ?? payment.amountMinor,
            );
            if (refundableAmount > 0) {
              const refundCaller: CallerContext = caller;
              await this.payments!.requestRefund(
                payment.id,
                refundableAmount,
                'MERCHANT_REJECTION',
                caller.sub,
                refundCaller,
                { idempotencyKey: `reject-refund:${orderId}` },
              );
            }
          }
        });
      } catch (err) {
        this.logger.warn(
          `[P12] Auto-refund after merchant rejection failed (non-fatal): ${(err as Error)?.message}`,
        );
      }
    }

    return runAsCaller(async () => {
      await this.recalculateMasterOrderStatus(order['masterOrderId'] as string);
      return this.getOrder(orderId);
    });
  }

  async confirmItem(
    orderId: string,
    itemId: string,
    qtyConfirmed: number,
    merchantUserId: string,
    caller?: CallerContext,
  ) {
    if (caller) {
      const order = await this.getOrder(orderId);
      await assertOrderAccessible(this.db, caller, order);
    }
    const item = await this.db.db.query.orderItems.findFirst({
      where: and(eq(orderItems.id, itemId), eq(orderItems.orderId, orderId)),
    });
    if (!item) throw new NotFoundException('Order item not found');

    await this.db.db
      .update(orderItems)
      .set({ qtyConfirmed, updatedAt: new Date() })
      .where(eq(orderItems.id, itemId));

    return { itemId, qtyConfirmed };
  }

  // ── M7.3-B.2: Cancellation Reason Validation ────────────────

  private static readonly CANCELLATION_REASONS = new Set([
    'CUSTOMER_REQUEST',
    'DUPLICATE_ORDER',
    'MERCHANT_UNABLE_TO_FULFILL',
    'OUT_OF_STOCK',
    'PRICE_ERROR',
    'ADDRESS_PROBLEM',
    'PAYMENT_PROBLEM',
    'CARRIER_PROBLEM',
    'SYSTEM_ERROR',
    'ADMINISTRATIVE',
    'OTHER',
  ]);

  // ── M7.3-B.4: Delivery Exception Constants ──────────────────

  private static readonly EXCEPTION_TYPES = new Set([
    'RECIPIENT_UNAVAILABLE',
    'RECIPIENT_REFUSED',
    'WRONG_ADDRESS',
    'DAMAGED',
    'LOST',
    'CARRIER_EXCEPTION',
    'DRIVER_EXCEPTION',
    'OTHER',
  ]);

  private static readonly EXCEPTION_NOTE_REQUIRED = new Set(['OTHER', 'DAMAGED', 'LOST']);

  /**
   * M7.3-B.5: Exception types that make a shipment RTS-eligible.
   */
  private static readonly RTS_ELIGIBLE_EXCEPTION_TYPES = new Set(['RECIPIENT_REFUSED']);

  /**
   * M7.3-B.5: Exception types where merchant cannot approve RTS.
   */
  private static readonly RTS_ADMIN_ONLY_EXCEPTION_TYPES = new Set(['LOST', 'DAMAGED']);

  /**
   * M7.3-B.5: All RTS states (for delivery/retry blocking).
   */
  private static readonly RTS_ACTIVE_STATES = ['RTS_PENDING', 'RTS_IN_PROGRESS', 'RTS_COMPLETED'];

  /**
   * M7.3-B.6: Internal shipment event types that must NOT be exposed through
   * the buyer tracking projection. These are operational admin/carrier workflow
   * events; the buyer sees the corresponding state via buyerDeliveryNote() on
   * the shipment's exceptionStatus field instead.
   */
  private static readonly BUYER_INTERNAL_EVENT_TYPES = new Set([
    'RTS_REQUESTED',
    'RTS_APPROVED',
    'RTS_REJECTED',
    'RTS_COMPLETED',
    // M7.3-C: the inventory return-to-stock consequence is an internal operational
    // event; buyers must never see RETURN_PROCESSED or its raw return metadata.
    'RETURN_PROCESSED',
  ]);

  /**
   * M7.3-C: locked return-condition vocabulary. GOOD returns release the
   * reservation and become sellable again; DAMAGED/DEFECTIVE/UNSALEABLE release
   * the reservation and are then written off (ADJUST-out), never returning to
   * sellable availability.
   */
  private static readonly RETURN_CONDITIONS = new Set([
    'GOOD',
    'DAMAGED',
    'DEFECTIVE',
    'UNSALEABLE',
  ]);

  /** M7.3-C: conditions that require a write-off ADJUST-out after the RELEASE. */
  private static readonly RETURN_WRITEOFF_CONDITIONS = new Set([
    'DAMAGED',
    'DEFECTIVE',
    'UNSALEABLE',
  ]);

  /**
   * M7.3-B.5: All exception states that cancellation should close.
   */
  private static readonly CANCELLABLE_EXCEPTION_STATES = [
    'OPEN',
    'RETRY_PENDING',
    'RTS_PENDING',
    'RTS_IN_PROGRESS',
    'RTS_COMPLETED',
  ];

  private static readonly EXCEPTION_TRANSITIONS: Record<string, string[]> = {
    OPEN: ['RETRY_PENDING', 'RESOLVED', 'CLOSED', 'RTS_PENDING'],
    RETRY_PENDING: ['OPEN', 'CLOSED'],
    RESOLVED: [],
    CLOSED: [],
    RTS_PENDING: ['RTS_IN_PROGRESS', 'OPEN'],
    RTS_IN_PROGRESS: ['RTS_COMPLETED'],
    RTS_COMPLETED: ['CLOSED'],
  };

  // ── M7.3-B.2: Actor Resolution ──────────────────────────────

  private resolveActorType(caller?: CallerContext): string {
    if (!caller?.role) return 'SYSTEM';
    const role = caller.role;
    if (['ADMIN', 'SUPER_ADMIN', 'MODERATOR'].includes(role)) return 'ADMIN';
    if (role === 'BUYER') return 'BUYER';
    if (['MERCHANT_OWNER', 'MERCHANT_MANAGER', 'MERCHANT_STAFF'].includes(role)) return 'MERCHANT';
    if (role === 'DRIVER') return 'DRIVER';
    return 'SYSTEM';
  }

  // ── Status Transitions ───────────────────────────────────────

  async transitionStatus(
    orderId: string,
    newStatus: string,
    userId: string,
    actorType: string,
    reason?: string,
    caller?: CallerContext,
  ) {
    // M7.3-B.2: Block CANCELLED via generic status endpoint — must use /cancel
    if (newStatus === 'CANCELLED') {
      throw new BadRequestException(
        'Cancellation must use the dedicated POST /v1/orders/:id/cancel endpoint',
      );
    }

    const order = await this.getOrder(orderId);
    if (caller) await assertOrderAccessible(this.db, caller, order);
    const expectedStatus = order['status'] as string;
    this.assertTransition(expectedStatus, newStatus);

    // M7.3-B.1 (F-01 + F-02): All state-changing operations are now atomic.
    // 1. Optimistic lock: UPDATE WHERE status = expected (F-01)
    // 2. Inventory settlement INSIDE the same transaction (F-02)
    // 3. Status history INSIDE the same transaction
    // 4. Outbox event INSIDE the same transaction (transactional outbox)
    // If the optimistic lock fails (concurrent transition), the entire
    // transaction rolls back — zero side effects.
    await this.db.db.transaction(async (tx) => {
      const flipResult = await tx
        .update(orders)
        .set({ status: newStatus, updatedAt: new Date() })
        .where(and(eq(orders.id, orderId), eq(orders.status, expectedStatus)))
        .returning({ id: orders.id });

      if (flipResult.length === 0) {
        throw new ConflictException(
          'Order status already changed — concurrent transition rejected',
        );
      }

      // Inventory settlement inside the same transaction (F-02 fix)
      await this.settleStockForStatus(orderId, newStatus, userId, tx);

      await tx.insert(orderStatusHistory).values({
        id: crypto.randomUUID(),
        orderId,
        fromStatus: expectedStatus,
        toStatus: newStatus,
        changedBy: userId,
        actorType,
        reason: reason || null,
      });

      // Outbox event inside the same transaction (transactional outbox)
      const eventMap: Record<string, string> = {
        PENDING_CONFIRMATION: 'order.pending_confirmation',
        ACCEPTED: 'order.accepted',
        PARTIALLY_ACCEPTED: 'order.partially_accepted',
        REJECTED: 'order.rejected',
        PREPARING: 'order.preparing',
        READY: 'order.ready',
        ASSIGNED: 'order.assigned',
        PICKED_UP: 'order.picked_up',
        OUT_FOR_DELIVERY: 'order.out_for_delivery',
        DELIVERED: 'order.delivered',
        COMPLETED: 'order.completed',
        CANCELLED: 'order.cancelled',
        DISPUTED: 'order.disputed',
      };

      if (eventMap[newStatus]) {
        await this.outbox.publish(
          eventMap[newStatus],
          orderId,
          { orderId, status: newStatus, storeId: order['storeId'], buyerId: order['buyerId'] },
          {},
          null,
          tx,
        );
      }
    });

    // Push the transition to connected sockets (WEB-B6 / realtime gap): the
    // buyer's personal room, the merchant's store room, and anyone tracking this
    // order. Fire-and-forget — realtime delivery must never fail the
    // authoritative DB transition + outbox publish above.
    this.realtime?.emitOrderStatusChanged(
      orderId,
      newStatus,
      order['buyerId'] as string | undefined,
      order['storeId'] as string | undefined,
    );

    // M7.3-A: Recalculate master order status after any transition
    await this.recalculateMasterOrderStatus(order['masterOrderId'] as string);

    return this.getOrder(orderId);
  }

  async cancelOrder(
    orderId: string,
    userId: string,
    reason: string,
    caller: CallerContext,
    notes?: string,
  ) {
    // M7.3-B.2: Validate cancellation reason against B.0 locked set
    if (!OrdersService.CANCELLATION_REASONS.has(reason)) {
      throw new BadRequestException(
        `Invalid cancellation reason: ${reason}. Allowed: ${[...OrdersService.CANCELLATION_REASONS].join(', ')}`,
      );
    }
    // OTHER requires explanatory notes
    if (reason === 'OTHER' && !notes?.trim()) {
      throw new BadRequestException('Cancellation reason OTHER requires explanatory notes');
    }
    if (
      !caller ||
      typeof caller.sub !== 'string' ||
      caller.sub.trim().length === 0 ||
      typeof caller.role !== 'string' ||
      caller.role.trim().length === 0
    ) {
      throw new ForbiddenException('Authenticated database actor context is missing');
    }
    if (userId !== caller.sub) {
      throw new ForbiddenException('Cancellation actor must match the authenticated caller');
    }

    const actorId: string = caller.sub;
    const actorRole: string = caller.role;
    const runAsCaller = <T>(operation: () => Promise<T>): Promise<T> =>
      this.db.withActorContext(
        {
          actorKind: 'user',
          actorId,
          actorRole,
          activeOrgId: caller.activeOrg ?? null,
        },
        operation,
      );

    const order = await runAsCaller(async () => {
      const order = await this.getOrder(orderId);

      // A3-1: object-level check — buyers cancel their own orders, merchants
      // cancel orders their org fulfills, platform staff bypass.
      await assertOrderAccessible(this.db, caller, order);

      // Can only cancel pre-DELIVERED (SUBMITTED is auto-advance, not user-cancellable)
      // M7.3-B.5: OUT_FOR_DELIVERY added — cancellation must win over active RTS.
      const cancellable = [
        'PENDING_CONFIRMATION',
        'ACCEPTED',
        'PARTIALLY_ACCEPTED',
        'PREPARING',
        'READY',
        'PAYMENT_PENDING',
        'PAYMENT_CONFIRMED',
        'OUT_FOR_DELIVERY',
      ];
      if (!cancellable.includes(order['status'])) {
        throw new ConflictException(`Cannot cancel order in ${order['status']} status`);
      }

      // M7.3-B.2: Resolve actor type from caller context (not hardcoded BUYER)
      const actorType = this.resolveActorType(caller);
      const expectedStatus = order['status'] as string;

      // M7.3-B.2: Dedicated atomic transaction — NOT delegating to transitionStatus()
      // Includes: optimistic lock, inventory settlement, shipment sync,
      // shipment event, order history, cancellation metadata, outbox events.
      await this.db.db.transaction(async (tx) => {
        // 1. Optimistic lock: UPDATE WHERE status = expected
        const flipResult = await tx
          .update(orders)
          .set({
            status: 'CANCELLED',
            cancellationReason: reason,
            cancellationActorType: actorType,
            cancellationActorId: caller.sub,
            cancelledAt: new Date(),
            updatedAt: new Date(),
          })
          .where(and(eq(orders.id, orderId), eq(orders.status, expectedStatus)))
          .returning({ id: orders.id });

        if (flipResult.length === 0) {
          throw new ConflictException(
            'Order status already changed — concurrent transition rejected',
          );
        }

        // 2. Inventory settlement inside the same transaction
        await this.settleStockForStatus(orderId, 'CANCELLED', userId, tx);

        // 3. Shipment synchronization: cancel associated shipment if it exists
        // Use direct select (not tx.query.shipments) so it works with any
        // drizzle instance — some test harnesses don't register shipments in schema.
        const shipmentRows = await tx
          .select({ id: shipments.id, status: shipments.status })
          .from(shipments)
          .where(eq(shipments.orderId, orderId))
          .orderBy(shipments.createdAt)
          .limit(1);
        const shipment = shipmentRows[0] ?? null;

        if (shipment) {
          const shipmentId = shipment['id'] as string;
          // Only cancel shipments not already in a terminal state
          const shipmentStatus = shipment['status'] as string;
          const cancellableShipmentStatuses = ['PREPARING', 'READY', 'ASSIGNED', 'PICKED_UP'];
          if (cancellableShipmentStatuses.includes(shipmentStatus)) {
            await tx
              .update(shipments)
              .set({
                status: 'CANCELLED',
                cancelledAt: new Date(),
                cancellationReason: reason,
                // M7.3-B.3.3.1: initial carrier-cancel status so the worker
                // can consume the event asynchronously.
                carrierCancelStatus: 'PENDING',
                carrierCancelIdempotencyKey: `carrier-cancel:${shipmentId}`,
                updatedAt: new Date(),
              })
              .where(eq(shipments.id, shipmentId));

            // 4. Shipment event: insert CANCELLED event
            await tx.insert(shipmentEvents).values({
              id: crypto.randomUUID(),
              shipmentId,
              eventType: 'CANCELLED',
              actorUserId: userId,
              actorType,
              notes: reason,
            });
          }

          // 4b. Carrier cancellation outbox event (M7.3-B.3.3.1).
          // Created atomically inside the cancellation transaction so the
          // worker can asynchronously call the external carrier's CancelPickup.
          // The worker checks provider capability and carrierPickupId.
          await this.outbox.publish(
            'shipping.carrier.cancel',
            shipmentId,
            { shipmentId },
            { storeId: order['storeId'] },
            null,
            tx,
          );

          // 4c. M7.3-B.4 + M7.3-B.5: Close any open/retry-pending/RTS exception
          // inside the SAME cancellation transaction. Cancellation is authoritative —
          // no cancelled shipment may remain retryable or in RTS.
          const exceptionFlip = await tx
            .update(shipments)
            .set({
              exceptionStatus: 'CLOSED',
              exceptionResolvedAt: new Date(),
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(shipments.id, shipmentId),
                inArray(shipments.exceptionStatus, OrdersService.CANCELLABLE_EXCEPTION_STATES),
              ),
            )
            .returning({ id: shipments.id, exceptionStatus: shipments.exceptionStatus });

          if (exceptionFlip.length > 0) {
            const prevExc = (exceptionFlip[0] as any).exceptionStatus as string;
            const rtsCancelled = OrdersService.RTS_ACTIVE_STATES.includes(prevExc);
            await tx.insert(shipmentEvents).values({
              id: crypto.randomUUID(),
              shipmentId,
              eventType: 'DELIVERY_EXCEPTION_CLOSED',
              actorUserId: userId,
              actorType,
              notes: rtsCancelled
                ? `Closed: order cancelled (RTS cancelled, was ${prevExc})`
                : 'Closed: order cancelled',
              metadata: { reason, previousExceptionStatus: prevExc },
            });
          }
        }

        // 5. Order status history with correct actorType
        await tx.insert(orderStatusHistory).values({
          id: crypto.randomUUID(),
          orderId,
          fromStatus: expectedStatus,
          toStatus: 'CANCELLED',
          changedBy: userId,
          actorType,
          reason: notes ? `${reason}: ${notes}` : reason,
        });

        // 6. Outbox: order.cancelled event
        await this.outbox.publish(
          'order.cancelled',
          orderId,
          {
            orderId,
            status: 'CANCELLED',
            storeId: order['storeId'],
            buyerId: order['buyerId'],
            actorType,
            reason,
            source: 'cancelOrder',
          },
          {},
          null,
          tx,
        );

        // 7. Outbox: shipment.cancelled event (if shipment exists)
        if (shipment) {
          await this.outbox.publish(
            'shipment.cancelled',
            shipment['id'] as string,
            {
              shipmentId: shipment['id'],
              orderId,
              status: 'CANCELLED',
              reason,
              actorType,
              source: 'cancelOrder',
            },
            {},
            null,
            tx,
          );
        }

        // 8. P12: Cancel associated payment record (if non-terminal)
        if (this.payments) {
          try {
            const payment = await this.payments.getPaymentForOrder(orderId);
            if (
              payment &&
              !['CONFIRMED', 'EXPIRED', 'CANCELLED', 'REFUNDED'].includes(payment.status)
            ) {
              await this.payments.cancelPayment(payment.id, userId, tx);
            }
          } catch {
            /* best-effort — order cancellation is authoritative */
          }
        }
      });
      return order;
    });

    // Post-commit: realtime emit
    this.realtime?.emitOrderStatusChanged(
      orderId,
      'CANCELLED',
      order['buyerId'] as string | undefined,
      order['storeId'] as string | undefined,
    );

    // Recalculate master order status after cancellation
    return runAsCaller(async () => {
      await this.recalculateMasterOrderStatus(order['masterOrderId'] as string);
      return this.getOrder(orderId);
    });
  }

  // ── Queries ──────────────────────────────────────────────────

  async getMasterOrder(id: string, caller?: CallerContext) {
    const master = await this.db.db.query.masterOrders.findFirst({
      where: eq(masterOrders.id, id),
    });
    if (!master) throw new NotFoundException('Master order not found');

    const subOrders = await this.db.db.query.orders.findMany({
      where: eq(orders.masterOrderId, id),
    });
    if (caller) {
      await assertMasterOrderAccessible(
        this.db,
        caller,
        { buyerId: master['buyerId'] },
        subOrders.map((so) => so['storeId'] as string),
      );
    }

    const itemsByOrder: Record<string, any[]> = {};
    for (const so of subOrders) {
      itemsByOrder[so['id']] = await this.db.db.query.orderItems.findMany({
        where: eq(orderItems.orderId, so['id']),
      });
    }

    const identified = await attachOrderIdentity(this.db.db, subOrders);
    const totals = totalsByCurrency(identified);
    const currencies = Object.keys(totals);
    const soleCurrency = currencies.length === 1 ? currencies[0] : undefined;

    return {
      ...master,
      // Seller name and currency per sub-order (A2-4/A4-6): a buyer reading a
      // multi-supplier order needs to know who ships each part and in what money.
      subOrders: identified.map((so) => ({ ...so, items: itemsByOrder[so['id']] || [] })),
      // A master order can span suppliers with different currencies, so a single
      // grand total is not an amount anyone could pay. One code when they agree,
      // null when they do not — `totalsByCurrency` is always the honest answer.
      currency: soleCurrency ?? null,
      totalsByCurrency: totals,
    };
  }

  async getOrder(id: string) {
    const order = await this.db.db.query.orders.findFirst({
      where: eq(orders.id, id),
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  /**
   * Returns only variant identifiers from a persisted order's lines.
   * Callers cannot use this projection to mutate or bypass order ownership.
   */
  async listPurchasedVariantIds(orderId: string): Promise<string[]> {
    const items = await this.db.db.query.orderItems.findMany({
      where: eq(orderItems.orderId, orderId),
      columns: { variantId: true },
    });
    return items
      .map((item) => item.variantId)
      .filter(
        (variantId): variantId is string => typeof variantId === 'string' && variantId.length > 0,
      );
  }

  async getOrderWithItems(id: string, caller?: CallerContext) {
    const order = await this.getOrder(id);
    if (caller) await assertOrderAccessible(this.db, caller, order);
    const items = await this.db.db.query.orderItems.findMany({
      where: eq(orderItems.orderId, id),
    });

    // PHASE 12: Enrich items with offer attribution (seller lead-time, MOQ, status)
    // PHASE 15 upgrade: prefer the immutable `offer_snapshot` persisted at
    // checkout; the live `merchant_offers` row is only consulted as a fallback
    // so historical orders remain truthful even after the offer is edited,
    // suspended, or deleted (FK `ON DELETE SET NULL` clears `offer_id` but the
    // snapshot lives on the line forever).
    const itemOfferIds = items.map((i) => i['offerId']).filter(Boolean) as string[];
    let offerMap: Map<
      string,
      { leadTimeDays: number | null; moq: number; status: string; storeId: string }
    > | null = null;
    if (itemOfferIds.length > 0) {
      const offers = await this.db.db.query.merchantOffers.findMany({
        where: inArray(merchantOffers.id, itemOfferIds),
        columns: { id: true, leadTimeDays: true, moq: true, status: true, storeId: true },
      });
      offerMap = new Map(
        offers.map((o) => [
          o.id,
          { leadTimeDays: o.leadTimeDays, moq: o.moq, status: o.status, storeId: o.storeId },
        ]),
      );
    }
    const enrichedItems = items.map((item) => {
      const oid = item['offerId'] as string | null;
      // Snapshot wins: it reflects what the buyer agreed to at checkout time.
      const snap = item['offerSnapshot'] as
        | { leadTimeDays: number | null; moq: number; snapshotStatus: string; storeId: string }
        | null
        | undefined;
      const offer = snap
        ? {
            leadTimeDays: snap.leadTimeDays,
            moq: snap.moq,
            status: snap.snapshotStatus,
            storeId: snap.storeId,
            source: 'snapshot' as const,
          }
        : oid && offerMap
          ? { ...offerMap.get(oid)!, source: 'live' as const }
          : null;
      return { ...item, offer };
    });

    const breakdown = await this.db.db.query.orderFinancialBreakdown.findFirst({
      where: eq(orderFinancialBreakdown.orderId, id),
    });
    const identified = (await attachOrderIdentity(this.db.db, [order]))[0]!;
    const enriched = (await attachBuyerContacts(this.db.db, [identified]))[0]!;
    return {
      ...enriched,
      items: enrichedItems,
      financialBreakdown: breakdown,
    };
  }

  async listOrders(buyerId?: string, storeId?: string, status?: string, caller?: CallerContext) {
    // A3-1: merchants may only list orders for stores in their own org, and a
    // scoped caller without a store filter is pinned to their own orders.
    if (storeId && caller) await assertStoreInOrg(this.db, caller, storeId);
    if (caller && !storeId && !isTenantPrivileged(caller)) buyerId = caller.sub;
    const conditions = [];
    if (buyerId) conditions.push(eq(orders.buyerId, buyerId));
    if (storeId) conditions.push(eq(orders.storeId, storeId));
    if (status) conditions.push(eq(orders.status, status));

    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const rows = await this.db.db.query.orders.findMany({
      where,
      orderBy: [desc(orders.createdAt)],
    });
    // The buyer's list and the merchant's queue both render these rows, and both
    // need the supplier's name and currency to label an amount at all.
    const identified = await attachOrderIdentity(this.db.db, rows);
    // These rows carry no `items`, so the count is what the cards can honestly
    // show instead of `items?.length` (A5-16).
    const counted = await attachItemCounts(this.db.db, identified);
    // Buyer contact resolution moved server-side so the merchant queue stops
    // degrading to "Buyer <id>" when the org-scoped customers directory misses
    // a first-time buyer, a mismatched activeOrg, or a cancelled-only history.
    // One batched users read for the whole page.
    return attachBuyerContacts(this.db.db, counted);
  }

  async getStatusHistory(orderId: string, caller?: CallerContext) {
    if (caller) {
      const order = await this.getOrder(orderId);
      await assertOrderAccessible(this.db, caller, order);
    }
    return this.db.db.query.orderStatusHistory.findMany({
      where: eq(orderStatusHistory.orderId, orderId),
      orderBy: [orderStatusHistory.createdAt],
    });
  }

  /**
   * A4-7: copy a past order back into the buyer's active cart.
   *
   * This used to be a stub: the loop body only ensured a cart row existed, yet
   * the response still said "Items re-added to cart". Lines now go through
   * `CartService.addItem`, which is the single place that verifies the variant is
   * still listed, derives the store from the product, and snapshots the current
   * tier price — a reorder must not quietly re-introduce stale prices.
   *
   * One line being unavailable (delisted variant, withdrawn price list) is
   * reported per line instead of failing the whole reorder, because the cart is
   * already partially written by the time the first error can surface.
   */
  async reorder(orderId: string, buyerId: string) {
    if (!this.cart) {
      throw new InternalServerErrorException('Cart service unavailable — reorder cannot proceed');
    }

    // The route is addressed by master id, but the web and mobile order detail
    // screens both pass the sub-order id they are showing, so accept either.
    let masterId = orderId;
    const asMaster = await this.db.db.query.masterOrders.findFirst({
      where: eq(masterOrders.id, orderId),
    });
    if (!asMaster) {
      masterId = (await this.getOrder(orderId))['masterOrderId'] ?? orderId;
    }

    const master = await this.getMasterOrder(masterId);
    if (master['buyerId'] !== buyerId) {
      throw new BadRequestException('Not your order');
    }

    const added: { title: string; quantity: number }[] = [];
    const skipped: { title: string; reason: string }[] = [];

    // Keep variant lines batched; product-only offer lines use the single-line
    // path because they have no variant identifier.
    const variantLines: { variantId: string; quantity: number; title: string }[] = [];
    const productOfferLines: { productId: string; offerId: string; quantity: number; title: string }[] = [];
    for (const subOrder of master['subOrders']) {
      for (const item of subOrder['items'] || []) {
        const title = item['title'] || item['sku'] || item['productId'] || item['variantId'];
        const quantity = item['qtyConfirmed'] ?? item['quantity'];
        if (item['variantId']) variantLines.push({ variantId: item['variantId'], quantity, title });
        else if (item['productId'] && item['offerId']) productOfferLines.push({ productId: item['productId'], offerId: item['offerId'], quantity, title });
        else skipped.push({ title, reason: 'This historical order line has no purchasable product or offer reference' });
      }
    }
    if (variantLines.length > 0) {
      const batchResult = await this.cart.addItems(
        buyerId,
        variantLines.map((line) => ({ variantId: line.variantId, quantity: line.quantity })),
      );
      for (const line of variantLines) {
        if (batchResult.added.includes(line.variantId)) added.push({ title: line.title, quantity: line.quantity });
      }
      for (const skippedLine of batchResult.skipped) {
        const line = variantLines.find((candidate) => candidate.variantId === skippedLine.variantId);
        skipped.push({ title: line?.title || skippedLine.variantId, reason: skippedLine.reason });
      }
    }
    for (const line of productOfferLines) {
      try {
        await this.cart.addItem(buyerId, { productId: line.productId, offerId: line.offerId, quantity: line.quantity } as any);
        added.push({ title: line.title, quantity: line.quantity });
      } catch (error) {
        skipped.push({ title: line.title, reason: error instanceof Error ? error.message : 'Could not reorder product offer' });
      }
    }

    return {
      masterOrderId: masterId,
      added,
      skipped,
      cart: await this.cart.getActiveCartWithItems(buyerId),
    };
  }

  // ── Re-Price Guard ──────────────────────────────────────────

  private async checkPriceDeltas(orderId: string, storeId: string): Promise<PriceDelta[]> {
    const items = await this.db.db.query.orderItems.findMany({
      where: eq(orderItems.orderId, orderId),
    });

    const deltas: PriceDelta[] = [];

    // Use the same shared resolver that the cart uses (A5-1) so the re-price
    // guard compares apples-to-apples against the checkout snapshot.
    // Preserve the exact offer selected at add-to-cart. Re-resolving only by
    // store/variant can silently switch from a product-default offer to a
    // variant-specific offer (or another offer's price book) during checkout.
    const offerBackedItems = items.filter((item) => item['offerId']);
    const selectedOfferIds = [
      ...new Set(offerBackedItems.map((item) => item['offerId'] as string)),
    ];
    const selectedOffers =
      selectedOfferIds.length > 0
        ? await this.db.db.query.merchantOffers.findMany({
            where: inArray(merchantOffers.id, selectedOfferIds),
          })
        : [];
    const variantOfferBackedItems = offerBackedItems.filter((item) => typeof item['variantId'] === 'string');
    const selectedOfferPrices = await resolveSelectedOfferPrices(
      this.db.db,
      selectedOffers,
      variantOfferBackedItems.map((item) => ({
        offerId: item['offerId'] as string,
        variantId: item['variantId'] as string,
        quantity: item['quantity'],
      })),
    );
    const selectedOfferById = new Map(selectedOffers.map((offer) => [offer.id, offer]));

    // Resolve each line using its pricing model. Product-level offers without
    // variants use their current explicit base price; variant-backed lines keep
    // using the shared tier resolver.
    for (const item of items) {
      let currentPrice: number | null = null;
      if (item['variantId'] == null) {
        const offer = item['offerId'] ? selectedOfferById.get(item['offerId'] as string) : null;
        currentPrice = offer?.basePriceMinor ?? null;
      } else {
        const tier = item['offerId']
          ? selectedOfferPrices.get(selectedOfferPriceKey(item['offerId'] as string, item['variantId'], item['quantity']))
          : (await resolveOfferPrices(this.db.db, storeId, [item['variantId']], item['quantity'], { ladder: false })).get(item['variantId']);
        currentPrice = tier?.unitPriceMinor ?? null;
      }
      if (currentPrice == null) continue;
      const snapshotPrice = item['unitPriceMinor'];
      const delta = currentPrice - snapshotPrice;
      const deltaPercent = snapshotPrice > 0 ? (delta / snapshotPrice) * 100 : 0;

      deltas.push({
        itemId: item['id'],
        variantId: item['variantId'] ?? null,
        sku: item['sku'],
        snapshotPrice,
        currentPrice,
        delta,
        deltaPercent: Math.round(deltaPercent * 100) / 100,
      });
    }

    return deltas;
  }

  // ── M7.1 Fulfillment ─────────────────────────────────────────

  /**
   * Create a shipment record when an order is accepted.
   * One shipment per merchant sub-order (not per master order).
   *
   * M7.2.2: Snapshots delivery address from master order and shipping method
   * from sub-order metadata so historical shipments are self-contained.
   */
  private async createShipment(orderId: string, storeId: string, actorUserId: string) {
    const shipmentId = crypto.randomUUID();

    // Look up the sub-order and its master order for snapshot data
    const order = await this.db.db.query.orders.findFirst({
      where: eq(orders.id, orderId),
    });
    if (!order) throw new NotFoundException('Order not found while creating shipment');
    if (order.storeId !== storeId) {
      throw new ConflictException('Shipment store does not match its sub-order');
    }

    let deliveryAddress: Record<string, unknown> | null = null;
    let shippingMethodId: string | null = null;
    const master = await this.db.db.query.masterOrders.findFirst({
      where: eq(masterOrders.id, order['masterOrderId']),
    });
    deliveryAddress = (master?.['deliveryAddress'] as Record<string, unknown>) || null;
    const meta = (order['metadata'] as Record<string, unknown>) || {};
    shippingMethodId = (meta['shippingMethodId'] as string) || null;

    await this.db.db.insert(shipments).values({
      id: shipmentId,
      orderId,
      storeId,
      status: 'PREPARING',
      deliveryAddress: deliveryAddress || undefined,
      shippingMethodId: shippingMethodId || undefined,
    });
    await this.db.db.insert(shipmentEvents).values({
      id: crypto.randomUUID(),
      shipmentId,
      eventType: 'PREPARING',
      actorUserId,
      actorType: 'MERCHANT',
      notes: 'Shipment created on order acceptance',
    });
    return shipmentId;
  }

  /**
   * Merchant marks order as being prepared.
   * ACCEPTED → PREPARING (shipment already in PREPARING from accept).
   */
  async prepareOrder(orderId: string, userId: string, caller?: CallerContext) {
    return this.fulfillmentTransition(orderId, 'PREPARING', userId, 'MERCHANT', caller);
  }

  /**
   * Merchant marks order as ready for pickup/assignment.
   * PREPARING → READY
   */
  async readyOrder(orderId: string, userId: string, caller?: CallerContext) {
    return this.fulfillmentTransition(orderId, 'READY', userId, 'MERCHANT', caller);
  }

  /**
   * Merchant assigns a driver to the order.
   * READY → ASSIGNED. Atomically updates shipment with driver assignment.
   */
  async assignDriver(orderId: string, driverId: string, userId: string, caller?: CallerContext) {
    const order = await this.getOrder(orderId);
    if (caller) await assertOrderAccessible(this.db, caller, order);
    this.assertTransition(order['status'], 'ASSIGNED');

    const shipment = await this.getShipmentByOrderId(orderId);
    if (!shipment) throw new NotFoundException('Shipment not found for order');
    if (shipment['status'] !== 'PREPARING' && shipment['status'] !== 'READY') {
      throw new ConflictException(`Shipment cannot be assigned in status ${shipment['status']}`);
    }

    // Driver eligibility is a shipping-domain ownership invariant. Fail closed
    // if the ShippingService contract is unavailable; never accept an
    // arbitrary user UUID or write the assignment before validation.
    if (!this.shipping) {
      throw new InternalServerErrorException('Driver eligibility validation is unavailable');
    }
    await this.shipping.assertDriverEligibleForStore(driverId, order['storeId'] as string);

    // Atomic optimistic lock on order status
    const flipResult = await this.db.db
      .update(orders)
      .set({ status: 'ASSIGNED', updatedAt: new Date() })
      .where(and(eq(orders.id, orderId), eq(orders.status, order['status'])))
      .returning({ id: orders.id });

    if (flipResult.length === 0) {
      throw new ConflictException('Order status already changed — concurrent assignment rejected');
    }

    // Update shipment with driver assignment
    await this.db.db
      .update(shipments)
      .set({
        status: 'ASSIGNED',
        assignedDriverId: driverId,
        assignedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(shipments.id, shipment['id']));

    // Shipment event
    await this.db.db.insert(shipmentEvents).values({
      id: crypto.randomUUID(),
      shipmentId: shipment['id'],
      eventType: 'ASSIGNED',
      actorUserId: userId,
      actorType: 'MERCHANT',
      notes: `Driver ${driverId} assigned`,
    });

    // Order status history
    await this.recordStatusChange(orderId, order['status'], 'ASSIGNED', userId, 'MERCHANT');
    await this.outbox.publish('order.fulfillment.assigned', orderId, {
      orderId,
      storeId: order['storeId'],
      driverId,
    });

    // M7.3-A: Recalculate master order status after driver assignment
    await this.recalculateMasterOrderStatus(order['masterOrderId'] as string);

    // Realtime notification
    this.realtime?.server
      ?.to(`order:${orderId}`)
      .emit('order:updated', { orderId, status: 'ASSIGNED' });

    return this.getOrder(orderId);
  }

  /**
   * Driver confirms pickup.
   * ASSIGNED → PICKED_UP
   */
  async pickupOrder(orderId: string, userId: string, caller?: CallerContext) {
    return this.driverFulfillmentTransition(orderId, 'PICKED_UP', userId, caller);
  }

  /**
   * Driver marks as out for delivery.
   * PICKED_UP → OUT_FOR_DELIVERY
   */
  async outForDeliveryOrder(orderId: string, userId: string, caller?: CallerContext) {
    return this.driverFulfillmentTransition(orderId, 'OUT_FOR_DELIVERY', userId, caller);
  }

  /**
   * Driver confirms delivery.
   * OUT_FOR_DELIVERY → DELIVERED
   */
  async deliverOrder(orderId: string, userId: string, caller?: CallerContext) {
    const order = await this.getOrder(orderId);
    if (caller) {
      await assertOrderAccessible(this.db, caller, order);
      const DRIVER_ROLES = ['DRIVER', 'ADMIN', 'SUPER_ADMIN'];
      if (caller.role && !DRIVER_ROLES.includes(caller.role)) {
        throw new ForbiddenException(
          `Role ${caller.role} cannot perform driver fulfillment actions`,
        );
      }
    }
    this.assertTransition(order['status'], 'DELIVERED');

    const shipment = await this.getShipmentByOrderId(orderId);
    if (!shipment) throw new NotFoundException('Shipment not found for order');

    // Verify driver ownership
    await this.assertDriverOwnership(shipment, userId);

    // M7.3-B.4: Atomic delivery transaction — order flip, attempt counting,
    // exception resolution, stock settlement, shipment update, events, outbox.
    const shipmentId = shipment['id'] as string;

    // M7.3-B.5: Block delivery when RTS is active.
    const excStatus = (shipment as any)['exceptionStatus'] as string | null;
    if (excStatus && excStatus !== 'OPEN' && excStatus !== 'RESOLVED') {
      throw new ConflictException(`Delivery blocked: RTS active (status: ${excStatus})`);
    }

    const hasOpenException = excStatus === 'OPEN';

    await this.db.db.transaction(async (tx) => {
      // 1. Atomic optimistic lock on order status
      const flipResult = await tx
        .update(orders)
        .set({ status: 'DELIVERED', updatedAt: new Date() })
        .where(and(eq(orders.id, orderId), eq(orders.status, order['status'])))
        .returning({ id: orders.id });

      if (flipResult.length === 0) {
        throw new ConflictException('Order status already changed — concurrent delivery rejected');
      }

      // 2. Settle stock (SALE movement) inside the same transaction
      await this.settleStockForStatus(orderId, 'DELIVERED', userId, tx);

      // 3. Update shipment: DELIVERED + increment delivery_attempts (M7.3-B.4)
      const shipmentUpdate: Record<string, any> = {
        status: 'DELIVERED',
        deliveredAt: new Date(),
        deliveryAttempts: sql`${shipments.deliveryAttempts} + 1`,
        updatedAt: new Date(),
      };

      // M7.3-B.4: Auto-resolve open exception on successful delivery
      if (hasOpenException) {
        shipmentUpdate['exceptionStatus'] = 'RESOLVED';
        shipmentUpdate['exceptionResolvedAt'] = new Date();
      }

      await tx.update(shipments).set(shipmentUpdate).where(eq(shipments.id, shipmentId));

      // 4. Shipment event: DELIVERED
      await tx.insert(shipmentEvents).values({
        id: crypto.randomUUID(),
        shipmentId,
        eventType: 'DELIVERED',
        actorUserId: userId,
        actorType: 'DRIVER',
      });

      // 5. M7.3-B.4: Exception resolution event (if applicable)
      if (hasOpenException) {
        await tx.insert(shipmentEvents).values({
          id: crypto.randomUUID(),
          shipmentId,
          eventType: 'DELIVERY_EXCEPTION_RESOLVED',
          actorUserId: userId,
          actorType: 'DRIVER',
          notes: 'Auto-resolved: delivery confirmed by driver',
          metadata: { resolvedBy: 'delivery', exceptionType: (shipment as any)['exceptionType'] },
        });

        await tx.insert(outboxEvents).values({
          id: crypto.randomUUID(),
          eventType: 'shipment.delivery_exception_resolved',
          aggregateId: shipmentId,
          payload: { shipmentId, orderId, resolution: 'delivery' },
          metadata: { storeId: order['storeId'] },
          status: 'PENDING',
        });
      }

      // 6. Order status history
      await tx.insert(orderStatusHistory).values({
        id: crypto.randomUUID(),
        orderId,
        fromStatus: order['status'] as string,
        toStatus: 'DELIVERED',
        changedBy: userId,
        actorType: 'DRIVER',
      });

      // 7. Outbox: order delivered
      await tx.insert(outboxEvents).values({
        id: crypto.randomUUID(),
        eventType: 'order.fulfillment.delivered',
        aggregateId: orderId,
        payload: { orderId, storeId: order['storeId'] },
        metadata: {},
        status: 'PENDING',
      });
    });

    this.realtime?.server
      ?.to(`order:${orderId}`)
      .emit('order:updated', { orderId, status: 'DELIVERED' });

    // M7.3-A: Schedule auto-completion after the configured window
    const windowHours = parseInt(process.env['ORDER_AUTO_COMPLETE_HOURS'] || '72', 10);
    const autoCompleteAt = new Date(Date.now() + windowHours * 60 * 60 * 1000);
    await this.db.db
      .update(orders)
      .set({ autoCompleteAt, updatedAt: new Date() })
      .where(eq(orders.id, orderId));

    // M7.3-A: Recalculate master order status after delivery
    await this.recalculateMasterOrderStatus(order['masterOrderId'] as string);

    return this.getOrder(orderId);
  }

  // ── M7.3-B.4: Delivery Exception Lifecycle ──────────────────────

  /**
   * Report a delivery exception on a shipment.
   *
   * POST /v1/shipments/:id/exception
   *
   * Authorization:
   *   DRIVER  — assigned shipments only
   *   MERCHANT — own-store shipments
   *   ADMIN   — any shipment
   *
   * Idempotency:
   *   Same exception type already OPEN → 200 (return existing)
   *   Different exception type OPEN → 409
   *
   * Concurrency:
   *   Atomic optimistic claim: UPDATE WHERE exception_status IS NULL
   *   If order has already transitioned past OUT_FOR_DELIVERY, exception is rejected.
   */
  async reportShipmentException(
    shipmentId: string,
    exceptionType: string,
    notes: string | undefined,
    caller: CallerContext,
  ) {
    // 1. Validate exception type
    if (!OrdersService.EXCEPTION_TYPES.has(exceptionType)) {
      throw new BadRequestException(
        `Invalid exception type: ${exceptionType}. Allowed: ${[...OrdersService.EXCEPTION_TYPES].join(', ')}`,
      );
    }

    // 2. Notes required for certain types
    if (OrdersService.EXCEPTION_NOTE_REQUIRED.has(exceptionType) && !notes?.trim()) {
      throw new BadRequestException(`Exception type ${exceptionType} requires explanatory notes`);
    }

    // 3. Load shipment
    const shipment = await this.db.db.query.shipments.findFirst({
      where: eq(shipments.id, shipmentId),
    });
    if (!shipment) throw new NotFoundException('Shipment not found');

    // 4. Authorization
    await this.assertShipmentAccessibleForException(shipment, caller);

    // 5. Load order — must be OUT_FOR_DELIVERY
    const order = await this.getOrder(shipment.orderId);
    if ((order['status'] as string) !== 'OUT_FOR_DELIVERY') {
      throw new ConflictException(
        `Cannot report exception: order is ${order['status']}, expected OUT_FOR_DELIVERY`,
      );
    }

    // 6. Shipment must not be in terminal state
    const shipmentStatus = shipment.status as string;
    if (['DELIVERED', 'COMPLETED', 'CANCELLED'].includes(shipmentStatus)) {
      throw new ConflictException(`Cannot report exception: shipment is ${shipmentStatus}`);
    }

    // 7. Idempotency — same type already OPEN → return existing
    if (
      (shipment as any)['exceptionStatus'] === 'OPEN' &&
      (shipment as any)['exceptionType'] === exceptionType
    ) {
      return {
        shipmentId,
        exceptionStatus: 'OPEN',
        exceptionType,
        exceptionNotes: (shipment as any)['exceptionNotes'],
        exceptionAt: (shipment as any)['exceptionAt'],
        deliveryAttempts: (shipment as any)['deliveryAttempts'],
        idempotent: true,
      };
    }

    // 8. Different exception already OPEN → 409
    if ((shipment as any)['exceptionStatus'] === 'OPEN') {
      throw new ConflictException(
        `Shipment already has open exception: ${(shipment as any)['exceptionType']}`,
      );
    }

    // 9. Atomic transaction: claim exception slot
    const actorType = this.resolveActorType(caller);
    const now = new Date();

    await this.db.db.transaction(async (tx) => {
      // Re-verify order status inside transaction (BD-B4-007 / CR-04)
      const orderCheck = await tx.query.orders.findFirst({
        where: eq(orders.id, shipment.orderId),
        columns: { status: true },
      });
      if (!orderCheck || (orderCheck as any)['status'] !== 'OUT_FOR_DELIVERY') {
        throw new ConflictException('Order status changed before exception could be recorded');
      }

      // Optimistic lock: claim NULL → OPEN
      const flipResult = await tx
        .update(shipments)
        .set({
          exceptionStatus: 'OPEN',
          exceptionType,
          exceptionNotes: notes || null,
          exceptionAt: now,
          updatedAt: now,
        })
        .where(and(eq(shipments.id, shipmentId), sql`${shipments.exceptionStatus} IS NULL`))
        .returning({ id: shipments.id });

      if (flipResult.length === 0) {
        throw new ConflictException('Exception slot already claimed — concurrent report rejected');
      }

      // Shipment event
      await tx.insert(shipmentEvents).values({
        id: crypto.randomUUID(),
        shipmentId,
        eventType: 'DELIVERY_EXCEPTION',
        actorUserId: caller.sub,
        actorType,
        notes: notes || exceptionType,
        metadata: { exceptionType },
      });

      // Outbox event
      await tx.insert(outboxEvents).values({
        id: crypto.randomUUID(),
        eventType: 'shipment.delivery_exception',
        aggregateId: shipmentId,
        payload: { shipmentId, orderId: shipment.orderId, exceptionType, notes },
        metadata: { storeId: shipment.storeId },
        status: 'PENDING',
      });
    });

    return {
      shipmentId,
      exceptionStatus: 'OPEN',
      exceptionType,
      exceptionNotes: notes || null,
      exceptionAt: now.toISOString(),
      deliveryAttempts: (shipment as any)['deliveryAttempts'],
      idempotent: false,
    };
  }

  /**
   * Authorize a delivery retry.
   *
   * POST /v1/shipments/:id/retry
   *
   * Authorization: MERCHANT, ADMIN only (DRIVER cannot authorize retry).
   *
   * Preconditions:
   *   exception_status = OPEN
   *   delivery_attempts < max_delivery_attempts
   *   shipment not CANCELLED
   *   order not CANCELLED or terminal
   *
   * Transition: OPEN → RETRY_PENDING (optimistic lock)
   */
  async authorizeShipmentRetry(shipmentId: string, caller: CallerContext) {
    // 1. Authorization: merchant or admin only
    const allowedRoles = [
      'MERCHANT_OWNER',
      'MERCHANT_STAFF',
      'MERCHANT_MANAGER',
      'ADMIN',
      'SUPER_ADMIN',
      'MODERATOR',
    ];
    const privileged = ['ADMIN', 'SUPER_ADMIN', 'MODERATOR'].includes(caller.role || '');
    if (!privileged && !allowedRoles.includes(caller.role || '')) {
      throw new ForbiddenException(`Role ${caller.role} cannot authorize delivery retry`);
    }

    // 2. Load shipment
    const shipment = await this.db.db.query.shipments.findFirst({
      where: eq(shipments.id, shipmentId),
    });
    if (!shipment) throw new NotFoundException('Shipment not found');

    // 3. Tenant check
    await this.assertShipmentAccessibleForException(shipment, caller);

    // 4. Exception must be OPEN
    if ((shipment as any)['exceptionStatus'] !== 'OPEN') {
      throw new ConflictException(
        `Cannot retry: exception status is ${(shipment as any)['exceptionStatus'] || 'none'}, expected OPEN`,
      );
    }

    // 5. Max attempts check
    const attempts = (shipment as any)['deliveryAttempts'] as number;
    const maxAttempts = (shipment as any)['maxDeliveryAttempts'] as number;
    if (attempts >= maxAttempts) {
      throw new ConflictException(`Maximum delivery attempts reached (${attempts}/${maxAttempts})`);
    }

    // 6. Shipment must not be CANCELLED
    if ((shipment.status as string) === 'CANCELLED') {
      throw new ConflictException('Cannot retry: shipment is CANCELLED');
    }

    // 7. Order must not be CANCELLED or terminal
    const order = await this.getOrder(shipment.orderId);
    const orderStatus = order['status'] as string;
    if (['CANCELLED', 'DELIVERED', 'COMPLETED', 'DISPUTED'].includes(orderStatus)) {
      throw new ConflictException(`Cannot retry: order is ${orderStatus}`);
    }

    // 8. Idempotency: already RETRY_PENDING → 409
    // (handled by optimistic lock below)

    // 9. Atomic transition: OPEN → RETRY_PENDING
    const actorType = this.resolveActorType(caller);
    const now = new Date();

    await this.db.db.transaction(async (tx) => {
      const flipResult = await tx
        .update(shipments)
        .set({
          exceptionStatus: 'RETRY_PENDING',
          updatedAt: now,
        })
        .where(and(eq(shipments.id, shipmentId), eq(shipments.exceptionStatus, 'OPEN')))
        .returning({ id: shipments.id });

      if (flipResult.length === 0) {
        throw new ConflictException('Exception status already changed — concurrent retry rejected');
      }

      // Shipment event
      await tx.insert(shipmentEvents).values({
        id: crypto.randomUUID(),
        shipmentId,
        eventType: 'DELIVERY_RETRY_REQUESTED',
        actorUserId: caller.sub,
        actorType,
        notes: `Retry authorized (attempt ${attempts + 1}/${maxAttempts})`,
        metadata: { attemptNumber: attempts + 1, maxAttempts },
      });

      // Outbox event
      await tx.insert(outboxEvents).values({
        id: crypto.randomUUID(),
        eventType: 'shipment.delivery_retry_requested',
        aggregateId: shipmentId,
        payload: {
          shipmentId,
          orderId: shipment.orderId,
          attemptNumber: attempts + 1,
          maxAttempts,
        },
        metadata: { storeId: shipment.storeId },
        status: 'PENDING',
      });
    });

    return {
      shipmentId,
      exceptionStatus: 'RETRY_PENDING',
      deliveryAttempts: attempts,
      maxDeliveryAttempts: maxAttempts,
    };
  }

  // ── M7.3-B.5: RTS lifecycle methods ─────────────────────────────────────

  /**
   * Request RTS (Return to Sender).
   * POST /v1/shipments/:id/rts
   *
   * Transition: OPEN → RTS_PENDING
   *
   * Authorization: MERCHANT (own store), ADMIN.
   * LOST exception: ADMIN only.
   *
   * Idempotency:
   *   Already RTS_PENDING with same context → 200 (return existing)
   *   Different RTS context → 409
   */
  async requestRTS(shipmentId: string, notes: string | undefined, caller: CallerContext) {
    // 1. Authorization: merchant or admin only (no driver, no buyer)
    const allowedRoles = [
      'MERCHANT_OWNER',
      'MERCHANT_STAFF',
      'MERCHANT_MANAGER',
      'ADMIN',
      'SUPER_ADMIN',
      'MODERATOR',
    ];
    const privileged = ['ADMIN', 'SUPER_ADMIN', 'MODERATOR'].includes(caller.role || '');
    if (!privileged && !allowedRoles.includes(caller.role || '')) {
      throw new ForbiddenException(`Role ${caller.role} cannot request RTS`);
    }

    // 2. Load shipment
    const shipment = await this.db.db.query.shipments.findFirst({
      where: eq(shipments.id, shipmentId),
    });
    if (!shipment) throw new NotFoundException('Shipment not found');

    // 3. Tenant check
    await this.assertShipmentAccessibleForException(shipment, caller);

    // 4. Shipment must not be CANCELLED
    if ((shipment.status as string) === 'CANCELLED') {
      throw new ConflictException('Cannot request RTS: shipment is CANCELLED');
    }

    // 5. Load order — must be OUT_FOR_DELIVERY
    const order = await this.getOrder(shipment.orderId);
    const orderStatus = order['status'] as string;
    if (
      orderStatus === 'CANCELLED' ||
      ['DELIVERED', 'COMPLETED', 'DISPUTED'].includes(orderStatus)
    ) {
      throw new ConflictException(`Cannot request RTS: order is ${orderStatus}`);
    }

    const exceptionType = (shipment as any)['exceptionType'] as string;
    const exceptionStatus = (shipment as any)['exceptionStatus'] as string | null;

    // 6. Idempotency: already RTS_PENDING → return existing
    if (exceptionStatus === 'RTS_PENDING') {
      return {
        shipmentId,
        exceptionStatus: 'RTS_PENDING',
        exceptionType,
        idempotent: true,
      };
    }

    // 7. If already in further RTS state → 409
    if (exceptionStatus && OrdersService.RTS_ACTIVE_STATES.includes(exceptionStatus)) {
      throw new ConflictException(`Cannot request RTS: shipment is already in ${exceptionStatus}`);
    }

    // 8. Exception must be OPEN
    if (exceptionStatus !== 'OPEN') {
      throw new ConflictException(
        `Cannot request RTS: exception status is ${exceptionStatus || 'none'}, expected OPEN`,
      );
    }

    // 9. RTS eligibility check
    const attempts = (shipment as any)['deliveryAttempts'] as number;
    const maxAttempts = (shipment as any)['maxDeliveryAttempts'] as number;
    const isRefused = exceptionType === 'RECIPIENT_REFUSED';
    const isMaxAttempts = attempts >= maxAttempts;
    const isLost = exceptionType === 'LOST';

    if (!isRefused && !isMaxAttempts && !isLost) {
      throw new ConflictException(
        `RTS not eligible: exception type ${exceptionType} with ${attempts}/${maxAttempts} attempts`,
      );
    }

    // 10. LOST: ADMIN only
    if (isLost && !privileged) {
      throw new ForbiddenException('LOST exception RTS requires ADMIN authority');
    }

    // 11. Atomic transition: OPEN → RTS_PENDING
    const actorType = this.resolveActorType(caller);
    const now = new Date();

    await this.db.db.transaction(async (tx) => {
      // Re-verify order status inside transaction (BD-B4-007 / CR-04)
      const orderCheck = await tx.query.orders.findFirst({
        where: eq(orders.id, shipment.orderId),
        columns: { status: true },
      });
      if (
        !orderCheck ||
        ['CANCELLED', 'DELIVERED', 'COMPLETED', 'DISPUTED'].includes((orderCheck as any)['status'])
      ) {
        throw new ConflictException('Order status changed before RTS could be recorded');
      }

      // Optimistic lock: OPEN → RTS_PENDING
      const flipResult = await tx
        .update(shipments)
        .set({
          exceptionStatus: 'RTS_PENDING',
          updatedAt: now,
        })
        .where(and(eq(shipments.id, shipmentId), eq(shipments.exceptionStatus, 'OPEN')))
        .returning({ id: shipments.id });

      if (flipResult.length === 0) {
        throw new ConflictException(
          'Exception status already changed — concurrent RTS request rejected',
        );
      }

      // Shipment event
      await tx.insert(shipmentEvents).values({
        id: crypto.randomUUID(),
        shipmentId,
        eventType: 'RTS_REQUESTED',
        actorUserId: caller.sub,
        actorType,
        notes: notes || `RTS requested for ${exceptionType}`,
        metadata: { exceptionType, requestedBy: actorType },
      });

      // Outbox event
      await tx.insert(outboxEvents).values({
        id: crypto.randomUUID(),
        eventType: 'shipment.rts_requested',
        aggregateId: shipmentId,
        payload: { shipmentId, orderId: shipment.orderId, exceptionType, notes },
        metadata: { storeId: shipment.storeId },
        status: 'PENDING',
      });
    });

    return {
      shipmentId,
      exceptionStatus: 'RTS_PENDING',
      exceptionType,
      requestedBy: actorType,
      requestedAt: now.toISOString(),
      idempotent: false,
    };
  }

  /**
   * Approve RTS.
   * POST /v1/shipments/:id/rts/approve
   *
   * Transition: RTS_PENDING → RTS_IN_PROGRESS
   *
   * Authorization: ADMIN (any), MERCHANT (own store, non-LOST/DAMAGED).
   *
   * LOST special flow: ADMIN can request + approve atomically.
   */
  async approveRTS(shipmentId: string, caller: CallerContext) {
    // 1. Authorization
    const allowedRoles = [
      'MERCHANT_OWNER',
      'MERCHANT_STAFF',
      'MERCHANT_MANAGER',
      'ADMIN',
      'SUPER_ADMIN',
      'MODERATOR',
    ];
    const privileged = ['ADMIN', 'SUPER_ADMIN', 'MODERATOR'].includes(caller.role || '');
    if (!privileged && !allowedRoles.includes(caller.role || '')) {
      throw new ForbiddenException(`Role ${caller.role} cannot approve RTS`);
    }

    // 2. Load shipment
    const shipment = await this.db.db.query.shipments.findFirst({
      where: eq(shipments.id, shipmentId),
    });
    if (!shipment) throw new NotFoundException('Shipment not found');

    // 3. Tenant check
    await this.assertShipmentAccessibleForException(shipment, caller);

    const exceptionStatus = (shipment as any)['exceptionStatus'] as string | null;
    const exceptionType = (shipment as any)['exceptionType'] as string;

    // 4. Idempotency: already RTS_IN_PROGRESS → return existing
    if (exceptionStatus === 'RTS_IN_PROGRESS') {
      return {
        shipmentId,
        exceptionStatus: 'RTS_IN_PROGRESS',
        exceptionType,
        idempotent: true,
      };
    }

    // 5. Must be RTS_PENDING
    if (exceptionStatus !== 'RTS_PENDING') {
      throw new ConflictException(
        `Cannot approve RTS: exception status is ${exceptionStatus || 'none'}, expected RTS_PENDING`,
      );
    }

    // 6. LOST/DAMAGED: ADMIN only
    if (OrdersService.RTS_ADMIN_ONLY_EXCEPTION_TYPES.has(exceptionType) && !privileged) {
      throw new ForbiddenException(
        `${exceptionType} exception RTS approval requires ADMIN authority`,
      );
    }

    // 7. Atomic transition: RTS_PENDING → RTS_IN_PROGRESS
    const actorType = this.resolveActorType(caller);
    const now = new Date();

    await this.db.db.transaction(async (tx) => {
      const flipResult = await tx
        .update(shipments)
        .set({
          exceptionStatus: 'RTS_IN_PROGRESS',
          updatedAt: now,
        })
        .where(and(eq(shipments.id, shipmentId), eq(shipments.exceptionStatus, 'RTS_PENDING')))
        .returning({ id: shipments.id });

      if (flipResult.length === 0) {
        throw new ConflictException('RTS status already changed — concurrent approval rejected');
      }

      // Shipment event
      await tx.insert(shipmentEvents).values({
        id: crypto.randomUUID(),
        shipmentId,
        eventType: 'RTS_APPROVED',
        actorUserId: caller.sub,
        actorType,
        notes: `RTS approved for ${exceptionType}`,
        metadata: { exceptionType, approvedBy: actorType },
      });

      // Outbox event
      await tx.insert(outboxEvents).values({
        id: crypto.randomUUID(),
        eventType: 'shipment.rts_approved',
        aggregateId: shipmentId,
        payload: { shipmentId, orderId: shipment.orderId, exceptionType },
        metadata: { storeId: shipment.storeId },
        status: 'PENDING',
      });
    });

    return {
      shipmentId,
      exceptionStatus: 'RTS_IN_PROGRESS',
      exceptionType,
      approvedBy: actorType,
      approvedAt: now.toISOString(),
      idempotent: false,
    };
  }

  /**
   * Reject RTS.
   * POST /v1/shipments/:id/rts/reject
   *
   * Transition: RTS_PENDING → OPEN
   *
   * Authorization: MERCHANT (own store), ADMIN.
   * Notes are mandatory.
   * No outbox event for rejection.
   */
  async rejectRTS(shipmentId: string, notes: string, caller: CallerContext) {
    // 1. Authorization
    const allowedRoles = [
      'MERCHANT_OWNER',
      'MERCHANT_STAFF',
      'MERCHANT_MANAGER',
      'ADMIN',
      'SUPER_ADMIN',
      'MODERATOR',
    ];
    const privileged = ['ADMIN', 'SUPER_ADMIN', 'MODERATOR'].includes(caller.role || '');
    if (!privileged && !allowedRoles.includes(caller.role || '')) {
      throw new ForbiddenException(`Role ${caller.role} cannot reject RTS`);
    }

    // 2. Notes are mandatory
    if (!notes?.trim()) {
      throw new BadRequestException('Rejection notes are mandatory');
    }

    // 3. Load shipment
    const shipment = await this.db.db.query.shipments.findFirst({
      where: eq(shipments.id, shipmentId),
    });
    if (!shipment) throw new NotFoundException('Shipment not found');

    // 4. Tenant check
    await this.assertShipmentAccessibleForException(shipment, caller);

    const exceptionStatus = (shipment as any)['exceptionStatus'] as string | null;
    const exceptionType = (shipment as any)['exceptionType'] as string;

    // 5. Must be RTS_PENDING
    if (exceptionStatus !== 'RTS_PENDING') {
      throw new ConflictException(
        `Cannot reject RTS: exception status is ${exceptionStatus || 'none'}, expected RTS_PENDING`,
      );
    }

    // 6. Atomic transition: RTS_PENDING → OPEN
    const actorType = this.resolveActorType(caller);
    const now = new Date();

    await this.db.db.transaction(async (tx) => {
      const flipResult = await tx
        .update(shipments)
        .set({
          exceptionStatus: 'OPEN',
          updatedAt: now,
        })
        .where(and(eq(shipments.id, shipmentId), eq(shipments.exceptionStatus, 'RTS_PENDING')))
        .returning({ id: shipments.id });

      if (flipResult.length === 0) {
        throw new ConflictException('RTS status already changed — concurrent rejection rejected');
      }

      // Shipment event (no outbox event for rejection per spec)
      await tx.insert(shipmentEvents).values({
        id: crypto.randomUUID(),
        shipmentId,
        eventType: 'RTS_REJECTED',
        actorUserId: caller.sub,
        actorType,
        notes,
        metadata: { exceptionType, rejectedBy: actorType, reason: notes },
      });
    });

    return {
      shipmentId,
      exceptionStatus: 'OPEN',
      exceptionType,
      rejectedBy: actorType,
      rejectedAt: now.toISOString(),
    };
  }

  /**
   * Complete RTS (physical return confirmed).
   * POST /v1/shipments/:id/rts/complete
   *
   * Transition: RTS_IN_PROGRESS → RTS_COMPLETED
   *
   * Authorization: MERCHANT (own store), ADMIN.
   * NO inventory movement.
   *
   * Idempotency:
   *   Already RTS_COMPLETED → 200 (return existing)
   */
  async completeRTS(shipmentId: string, notes: string | undefined, caller: CallerContext) {
    // 1. Authorization
    const allowedRoles = [
      'MERCHANT_OWNER',
      'MERCHANT_STAFF',
      'MERCHANT_MANAGER',
      'ADMIN',
      'SUPER_ADMIN',
      'MODERATOR',
    ];
    const privileged = ['ADMIN', 'SUPER_ADMIN', 'MODERATOR'].includes(caller.role || '');
    if (!privileged && !allowedRoles.includes(caller.role || '')) {
      throw new ForbiddenException(`Role ${caller.role} cannot complete RTS`);
    }

    // 2. Load shipment
    const shipment = await this.db.db.query.shipments.findFirst({
      where: eq(shipments.id, shipmentId),
    });
    if (!shipment) throw new NotFoundException('Shipment not found');

    // 3. Tenant check
    await this.assertShipmentAccessibleForException(shipment, caller);

    const exceptionStatus = (shipment as any)['exceptionStatus'] as string | null;
    const exceptionType = (shipment as any)['exceptionType'] as string;

    // 4. Idempotency: already RTS_COMPLETED → return existing
    if (exceptionStatus === 'RTS_COMPLETED') {
      return {
        shipmentId,
        exceptionStatus: 'RTS_COMPLETED',
        exceptionType,
        idempotent: true,
      };
    }

    // 5. Must be RTS_IN_PROGRESS
    if (exceptionStatus !== 'RTS_IN_PROGRESS') {
      throw new ConflictException(
        `Cannot complete RTS: exception status is ${exceptionStatus || 'none'}, expected RTS_IN_PROGRESS`,
      );
    }

    // 6. Atomic transition: RTS_IN_PROGRESS → RTS_COMPLETED
    const actorType = this.resolveActorType(caller);
    const now = new Date();

    await this.db.db.transaction(async (tx) => {
      const flipResult = await tx
        .update(shipments)
        .set({
          exceptionStatus: 'RTS_COMPLETED',
          exceptionResolvedAt: now,
          updatedAt: now,
        })
        .where(and(eq(shipments.id, shipmentId), eq(shipments.exceptionStatus, 'RTS_IN_PROGRESS')))
        .returning({ id: shipments.id });

      if (flipResult.length === 0) {
        throw new ConflictException('RTS status already changed — concurrent completion rejected');
      }

      // Shipment event
      await tx.insert(shipmentEvents).values({
        id: crypto.randomUUID(),
        shipmentId,
        eventType: 'RTS_COMPLETED',
        actorUserId: caller.sub,
        actorType,
        notes: notes || 'Physical return confirmed',
        metadata: { exceptionType, completedBy: actorType },
      });

      // Outbox event
      await tx.insert(outboxEvents).values({
        id: crypto.randomUUID(),
        eventType: 'shipment.rts_completed',
        aggregateId: shipmentId,
        payload: { shipmentId, orderId: shipment.orderId, exceptionType, notes },
        metadata: { storeId: shipment.storeId },
        status: 'PENDING',
      });
    });

    return {
      shipmentId,
      exceptionStatus: 'RTS_COMPLETED',
      exceptionType,
      completedBy: actorType,
      completedAt: now.toISOString(),
      idempotent: false,
    };
  }

  /**
   * Admin LOST RTS direct flow.
   * Admin requests + immediately approves atomically.
   * Result: OPEN → RTS_PENDING → RTS_IN_PROGRESS in one TX.
   */
  async requestAndApproveLostRTS(
    shipmentId: string,
    investigationNotes: string,
    caller: CallerContext,
  ) {
    // 1. Must be ADMIN
    const privileged = ['ADMIN', 'SUPER_ADMIN', 'MODERATOR'].includes(caller.role || '');
    if (!privileged) {
      throw new ForbiddenException('LOST RTS direct flow requires ADMIN authority');
    }

    // 2. Investigation notes mandatory
    if (!investigationNotes?.trim()) {
      throw new BadRequestException('Investigation notes are mandatory for LOST RTS');
    }

    // 3. Load shipment
    const shipment = await this.db.db.query.shipments.findFirst({
      where: eq(shipments.id, shipmentId),
    });
    if (!shipment) throw new NotFoundException('Shipment not found');

    // 4. Tenant check
    await this.assertShipmentAccessibleForException(shipment, caller);

    // 5. Shipment must not be CANCELLED
    if ((shipment.status as string) === 'CANCELLED') {
      throw new ConflictException('Cannot request LOST RTS: shipment is CANCELLED');
    }

    // 6. Exception must be OPEN with LOST type
    const exceptionStatus = (shipment as any)['exceptionStatus'] as string | null;
    const exceptionType = (shipment as any)['exceptionType'] as string;

    if (exceptionType !== 'LOST') {
      throw new ConflictException(
        `LOST RTS direct flow requires LOST exception, got ${exceptionType}`,
      );
    }

    if (exceptionStatus !== 'OPEN') {
      throw new ConflictException(
        `Cannot request LOST RTS: exception status is ${exceptionStatus || 'none'}, expected OPEN`,
      );
    }

    // 7. Load order
    const order = await this.getOrder(shipment.orderId);
    const orderStatus = order['status'] as string;
    if (
      orderStatus === 'CANCELLED' ||
      ['DELIVERED', 'COMPLETED', 'DISPUTED'].includes(orderStatus)
    ) {
      throw new ConflictException(`Cannot request LOST RTS: order is ${orderStatus}`);
    }

    // 8. Atomic: OPEN → RTS_PENDING → RTS_IN_PROGRESS
    const actorType = this.resolveActorType(caller);
    const now = new Date();

    await this.db.db.transaction(async (tx) => {
      // Re-verify order inside TX
      const orderCheck = await tx.query.orders.findFirst({
        where: eq(orders.id, shipment.orderId),
        columns: { status: true },
      });
      if (
        !orderCheck ||
        ['CANCELLED', 'DELIVERED', 'COMPLETED', 'DISPUTED'].includes((orderCheck as any)['status'])
      ) {
        throw new ConflictException('Order status changed before LOST RTS could be recorded');
      }

      // OPEN → RTS_PENDING
      const pendingFlip = await tx
        .update(shipments)
        .set({ exceptionStatus: 'RTS_PENDING', updatedAt: now })
        .where(and(eq(shipments.id, shipmentId), eq(shipments.exceptionStatus, 'OPEN')))
        .returning({ id: shipments.id });

      if (pendingFlip.length === 0) {
        throw new ConflictException(
          'Exception status already changed — concurrent LOST RTS rejected',
        );
      }

      // RTS_PENDING → RTS_IN_PROGRESS
      const approvedFlip = await tx
        .update(shipments)
        .set({ exceptionStatus: 'RTS_IN_PROGRESS', updatedAt: now })
        .where(and(eq(shipments.id, shipmentId), eq(shipments.exceptionStatus, 'RTS_PENDING')))
        .returning({ id: shipments.id });

      if (approvedFlip.length === 0) {
        throw new ConflictException(
          'RTS status changed during LOST flow — concurrent operation rejected',
        );
      }

      // Shipment events: RTS_REQUESTED + RTS_APPROVED
      await tx.insert(shipmentEvents).values({
        id: crypto.randomUUID(),
        shipmentId,
        eventType: 'RTS_REQUESTED',
        actorUserId: caller.sub,
        actorType,
        notes: investigationNotes,
        metadata: { exceptionType: 'LOST', requestedBy: actorType, investigationNotes },
      });

      await tx.insert(shipmentEvents).values({
        id: crypto.randomUUID(),
        shipmentId,
        eventType: 'RTS_APPROVED',
        actorUserId: caller.sub,
        actorType,
        notes: `LOST RTS auto-approved by admin: ${investigationNotes}`,
        metadata: { exceptionType: 'LOST', approvedBy: actorType, autoApproved: true },
      });

      // Outbox events: shipment.rts_requested + shipment.rts_approved
      await tx.insert(outboxEvents).values({
        id: crypto.randomUUID(),
        eventType: 'shipment.rts_requested',
        aggregateId: shipmentId,
        payload: {
          shipmentId,
          orderId: shipment.orderId,
          exceptionType: 'LOST',
          investigationNotes,
        },
        metadata: { storeId: shipment.storeId },
        status: 'PENDING',
      });

      await tx.insert(outboxEvents).values({
        id: crypto.randomUUID(),
        eventType: 'shipment.rts_approved',
        aggregateId: shipmentId,
        payload: {
          shipmentId,
          orderId: shipment.orderId,
          exceptionType: 'LOST',
          autoApproved: true,
        },
        metadata: { storeId: shipment.storeId },
        status: 'PENDING',
      });
    });

    return {
      shipmentId,
      exceptionStatus: 'RTS_IN_PROGRESS',
      exceptionType: 'LOST',
      requestedBy: actorType,
      approvedBy: actorType,
      investigationNotes,
      requestedAt: now.toISOString(),
      approvedAt: now.toISOString(),
    };
  }

  /**
   * M7.3-C: authoritative return ledger view for one order.
   *
   * Derives, per (orderId, inventoryItemId), the reserved quantity (magnitude of
   * the original RESERVE movements) and the cumulative quantity already returned
   * by prior M7.3-C return RELEASE movements (identified by metadata.return).
   * The warehouse/origin is resolved from the RESERVE movement's inventory item,
   * never from shipments.storeId (BCF-005 / CI-04). Runs against the supplied
   * runner so the same computation is used for the pre-tx read model and inside
   * the write transaction.
   */
  private async buildReturnLedgerView(runner: any, orderId: string) {
    const items = await runner.query.orderItems.findMany({
      where: eq(orderItems.orderId, orderId),
    });
    const itemById = new Map<string, any>();
    for (const it of items) itemById.set(it['id'], it);

    const reserveRows = await runner
      .select({
        inventoryItemId: stockMovements.inventoryItemId,
        quantity: stockMovements.quantity,
      })
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.referenceType, 'ORDER'),
          eq(stockMovements.referenceId, orderId),
          eq(stockMovements.movementType, 'RESERVE'),
        ),
      );

    const refIds = [...new Set(reserveRows.map((r: any) => r.inventoryItemId))] as string[];
    const invRows = refIds.length
      ? await runner
          .select({
            id: inventoryItems.id,
            variantId: inventoryItems.variantId,
            warehouseId: inventoryItems.warehouseId,
          })
          .from(inventoryItems)
          .where(inArray(inventoryItems.id, refIds))
      : [];
    const invById = new Map<string, any>();
    for (const r of invRows) invById.set(r.id, r);

    // variant -> the inventory item this order reserved from (single origin per
    // line, since reserveStock breaks at the first in-stock warehouse).
    const invIdByVariant = new Map<string, string>();
    const reservedByInv = new Map<string, number>();
    for (const rr of reserveRows) {
      const inv = invById.get(rr.inventoryItemId);
      if (!inv) continue;
      if (!invIdByVariant.has(inv.variantId)) invIdByVariant.set(inv.variantId, inv.id);
      reservedByInv.set(
        rr.inventoryItemId,
        (reservedByInv.get(rr.inventoryItemId) ?? 0) + Math.abs(rr.quantity ?? 0),
      );
    }

    // Cumulative already-returned per inventory item: only M7.3-C return
    // RELEASE movements (metadata.return present), never cancellation RELEASEs.
    const returnRows = await runner
      .select({
        inventoryItemId: stockMovements.inventoryItemId,
        quantity: stockMovements.quantity,
      })
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.referenceType, 'ORDER'),
          eq(stockMovements.referenceId, orderId),
          eq(stockMovements.movementType, 'RELEASE'),
          sql`${stockMovements.metadata}->'return' is not null`,
        ),
      );
    const returnedByInv = new Map<string, number>();
    for (const rr of returnRows) {
      returnedByInv.set(
        rr.inventoryItemId,
        (returnedByInv.get(rr.inventoryItemId) ?? 0) + Math.abs(rr.quantity ?? 0),
      );
    }

    return { itemById, invById, invIdByVariant, reservedByInv, returnedByInv };
  }

  /**
   * M7.3-C: read model for the "Record Return" form (merchant/admin only).
   * GET /v1/shipments/:id/return-eligibility
   *
   * Returns per-line reserved/returned/remaining quantities and the
   * server-resolved warehouse/inventoryItemId (read-only, never client
   * editable). Guarded by fulfillment:shipments:return so buyers/drivers can
   * never reach it (internal origin data).
   */
  async getReturnEligibility(shipmentId: string, caller: CallerContext) {
    const allowedRoles = [
      'MERCHANT_OWNER',
      'MERCHANT_STAFF',
      'MERCHANT_MANAGER',
      'ADMIN',
      'SUPER_ADMIN',
      'MODERATOR',
    ];
    const privileged = ['ADMIN', 'SUPER_ADMIN', 'MODERATOR'].includes(caller.role || '');
    if (!privileged && !allowedRoles.includes(caller.role || '')) {
      throw new ForbiddenException(`Role ${caller.role} cannot view return eligibility`);
    }

    const shipment = await this.db.db.query.shipments.findFirst({
      where: eq(shipments.id, shipmentId),
    });
    if (!shipment) throw new NotFoundException('Shipment not found');
    await this.assertShipmentAccessibleForException(shipment, caller);

    const exceptionStatus = (shipment as any)['exceptionStatus'] as string | null;
    const exceptionType = (shipment as any)['exceptionType'] as string | null;
    const order = await this.db.db.query.orders.findFirst({
      where: eq(orders.id, shipment.orderId),
      columns: { id: true, status: true },
    });
    const orderStatus = order ? order['status'] : null;
    const eligible =
      exceptionStatus === 'RTS_COMPLETED' &&
      exceptionType !== 'LOST' &&
      orderStatus !== 'CANCELLED';

    const view = await this.buildReturnLedgerView(this.db.db, shipment.orderId);
    const lines: Array<Record<string, unknown>> = [];
    for (const [itemId, it] of view.itemById) {
      const invId = view.invIdByVariant.get(it['variantId']);
      if (!invId) continue; // line never reserved (no origin) — not returnable
      const inv = view.invById.get(invId);
      const reserved = view.reservedByInv.get(invId) ?? 0;
      const returned = view.returnedByInv.get(invId) ?? 0;
      lines.push({
        orderItemId: itemId,
        variantId: it['variantId'],
        sku: it['sku'],
        title: it['title'],
        orderedQuantity: it['quantity'],
        inventoryItemId: invId,
        warehouseId: inv ? inv.warehouseId : null,
        reservedQuantity: reserved,
        returnedQuantity: returned,
        remainingQuantity: Math.max(reserved - returned, 0),
      });
    }

    return {
      shipmentId,
      orderId: shipment.orderId,
      storeId: shipment.storeId,
      exceptionStatus,
      exceptionType,
      orderStatus,
      eligible,
      lines,
    };
  }

  /**
   * M7.3-C: record the physical RTS return (pre-SALE return-to-stock).
   * POST /v1/shipments/:id/return
   *
   * Locked semantics (see SCS-M7.3-C lock):
   *   GOOD         → RELEASE +k  (qty_reserved ↓, qty_on_hand unchanged)
   *   non-sellable → RELEASE +k  THEN  ADJUST -k (qty_on_hand ↓, write-off)
   *   LOST         → rejected before any movement (BCF-003)
   *
   * Uses RELEASE only — never RETURN/CANCEL (CI-01). Reuses settleStockForStatus
   * unchanged: the return RELEASE carries referenceType='ORDER' so a later
   * cancellation nets it out and releases only the remainder (CI-07/ACF-003).
   * Idempotent by operation fingerprint (CI-06); cumulative-capped per line from
   * the ledger under FOR UPDATE (CI-05); deterministic row-lock order (CI-11);
   * movement + shipment event + outbox atomic (CI-09).
   */
  async recordReturn(
    shipmentId: string,
    inputLines: Array<{ orderItemId: string; quantity: number; condition: string }>,
    caller: CallerContext,
  ) {
    // 1. Authorization (role gating, mirrors completeRTS; DRIVER/BUYER denied)
    const allowedRoles = [
      'MERCHANT_OWNER',
      'MERCHANT_STAFF',
      'MERCHANT_MANAGER',
      'ADMIN',
      'SUPER_ADMIN',
      'MODERATOR',
    ];
    const privileged = ['ADMIN', 'SUPER_ADMIN', 'MODERATOR'].includes(caller.role || '');
    if (!privileged && !allowedRoles.includes(caller.role || '')) {
      throw new ForbiddenException(`Role ${caller.role} cannot record returns`);
    }

    // 2. Validate request shape (locked condition vocabulary, quantity >= 1)
    if (!Array.isArray(inputLines) || inputLines.length === 0) {
      throw new BadRequestException('At least one return line is required');
    }
    const norm: Array<{ orderItemId: string; quantity: number; condition: string }> = [];
    for (const ln of inputLines) {
      const orderItemId = typeof ln?.orderItemId === 'string' ? ln.orderItemId : '';
      const condition = typeof ln?.condition === 'string' ? ln.condition : '';
      const quantity = ln?.quantity;
      if (!orderItemId)
        throw new BadRequestException('orderItemId is required for each return line');
      if (!Number.isInteger(quantity) || quantity < 1) {
        throw new BadRequestException('Return quantity must be an integer >= 1');
      }
      if (!OrdersService.RETURN_CONDITIONS.has(condition)) {
        throw new BadRequestException(`Invalid return condition '${condition}'`);
      }
      norm.push({ orderItemId, quantity, condition });
    }

    // 3. Load shipment + tenant check
    const shipment = await this.db.db.query.shipments.findFirst({
      where: eq(shipments.id, shipmentId),
    });
    if (!shipment) throw new NotFoundException('Shipment not found');
    await this.assertShipmentAccessibleForException(shipment, caller);

    // 4. Preconditions (§17 / BCF-003): LOST rejected first, then state, then order
    const exceptionStatus = (shipment as any)['exceptionStatus'] as string | null;
    const exceptionType = (shipment as any)['exceptionType'] as string | null;
    if (exceptionType === 'LOST') {
      throw new ConflictException(
        'Cannot restock a LOST shipment via /return — cancellation is the sole release authority',
      );
    }
    if (exceptionStatus !== 'RTS_COMPLETED') {
      throw new ConflictException(
        `Cannot record return: exception status is ${exceptionStatus || 'none'}, expected RTS_COMPLETED`,
      );
    }
    const order = await this.db.db.query.orders.findFirst({
      where: eq(orders.id, shipment.orderId),
      columns: { id: true, status: true },
    });
    if (!order) throw new NotFoundException('Order not found for shipment');
    if (order['status'] === 'CANCELLED') {
      throw new ConflictException('Cannot record return: order is CANCELLED');
    }

    const orderId = shipment.orderId;
    const storeId = shipment.storeId;
    const actorType = this.resolveActorType(caller);
    const fingerprint = this.computeReturnFingerprint(norm);

    return this.db.db.transaction(async (tx) => {
      // 3/6. Authoritative ledger view inside the transaction. This pre-lock read is
      // used only to resolve each requested line → origin inventoryItemId/warehouseId
      // (stable, derived from RESERVE movements). The VOLATILE cumulative cap is
      // re-evaluated from a FRESH post-lock view below (CI-05 concurrency refresh).
      let view = await this.buildReturnLedgerView(tx, orderId);

      // Resolve each requested line → origin inventoryItemId/warehouseId
      const resolved: Array<{
        orderItemId: string;
        inventoryItemId: string;
        warehouseId: string | null;
        quantity: number;
        condition: string;
        writtenOff: boolean;
      }> = [];
      const requestedByInv = new Map<string, number>();
      for (const ln of norm) {
        const it = view.itemById.get(ln.orderItemId);
        if (!it)
          throw new BadRequestException(
            `Order item ${ln.orderItemId} does not belong to this shipment`,
          );
        const invId = view.invIdByVariant.get(it['variantId']);
        if (!invId)
          throw new ConflictException(`No reservation found for order item ${ln.orderItemId}`);
        const inv = view.invById.get(invId);
        resolved.push({
          orderItemId: ln.orderItemId,
          inventoryItemId: invId,
          warehouseId: inv ? inv.warehouseId : null,
          quantity: ln.quantity,
          condition: ln.condition,
          writtenOff: OrdersService.RETURN_WRITEOFF_CONDITIONS.has(ln.condition),
        });
        requestedByInv.set(invId, (requestedByInv.get(invId) ?? 0) + ln.quantity);
      }

      // 5. Deterministic row locks (CI-11): SELECT ... FOR UPDATE ORDER BY id
      const lockedInvIds = [...requestedByInv.keys()].sort();
      for (const invId of lockedInvIds) {
        await tx
          .select({ id: inventoryItems.id })
          .from(inventoryItems)
          .where(eq(inventoryItems.id, invId))
          .for('update');
      }

      // CI-05 concurrency refresh: the inventory-row FOR UPDATE locks above are now
      // held. Under READ COMMITTED any prior concurrent return has already committed
      // by the time this tx acquires the lock, so re-reading the ledger here yields a
      // fresh snapshot that already includes those committed RELEASE movements. The
      // cumulative cap below MUST be validated against this post-lock view — reusing
      // the pre-lock snapshot lets parallel returns each observe returned=0 and
      // together release beyond the reserved quantity (the reproduced over-release).
      view = await this.buildReturnLedgerView(tx, orderId);

      // 10/§23. Idempotency replay AFTER locks (CI-06): identical fingerprint →
      //        return the original result, no new movement/event/outbox.
      const priorEvent = await tx
        .select({ id: shipmentEvents.id, metadata: shipmentEvents.metadata })
        .from(shipmentEvents)
        .where(
          and(
            eq(shipmentEvents.shipmentId, shipmentId),
            eq(shipmentEvents.eventType, 'RETURN_PROCESSED'),
            sql`${shipmentEvents.metadata}->'return'->>'fingerprint' = ${fingerprint}`,
          ),
        )
        .limit(1);
      if (priorEvent.length > 0) {
        const prior = priorEvent[0]!;
        const ret = (prior.metadata as any)?.['return'] ?? {};
        return {
          shipmentId,
          orderId,
          idempotent: true,
          linesReturned: ret['lines'] ?? [],
          returnEventId: prior.id,
        };
      }

      // 9. Cumulative cap (CI-05 / BCF-004): requested <= reserved − returned
      for (const [invId, req] of requestedByInv) {
        const reserved = view.reservedByInv.get(invId) ?? 0;
        const returned = view.returnedByInv.get(invId) ?? 0;
        const remaining = reserved - returned;
        if (req > remaining) {
          throw new ConflictException(
            `Over-return: requested ${req}, remaining returnable ${remaining} for inventory item ${invId}`,
          );
        }
      }

      const returnBlock = { shipmentId, fingerprint, actorType };
      const now = new Date();
      const performedBy = caller.sub ?? null;

      // 8a. RELEASE first (CI-01/CI-02): qty_reserved ↓, qty_on_hand unchanged
      for (const L of resolved) {
        await tx
          .update(inventoryItems)
          .set({
            qtyReserved: sql`GREATEST(${inventoryItems.qtyReserved} - ${L.quantity}, 0)`,
            updatedAt: now,
          })
          .where(eq(inventoryItems.id, L.inventoryItemId));

        await tx.insert(stockMovements).values({
          id: crypto.randomUUID(),
          inventoryItemId: L.inventoryItemId,
          movementType: 'RELEASE',
          quantity: L.quantity,
          referenceType: 'ORDER',
          referenceId: orderId,
          performedBy,
          reason: `Reservation released on RTS return (order ${orderId})`,
          metadata: {
            return: {
              ...returnBlock,
              orderItemId: L.orderItemId,
              inventoryItemId: L.inventoryItemId,
              warehouseId: L.warehouseId,
              quantity: L.quantity,
              condition: L.condition,
              writtenOff: L.writtenOff,
            },
          },
        });
      }

      // 8b. ADJUST-out for non-sellable AFTER all releases (CI-02): qty_on_hand ↓
      for (const L of resolved.filter((x) => x.writtenOff)) {
        await tx
          .update(inventoryItems)
          .set({
            qtyOnHand: sql`GREATEST(${inventoryItems.qtyOnHand} - ${L.quantity}, 0)`,
            updatedAt: now,
          })
          .where(eq(inventoryItems.id, L.inventoryItemId));

        await tx.insert(stockMovements).values({
          id: crypto.randomUUID(),
          inventoryItemId: L.inventoryItemId,
          movementType: 'ADJUST',
          quantity: -L.quantity,
          performedBy,
          reason: `Write-off of ${L.condition} returned unit(s) (order ${orderId})`,
          metadata: {
            return: {
              ...returnBlock,
              orderItemId: L.orderItemId,
              inventoryItemId: L.inventoryItemId,
              warehouseId: L.warehouseId,
              quantity: L.quantity,
              condition: L.condition,
              writtenOff: true,
            },
          },
        });
      }

      // 9. Shipment event + outbox, atomic with movements (ACF-001/CI-09)
      const linesReturned = resolved.map((L) => ({
        orderItemId: L.orderItemId,
        inventoryItemId: L.inventoryItemId,
        warehouseId: L.warehouseId,
        quantity: L.quantity,
        condition: L.condition,
        writtenOff: L.writtenOff,
      }));
      const totalUnits = linesReturned.reduce((a, l) => a + l.quantity, 0);
      const returnEventId = crypto.randomUUID();

      await tx.insert(shipmentEvents).values({
        id: returnEventId,
        shipmentId,
        eventType: 'RETURN_PROCESSED',
        actorUserId: caller.sub,
        actorType,
        notes: `Recorded return of ${totalUnits} unit(s)`,
        metadata: { return: { ...returnBlock, lines: linesReturned } },
      });

      await tx.insert(outboxEvents).values({
        id: crypto.randomUUID(),
        eventType: 'shipment.return_processed',
        aggregateId: shipmentId,
        payload: {
          shipmentId,
          orderId,
          storeId,
          lines: linesReturned.map((l) => ({
            orderItemId: l.orderItemId,
            quantity: l.quantity,
            condition: l.condition,
          })),
        },
        metadata: { storeId, fingerprint },
        status: 'PENDING',
      });

      return { shipmentId, orderId, idempotent: false, linesReturned, returnEventId };
    });
  }

  /**
   * M7.3-C: operation fingerprint for return idempotency, mirroring
   * computeCheckoutFingerprint. SHA-256 over the sorted request lines
   * `orderItemId:quantity:condition` (BCF-006).
   */
  private computeReturnFingerprint(
    lines: Array<{ orderItemId: string; quantity: number; condition: string }>,
  ): string {
    const sorted = [...lines].sort((a, b) => a.orderItemId.localeCompare(b.orderItemId));
    const payload = sorted.map((l) => `${l.orderItemId}:${l.quantity}:${l.condition}`).join(',');
    return createHash('sha256').update(payload).digest('hex').slice(0, 64);
  }

  /**
   * Verify the caller can access a shipment for exception operations.
   * Driver: must be assigned. Merchant: must match store org. Admin: bypass.
   */
  private async assertShipmentAccessibleForException(
    shipment: any,
    caller: CallerContext,
  ): Promise<void> {
    // Independent shipment order/store FKs do not prove the order belongs to
    // the same merchant. Validate lineage before driver or platform bypasses.
    const [store, order] = await Promise.all([
      this.db.db.query.stores.findFirst({
        where: eq(stores.id, shipment.storeId),
        columns: { orgId: true },
      }),
      this.db.db.query.orders.findFirst({
        where: eq(orders.id, shipment.orderId),
        columns: { storeId: true },
      }),
    ]);
    if (!store?.orgId || !order || order.storeId !== shipment.storeId) {
      throw new NotFoundException('Shipment not found');
    }

    const privileged = ['SUPER_ADMIN', 'ADMIN', 'MODERATOR'].includes(caller.role || '');
    if (privileged) return;

    // Driver check: must be assigned to this shipment
    if (caller.role === 'DRIVER') {
      if (shipment.assignedDriverId !== caller.sub) {
        throw new ForbiddenException('Driver is not assigned to this shipment');
      }
      return;
    }

    // Merchant check: store must belong to the caller's active org AND the
    // caller must still hold an active membership. A JWT activeOrg claim alone
    // is not proof of current membership (these service routes install an
    // explicit actor scope rather than relying on the HTTP interceptor).
    if (store.orgId !== caller.activeOrg) {
      throw new ForbiddenException('Shipment does not belong to your organization');
    }
    await assertActiveOrgMembership(this.db, caller, store.orgId);
  }

  /**
   * Get tracking information for a buyer's order.
   * Returns sub-order statuses with shipment events for multi-merchant tracking.
   */
  async getTracking(masterOrderId: string, buyerId: string) {
    const masterOrder = await this.db.db.query.masterOrders.findFirst({
      where: eq(masterOrders.id, masterOrderId),
    });
    if (!masterOrder) throw new NotFoundException('Master order not found');
    if (masterOrder['buyerId'] !== buyerId) {
      throw new BadRequestException("Cannot access tracking for another buyer's order");
    }

    const subOrders = await this.db.db.query.orders.findMany({
      where: eq(orders.masterOrderId, masterOrderId),
    });

    const result = [];
    for (const so of subOrders) {
      const shipment = await this.getShipmentByOrderId(so['id']);
      const events = shipment
        ? await this.db.db.query.shipmentEvents.findMany({
            where: eq(shipmentEvents.shipmentId, shipment['id']),
            orderBy: [shipmentEvents.sequence],
          })
        : [];

      result.push({
        orderId: so['id'],
        storeId: so['storeId'],
        status: so['status'],
        shipment: shipment
          ? {
              id: shipment['id'],
              status: shipment['status'],
              assignedDriverId: shipment['assignedDriverId'],
              assignedAt: shipment['assignedAt'],
              pickedUpAt: shipment['pickedUpAt'],
              outForDeliveryAt: shipment['outForDeliveryAt'],
              deliveredAt: shipment['deliveredAt'],
              // M7.3-B.6: surface the operational delivery-exception / RTS state so
              // the buyer sees accurate status. This is a buyer-safe projection only
              // (no internal admin fields such as carrier error detail).
              exceptionStatus: shipment['exceptionStatus'] ?? null,
              exceptionType: shipment['exceptionType'] ?? null,
            }
          : null,
        // M7.3-B.6: filter internal operational event types (RTS_*) from the
        // buyer tracking projection. The buyer already sees the overall RTS
        // state via exceptionStatus + buyerDeliveryNote().
        events: events
          .filter((e) => !OrdersService.BUYER_INTERNAL_EVENT_TYPES.has(e['eventType']))
          .map((e) => ({
            eventType: e['eventType'],
            actorType: e['actorType'],
            createdAt: e['createdAt'],
            notes: e['notes'],
          })),
      });
    }

    return {
      masterOrderId,
      masterStatus: masterOrder['status'],
      shipments: result,
    };
  }

  /**
   * Carrier-webhook projection: Orders owns the shipment predicate. Store IDs
   * must already be scoped to the authenticated credential's organization.
   * Limit two ensures Shipping can fail closed on ambiguous references.
   */
  async findShipmentsByCarrierReference(
    providerKey: string,
    externalDeliveryId: string,
    storeIds: string[],
  ): Promise<any[]> {
    if (storeIds.length === 0) return [];
    const rows = await this.db.db
      .select({ shipment: shipments })
      .from(shipments)
      .innerJoin(
        orders,
        and(eq(orders.id, shipments.orderId), eq(orders.storeId, shipments.storeId)),
      )
      .where(and(
        eq(shipments.carrierShipmentId, externalDeliveryId),
        eq(shipments.shippingProviderKey, providerKey),
        inArray(shipments.storeId, storeIds),
      ))
      .limit(2);
    return rows.map((row) => row.shipment);
  }

  /**
   * Get shipment by order ID.
   */
  async getShipmentByOrderId(orderId: string) {
    const order = await this.db.db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      columns: { storeId: true },
    });
    if (!order) return null;
    const shipment = await this.db.db.query.shipments.findFirst({
      where: eq(shipments.orderId, orderId),
    });
    if (!shipment) return null;
    if (shipment.storeId !== order.storeId) {
      throw new NotFoundException('Shipment not found for order');
    }
    return shipment;
  }

  /**
   * List shipments for a driver (assigned to them).
   * Exclude malformed shipment/order pairs before returning order-linked data.
   */
  async listDriverShipments(driverId: string, status?: string) {
    const conditions: any[] = [eq(shipments.assignedDriverId, driverId)];
    if (status) {
      conditions.push(eq(shipments.status, status));
    }
    const rows = await this.db.db
      .select({ shipment: shipments })
      .from(shipments)
      .innerJoin(
        orders,
        and(eq(orders.id, shipments.orderId), eq(orders.storeId, shipments.storeId)),
      )
      .where(and(...conditions))
      .orderBy(shipments.updatedAt);
    return rows.map((row) => row.shipment);
  }

  /**
   * Generic fulfillment transition for merchant actions (prepare, ready).
   * Uses optimistic locking to prevent concurrent transitions.
   */
  private async fulfillmentTransition(
    orderId: string,
    newStatus: string,
    userId: string,
    actorType: string,
    caller?: CallerContext,
  ) {
    const order = await this.getOrder(orderId);
    if (caller) {
      await assertOrderAccessible(this.db, caller, order);
      // M7.1: only merchant roles (or platform admins) may drive fulfillment transitions.
      const MERCHANT_ROLES = ['MERCHANT_OWNER', 'MERCHANT_STAFF', 'ADMIN', 'SUPER_ADMIN'];
      if (caller.role && !MERCHANT_ROLES.includes(caller.role)) {
        throw new ForbiddenException(
          `Role ${caller.role} cannot perform merchant fulfillment actions`,
        );
      }
    }
    this.assertTransition(order['status'], newStatus);

    const shipment = await this.getShipmentByOrderId(orderId);
    if (!shipment) throw new NotFoundException('Shipment not found for order');

    // Atomic optimistic lock on order status
    const flipResult = await this.db.db
      .update(orders)
      .set({ status: newStatus, updatedAt: new Date() })
      .where(and(eq(orders.id, orderId), eq(orders.status, order['status'])))
      .returning({ id: orders.id });

    if (flipResult.length === 0) {
      throw new ConflictException(
        `Order status already changed — concurrent ${newStatus} rejected`,
      );
    }

    // Update shipment status
    const shipmentUpdate: Record<string, unknown> = {
      status: newStatus,
      updatedAt: new Date(),
    };
    if (newStatus === 'PICKED_UP') shipmentUpdate['pickedUpAt'] = new Date();
    if (newStatus === 'OUT_FOR_DELIVERY') shipmentUpdate['outForDeliveryAt'] = new Date();
    if (newStatus === 'DELIVERED') shipmentUpdate['deliveredAt'] = new Date();
    if (newStatus === 'COMPLETED') shipmentUpdate['completedAt'] = new Date();

    await this.db.db.update(shipments).set(shipmentUpdate).where(eq(shipments.id, shipment['id']));

    // Shipment event
    await this.db.db.insert(shipmentEvents).values({
      id: crypto.randomUUID(),
      shipmentId: shipment['id'],
      eventType: newStatus,
      actorUserId: userId,
      actorType,
    });

    // Order status history
    await this.recordStatusChange(orderId, order['status'], newStatus, userId, actorType);

    // Outbox event
    const eventKey = `order.fulfillment.${newStatus.toLowerCase()}`;
    await this.outbox.publish(eventKey, orderId, {
      orderId,
      storeId: order['storeId'],
    });

    // Realtime
    this.realtime?.server?.to(`order:${orderId}`).emit('order:updated', {
      orderId,
      status: newStatus,
    });

    // M7.3-A: Recalculate master order status after fulfillment transition
    await this.recalculateMasterOrderStatus(order['masterOrderId'] as string);

    return this.getOrder(orderId);
  }

  /**
   * Driver-specific fulfillment transition.
   * Verifies the driver is assigned to this shipment.
   */
  private async driverFulfillmentTransition(
    orderId: string,
    newStatus: string,
    userId: string,
    caller?: CallerContext,
  ) {
    const order = await this.getOrder(orderId);
    if (caller) {
      await assertOrderAccessible(this.db, caller, order);
      // M7.1: only driver role (or platform admins) may perform driver actions.
      const DRIVER_ROLES = ['DRIVER', 'ADMIN', 'SUPER_ADMIN'];
      if (caller.role && !DRIVER_ROLES.includes(caller.role)) {
        throw new ForbiddenException(
          `Role ${caller.role} cannot perform driver fulfillment actions`,
        );
      }
    }
    this.assertTransition(order['status'], newStatus);

    const shipment = await this.getShipmentByOrderId(orderId);
    if (!shipment) throw new NotFoundException('Shipment not found for order');

    // Verify driver is assigned to this shipment
    await this.assertDriverOwnership(shipment, userId);

    // Atomic optimistic lock
    const flipResult = await this.db.db
      .update(orders)
      .set({ status: newStatus, updatedAt: new Date() })
      .where(and(eq(orders.id, orderId), eq(orders.status, order['status'])))
      .returning({ id: orders.id });

    if (flipResult.length === 0) {
      throw new ConflictException(
        `Order status already changed — concurrent ${newStatus} rejected`,
      );
    }

    // Update shipment
    const shipmentUpdate: Record<string, unknown> = {
      status: newStatus,
      updatedAt: new Date(),
    };
    if (newStatus === 'PICKED_UP') shipmentUpdate['pickedUpAt'] = new Date();
    if (newStatus === 'OUT_FOR_DELIVERY') shipmentUpdate['outForDeliveryAt'] = new Date();
    if (newStatus === 'DELIVERED') shipmentUpdate['deliveredAt'] = new Date();

    await this.db.db.update(shipments).set(shipmentUpdate).where(eq(shipments.id, shipment['id']));

    // Shipment event
    await this.db.db.insert(shipmentEvents).values({
      id: crypto.randomUUID(),
      shipmentId: shipment['id'],
      eventType: newStatus,
      actorUserId: userId,
      actorType: 'DRIVER',
    });

    // Order status history
    await this.recordStatusChange(orderId, order['status'], newStatus, userId, 'DRIVER');

    // Outbox
    const eventKey = `order.fulfillment.${newStatus.toLowerCase()}`;
    await this.outbox.publish(eventKey, orderId, {
      orderId,
      storeId: order['storeId'],
    });

    // Realtime
    this.realtime?.server?.to(`order:${orderId}`).emit('order:updated', {
      orderId,
      status: newStatus,
    });

    // M7.3-A: Recalculate master order status after driver fulfillment transition
    await this.recalculateMasterOrderStatus(order['masterOrderId'] as string);

    return this.getOrder(orderId);
  }

  /**
   * Verify the driver is assigned to this shipment.
   */
  private async assertDriverOwnership(shipment: Record<string, unknown>, userId: string) {
    if (shipment['assignedDriverId'] !== userId) {
      throw new BadRequestException('Driver is not assigned to this shipment');
    }
  }

  // ── Stock Reservation ───────────────────────────────────────

  /**
   * Reserve stock for ALL order items inside a SINGLE DB transaction with
   * SELECT ... FOR UPDATE so concurrent accept calls are serialised.
   *
   * TRANSACTION FOUNDATION: All items are reserved atomically — if any item
   * cannot be fully reserved, the entire reservation rolls back. This prevents
   * partial reservations where item A succeeds but item B fails, leaving
   * orphan stock reservations.
   */
  private async reserveStock(orderId: string, storeId: string, outerTx?: any) {
    const runner = outerTx || this.db.db;
    const items = await runner.query.orderItems.findMany({
      where: eq(orderItems.orderId, orderId),
    });

    const storeWarehouses = await runner
      .select()
      .from(warehouses)
      .where(eq(warehouses.storeId, storeId));

    if (storeWarehouses.length === 0) return;

    // TRANSACTION FOUNDATION: Single transaction wraps ALL item reservations.
    // If any item fails, all roll back — no partial reservations.
    // When outerTx is provided, reuse it; otherwise create a new transaction.
    const run = async (tx: any) => {
      for (const item of items) {
        let reserved = false;

        for (const wh of storeWarehouses) {
          // Lock the inventory row upfront with SELECT ... FOR UPDATE
          const locked = await tx
            .select({
              id: inventoryItems.id,
              qtyOnHand: inventoryItems.qtyOnHand,
              qtyReserved: inventoryItems.qtyReserved,
            })
            .from(inventoryItems)
            .where(
              and(
                eq(inventoryItems.variantId, item['variantId']),
                eq(inventoryItems.warehouseId, wh['id']),
              ),
            )
            .for('update')
            .then((rows: any[]) => rows[0]);

          if (!locked) continue;

          const available = locked.qtyOnHand - locked.qtyReserved;
          const qtyToReserve = Math.min(item['quantity'], available);

          if (qtyToReserve > 0) {
            await tx
              .update(inventoryItems)
              .set({
                qtyReserved: sql`${inventoryItems.qtyReserved} + ${qtyToReserve}`,
                updatedAt: new Date(),
              })
              .where(eq(inventoryItems.id, locked.id));

            await tx.insert(stockMovements).values({
              id: crypto.randomUUID(),
              inventoryItemId: locked.id,
              movementType: 'RESERVE',
              quantity: -qtyToReserve,
              referenceType: 'ORDER',
              referenceId: orderId,
              reason: `Stock reserved for order ${orderId}`,
            });

            reserved = true;
            break; // Only reserve from first warehouse with stock
          }
        }

        // If we couldn't reserve this item at all, that's acceptable — the
        // merchant can partially fulfill. But the transaction stays atomic:
        // either all reservations commit or none do.
      }
    };

    if (outerTx) {
      await run(outerTx);
    } else {
      await this.db.db.transaction(run);
    }
  }

  /**
   * A4-4: keep the inventory ledger in step with the order FSM.
   *
   * `reserveStock` takes stock aside when a merchant accepts an order; nothing
   * used to undo it, so a cancelled order reserved stock forever and a delivered
   * order never left on-hand quantities. The source of truth here is the ledger
   * itself (RESERVE rows tagged with this order), because checkout reserves only
   * what was actually available, which can be less than the ordered quantity.
   *
   * Movement semantics per infra/drizzle/migrations/0005_inventory.sql:
   * RESERVE/RELEASE move qty_reserved, SALE moves qty_on_hand, and `quantity`
   * is signed "positive = in, negative = out".
   *
   * Called BEFORE the status write, so a failure leaves the order in its
   * previous status and the caller can retry, rather than an order that moved on
   * with its stock unaccounted for.
   */
  // M7.3-B.1 (F-02): Accept an optional transaction client so inventory
  // settlement runs inside the caller's transaction. When txClient is provided,
  // all queries and mutations use it directly — no nested transactions.
  // When called without txClient (from rejectOrder, deliverOrder), it falls
  // back to the previous per-item transactional behavior.
  private async settleStockForStatus(
    orderId: string,
    toStatus: string,
    performedBy?: string,
    txClient?: any,
  ) {
    const releasesStock = toStatus === 'CANCELLED' || toStatus === 'REJECTED';
    const consumesStock = toStatus === 'DELIVERED';
    if (!releasesStock && !consumesStock) return;

    const db = txClient || this.db.db;

    const movements = await db.query.stockMovements.findMany({
      where: and(
        eq(stockMovements.referenceType, 'ORDER'),
        eq(stockMovements.referenceId, orderId),
      ),
    });
    if (movements.length === 0) return;

    // Net what is still outstanding per inventory item. Subtracting the settled
    // types makes a replayed transition a no-op instead of a double release, and
    // Math.abs normalises rows written under the older unsigned convention.
    const outstanding = new Map<string, number>();
    for (const movement of movements) {
      const itemId = movement['inventoryItemId'];
      if (!itemId) continue;
      const quantity = Math.abs(movement['quantity'] ?? 0);
      const type = movement['movementType'];
      let delta = 0;
      if (type === 'RESERVE') delta = quantity;
      else if (type === 'RELEASE' || type === 'SALE') delta = -quantity;
      if (delta === 0) continue;
      outstanding.set(itemId, (outstanding.get(itemId) ?? 0) + delta);
    }

    if (txClient) {
      // F-02 fix: When inside a caller's transaction, do all inventory work
      // in that same transaction — no nested transactions. The SELECT FOR UPDATE
      // locks still serialize concurrent settlements on the same inventory rows.
      for (const [itemId, quantity] of outstanding) {
        if (quantity <= 0) continue;

        await txClient
          .select()
          .from(inventoryItems)
          .where(eq(inventoryItems.id, itemId))
          .for('update');

        if (releasesStock) {
          await txClient
            .update(inventoryItems)
            .set({
              qtyReserved: sql`GREATEST(${inventoryItems.qtyReserved} - ${quantity}, 0)`,
              updatedAt: new Date(),
            })
            .where(eq(inventoryItems.id, itemId));
        } else {
          await txClient
            .update(inventoryItems)
            .set({
              qtyOnHand: sql`GREATEST(${inventoryItems.qtyOnHand} - ${quantity}, 0)`,
              qtyReserved: sql`GREATEST(${inventoryItems.qtyReserved} - ${quantity}, 0)`,
              updatedAt: new Date(),
            })
            .where(eq(inventoryItems.id, itemId));
        }

        await txClient.insert(stockMovements).values({
          id: crypto.randomUUID(),
          inventoryItemId: itemId,
          movementType: releasesStock ? 'RELEASE' : 'SALE',
          quantity: releasesStock ? quantity : -quantity,
          referenceType: 'ORDER',
          referenceId: orderId,
          performedBy: performedBy || null,
          reason: releasesStock
            ? `Reservation released for ${toStatus.toLowerCase()} order ${orderId}`
            : `Stock deducted on delivery of order ${orderId}`,
        });
      }
    } else {
      // Legacy path: no tx client — each item gets its own transaction.
      // Used by rejectOrder() and deliverOrder() which have their own patterns.
      for (const [itemId, quantity] of outstanding) {
        if (quantity <= 0) continue;

        await this.db.db.transaction(async (tx) => {
          await tx.select().from(inventoryItems).where(eq(inventoryItems.id, itemId)).for('update');

          if (releasesStock) {
            await tx
              .update(inventoryItems)
              .set({
                qtyReserved: sql`GREATEST(${inventoryItems.qtyReserved} - ${quantity}, 0)`,
                updatedAt: new Date(),
              })
              .where(eq(inventoryItems.id, itemId));
          } else {
            await tx
              .update(inventoryItems)
              .set({
                qtyOnHand: sql`GREATEST(${inventoryItems.qtyOnHand} - ${quantity}, 0)`,
                qtyReserved: sql`GREATEST(${inventoryItems.qtyReserved} - ${quantity}, 0)`,
                updatedAt: new Date(),
              })
              .where(eq(inventoryItems.id, itemId));
          }

          await tx.insert(stockMovements).values({
            id: crypto.randomUUID(),
            inventoryItemId: itemId,
            movementType: releasesStock ? 'RELEASE' : 'SALE',
            quantity: releasesStock ? quantity : -quantity,
            referenceType: 'ORDER',
            referenceId: orderId,
            performedBy: performedBy || null,
            reason: releasesStock
              ? `Reservation released for ${toStatus.toLowerCase()} order ${orderId}`
              : `Stock deducted on delivery of order ${orderId}`,
          });
        });
      }
    }
  }

  // ── Idempotency Fingerprint ──────────────────────────────────

  /**
   * PHASE 1.1 + M7.2.2: Compute a server-side fingerprint of the logical
   * checkout request.
   *
   * The fingerprint represents the "logical checkout intent" — what the buyer
   * is actually purchasing. It is computed from authoritative server-side data
   * (cart items, per-store shipping selections, delivery address) and never
   * trusts client-supplied prices, totals, or hashes.
   *
   * M7.2.2: Per-store selections are normalised by storeId (sorted) so that
   * equivalent selections in different array order produce the same fingerprint.
   *
   * Used to detect idempotency key reuse with a different logical operation:
   *   - Same key + same fingerprint → return existing order (idempotent)
   *   - Same key + different fingerprint → 409 Conflict
   */
  private computeCheckoutFingerprint(
    items: Array<{ productId: string; variantId: string | null; quantity: number; offerId: string | null }>,
    deliveryAddress: Record<string, unknown>,
    selectionsByStore: Map<string, { fulfillmentMethod: string; shippingMethodId?: string }>,
  ): string {
    const sorted = [...items].sort((a, b) => {
      const aKey = `${a.productId}|${a.variantId || ''}|${a.offerId || ''}`;
      const bKey = `${b.productId}|${b.variantId || ''}|${b.offerId || ''}`;
      return aKey.localeCompare(bKey);
    });
    const lines = sorted.map((i) => `${i.productId}:${i.variantId || ''}:${i.quantity}:${i.offerId || ''}`).join(',');
    const addr = JSON.stringify(deliveryAddress, Object.keys(deliveryAddress).sort());

    // M7.2.2: deterministic per-store shipping segment (sorted by storeId)
    const shippingSegment = [...selectionsByStore.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([storeId, sel]) => `${storeId}:${sel.fulfillmentMethod}:${sel.shippingMethodId || ''}`)
      .join(';');

    return createHash('sha256')
      .update(`${lines}|${shippingSegment}|${addr}`)
      .digest('hex')
      .slice(0, 64);
  }

  // ── Helpers ──────────────────────────────────────────────────

  private async recordStatusChange(
    orderId: string,
    fromStatus: string | null,
    toStatus: string,
    changedBy: string | null,
    actorType: string,
    reason?: string,
  ) {
    await this.db.db.insert(orderStatusHistory).values({
      id: crypto.randomUUID(),
      orderId,
      fromStatus,
      toStatus,
      changedBy: changedBy || null,
      actorType,
      reason: reason || null,
    });
  }

  // FSM transition matrix — canonical 16 statuses per Implementation Plan §5
  private static readonly TRANSITIONS: Record<string, string[]> = {
    DRAFT: ['SUBMITTED'],
    SUBMITTED: ['PENDING_CONFIRMATION', 'PAYMENT_PENDING'], // checkout payment gate
    PENDING_CONFIRMATION: [
      'ACCEPTED',
      'PARTIALLY_ACCEPTED',
      'REJECTED',
      'CANCELLED',
      'PAYMENT_PENDING',
    ], // merchant + P12 payment gate
    ACCEPTED: ['PREPARING', 'CANCELLED'],
    PARTIALLY_ACCEPTED: ['PREPARING', 'CANCELLED'],
    PREPARING: ['READY', 'CANCELLED'],
    READY: ['OUT_FOR_DELIVERY', 'ASSIGNED', 'DELIVERED', 'CANCELLED'], // ASSIGNED for P2
    ASSIGNED: ['PICKED_UP'], // P2 driver
    PICKED_UP: ['OUT_FOR_DELIVERY'], // P2 driver
    OUT_FOR_DELIVERY: ['DELIVERED'],
    DELIVERED: ['COMPLETED', 'DISPUTED'], // disputes ≤72h
    COMPLETED: ['DISPUTED'], // disputes ≤72h
    PAYMENT_PENDING: ['PAYMENT_CONFIRMED', 'CANCELLED'], // P12 payment gate
    PAYMENT_CONFIRMED: ['ACCEPTED', 'PARTIALLY_ACCEPTED', 'REJECTED', 'CANCELLED'], // P12 post-payment merchant decision
    CANCELLED: [],
    REJECTED: [],
    DISPUTED: [],
  };

  // Backward-compatible alias: CONFIRMED → PENDING_CONFIRMATION
  static resolveStatusAlias(status: string): string {
    return status === 'CONFIRMED' ? 'PENDING_CONFIRMATION' : status;
  }

  private assertTransition(currentStatus: string, newStatus: string) {
    const allowed = OrdersService.TRANSITIONS[currentStatus] || [];
    if (!allowed.includes(newStatus)) {
      throw new ConflictException(
        `Invalid transition: ${currentStatus} → ${newStatus}. Allowed: ${allowed.join(', ') || 'none'}`,
      );
    }
  }

  // ── M7.3-A: Master Order Status Aggregation ─────────────────

  /**
   * Deterministic master-order status aggregation.
   *
   * Given the current statuses of all sub-orders, computes what the master
   * order's aggregated status should be. This is a pure function with no
   * side effects — safe to call repeatedly.
   *
   * Policy (evaluated top-to-bottom, first match wins):
   *   ALL COMPLETED                                → COMPLETED
   *   ALL CANCELLED/REJECTED                       → CANCELLED
   *   ALL DELIVERED or COMPLETED                   → DELIVERED
   *   ANY DISPUTED                                 → DISPUTED
   *   ANY OUT_FOR_DELIVERY/ASSIGNED/PICKED_UP      → OUT_FOR_DELIVERY
   *   ANY PREPARING/READY                          → PREPARING
   *   ANY ACCEPTED/PARTIALLY_ACCEPTED              → ACCEPTED
   *   ANY SUBMITTED/PENDING_CONFIRMATION           → SUBMITTED
   */
  static computeMasterStatus(subOrderStatuses: string[]): string {
    if (subOrderStatuses.length === 0) return 'SUBMITTED';

    const all = (pred: (s: string) => boolean) => subOrderStatuses.every(pred);
    const any = (pred: (s: string) => boolean) => subOrderStatuses.some(pred);

    if (all((s) => s === 'COMPLETED')) return 'COMPLETED';
    if (all((s) => s === 'CANCELLED' || s === 'REJECTED')) return 'CANCELLED';
    if (all((s) => s === 'DELIVERED' || s === 'COMPLETED')) return 'DELIVERED';
    if (any((s) => s === 'DISPUTED')) return 'DISPUTED';
    if (any((s) => ['OUT_FOR_DELIVERY', 'ASSIGNED', 'PICKED_UP'].includes(s)))
      return 'OUT_FOR_DELIVERY';
    if (any((s) => ['PREPARING', 'READY'].includes(s))) return 'PREPARING';
    if (any((s) => ['ACCEPTED', 'PARTIALLY_ACCEPTED'].includes(s))) return 'ACCEPTED';
    if (any((s) => ['SUBMITTED', 'PENDING_CONFIRMATION'].includes(s))) return 'SUBMITTED';

    return 'SUBMITTED';
  }

  /**
   * Authoritative master-order status recalculation.
   *
   * Idempotent: repeated calls with no sub-order change are a no-op.
   * Concurrency-safe: SELECT ... FOR UPDATE on the master row prevents
   * lost updates when multiple sub-orders transition concurrently.
   */
  async recalculateMasterOrderStatus(masterOrderId: string, txClient?: any): Promise<string> {
    const recalculate = async (tx: any): Promise<string> => {
      // Lock before reading the current status. Reading first can leave a stale
      // status snapshot when concurrent sub-order completions serialize here,
      // causing duplicate or out-of-order master transition events.
      await tx.execute(
        sql`SELECT id FROM master_orders WHERE id = ${masterOrderId} FOR UPDATE`,
      );

      const master = await tx.query.masterOrders.findFirst({
        where: eq(masterOrders.id, masterOrderId),
      });
      if (!master) return 'SUBMITTED';

      // Load sub-orders after acquiring the master lock.
      const subOrders = await tx.query.orders.findMany({
        where: eq(orders.masterOrderId, masterOrderId),
      });

      const newStatus = OrdersService.computeMasterStatus(
        subOrders.map((so: { status: string }) => so.status),
      );

      if (newStatus !== master['status']) {
        await tx
          .update(masterOrders)
          .set({ status: newStatus, updatedAt: new Date() })
          .where(eq(masterOrders.id, masterOrderId));

        // Keep the derived master transition in the caller's transaction when
        // supplied, so the master state and its outbox record commit together.
        await this.outbox.publish(
          'order.master.status_changed',
          masterOrderId,
          {
            masterOrderId,
            previousStatus: master['status'],
            newStatus,
            buyerId: master['buyerId'],
          },
          {},
          null,
          tx,
        );
      }

      return newStatus;
    };

    return txClient ? recalculate(txClient) : this.db.db.transaction(recalculate);
  }

  // ── M7.3-A: Delivery Completion ──────────────────────────────

  /**
   * Buyer confirms delivery received.
   * POST /orders/:id/confirm-delivery
   *
   * Idempotent: if already confirmed, returns success without side effects.
   * Only the order's buyer (or platform admin) may confirm.
   */
  async confirmDelivery(orderId: string, userId: string, caller?: CallerContext) {
    const order = await this.getOrder(orderId);
    if (caller) {
      await assertOrderAccessible(this.db, caller, order);
      // Only the buyer can confirm delivery (not merchant, not driver)
      if (order['buyerId'] !== caller.sub && !isTenantPrivileged(caller)) {
        throw new ForbiddenException('Only the buyer can confirm delivery');
      }
    }

    if (order['status'] === 'COMPLETED') {
      // Already completed — idempotent return
      return this.getOrderWithItems(orderId, caller);
    }

    if (order['status'] !== 'DELIVERED') {
      throw new ConflictException(
        `Order is ${order['status']}, not DELIVERED — cannot confirm delivery`,
      );
    }

    // The buyer-confirmation timestamp and DELIVERED → COMPLETED transition
    // must commit together. completeOrder applies both in one transaction and
    // fences concurrent confirmations with buyerConfirmedAt IS NULL.
    try {
      return await this.completeOrder(orderId, userId, 'BUYER', 'BUYER_CONFIRMATION');
    } catch (error) {
      // Preserve idempotent confirmation semantics when another request wins
      // the transactional compare-and-set first.
      if (error instanceof ConflictException) {
        const current = await this.getOrder(orderId);
        if (current['status'] === 'COMPLETED') {
          return this.getOrderWithItems(orderId, caller);
        }
      }
      throw error;
    }
  }

  /**
   * Canonical DELIVERED → COMPLETED transition.
   *
   * Shared by buyer confirmation, auto-completion worker, and any future
   * completion trigger. No inventory movement (stock was already consumed
   * at DELIVERED). Updates shipment completedAt, records history, publishes
   * outbox event, and recalculates master order.
   */
  async completeOrder(
    orderId: string,
    userId: string,
    actorType: string,
    source: string,
    autoCompleteClaimOwner?: string,
  ) {
    if (source === 'AUTO_COMPLETION' && !autoCompleteClaimOwner) {
      throw new ConflictException('Auto-completion requires an active worker claim');
    }
    const order = await this.getOrder(orderId);
    this.assertTransition(order['status'], 'COMPLETED');

    // Normalize actor userId — system-level callers (e.g. auto-complete worker)
    // pass 'system' which is not a valid UUID; store null instead.
    const actorUserId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)
      ? userId : null;

    // The order flip, shipment/history records, outbox events and master-order
    // aggregation form one state transition. If any write fails, the entire
    // completion rolls back and the order remains DELIVERED for a safe retry.
    await this.db.db.transaction(async (tx) => {
      const flipResult = await tx
        .update(orders)
        .set({
          status: 'COMPLETED',
          updatedAt: new Date(),
          ...(source === 'BUYER_CONFIRMATION' ? { buyerConfirmedAt: new Date() } : {}),
          autoCompleteClaimedAt: null,
          autoCompleteClaimedBy: null,
        })
        .where(and(
          eq(orders.id, orderId),
          eq(orders.status, order['status']),
          ...(source === 'BUYER_CONFIRMATION' ? [sql`${orders.buyerConfirmedAt} IS NULL`] : []),
          ...(autoCompleteClaimOwner
            ? [
                eq(orders.autoCompleteClaimedBy, autoCompleteClaimOwner),
                sql`${orders.autoCompleteClaimedAt} > NOW() - INTERVAL '5 minutes'`,
              ]
            : []),
        ))
        .returning({ id: orders.id });

      if (flipResult.length === 0) {
        throw new ConflictException('Order status already changed — concurrent completion rejected');
      }

      // NO inventory movement — stock was consumed at DELIVERED.

      const shipment = await tx.query.shipments.findFirst({
        where: eq(shipments.orderId, orderId),
      });
      if (shipment) {
        await tx
          .update(shipments)
          .set({ completedAt: new Date(), updatedAt: new Date() })
          .where(eq(shipments.id, shipment['id']));

        if (shipment['status'] !== 'COMPLETED') {
          await tx.insert(shipmentEvents).values({
            id: crypto.randomUUID(),
            shipmentId: shipment['id'],
            eventType: 'COMPLETED',
            actorUserId,
            actorType,
            notes: `Order completed via ${source}`,
          });
        }
      }

      await tx.insert(orderStatusHistory).values({
        id: crypto.randomUUID(),
        orderId,
        fromStatus: order['status'],
        toStatus: 'COMPLETED',
        changedBy: actorUserId,
        actorType,
        reason: null,
      });

      await this.outbox.publish(
        'order.completed',
        orderId,
        { orderId, storeId: order['storeId'], source },
        {},
        null,
        tx,
      );

      // Recalculate the master order in the same transaction; its outbox
      // transition is committed or rolled back with this completion.
      await this.recalculateMasterOrderStatus(order['masterOrderId'] as string, tx);
    });

    // Realtime is deliberately post-commit: clients must never observe a
    // completion that later rolls back.
    this.realtime?.server?.to(`order:${orderId}`).emit('order:updated', {
      orderId,
      status: 'COMPLETED',
    });

    return this.getOrder(orderId);
  }

  /**
   * Carrier → Order delivery bridge.
   *
   * Called by the carrier tracking poller or webhook handler when a carrier
   * reports DELIVERED. Reuses the same delivery logic as the driver API
   * (inventory SALE, shipment update, order transition, master recalc).
   *
   * Idempotent: if the order is already DELIVERED or beyond, this is a no-op.
   * Concurrency-safe: the internal deliverOrder call uses optimistic locking.
   */
  async processCarrierDelivery(
    orderId: string,
    carrierShipmentId: string | null,
    source: string,
  ): Promise<boolean> {
    const order = await this.getOrder(orderId);

    // Already delivered or beyond — idempotent no-op
    if (['DELIVERED', 'COMPLETED', 'DISPUTED'].includes(order['status'] as string)) {
      return false;
    }

    // Verify the order can transition to DELIVERED from current state
    const allowed = OrdersService.TRANSITIONS[order['status'] as string] || [];
    if (!allowed.includes('DELIVERED')) {
      return false;
    }

    // Find the shipment for this order
    const shipment = await this.getShipmentByOrderId(orderId);
    if (!shipment) return false;

    // M7.3-B.4: Atomic carrier delivery transaction — order flip, exception
    // resolution, stock settlement, shipment update, events, outbox.
    const shipmentId = shipment['id'] as string;

    // M7.3-B.5: Block carrier delivery when RTS is active.
    const carrierExcStatus = (shipment as any)['exceptionStatus'] as string | null;
    if (carrierExcStatus && carrierExcStatus !== 'OPEN' && carrierExcStatus !== 'RESOLVED') {
      return false; // Carrier delivery blocked by RTS — idempotent no-op
    }

    const hasOpenException = carrierExcStatus === 'OPEN';

    await this.db.db.transaction(async (tx) => {
      // 1. Atomic optimistic lock on order status
      const flipResult = await tx
        .update(orders)
        .set({ status: 'DELIVERED', updatedAt: new Date() })
        .where(and(eq(orders.id, orderId), eq(orders.status, order['status'])))
        .returning({ id: orders.id });

      if (flipResult.length === 0) return; // Lost the race — idempotent no-op

      // 2. Settle stock (SALE movement) inside the same transaction
      await this.settleStockForStatus(orderId, 'DELIVERED', undefined, tx);

      // 3. Update shipment: DELIVERED + resolve open exception if present
      const shipmentUpdate: Record<string, any> = {
        status: 'DELIVERED',
        deliveredAt: new Date(),
        updatedAt: new Date(),
      };

      // M7.3-B.4 BD-B4-007: Carrier delivery wins when order is non-terminal.
      // Auto-resolve the open exception.
      if (hasOpenException) {
        shipmentUpdate['exceptionStatus'] = 'RESOLVED';
        shipmentUpdate['exceptionResolvedAt'] = new Date();
      }

      await tx.update(shipments).set(shipmentUpdate).where(eq(shipments.id, shipmentId));

      // 4. Shipment event: DELIVERED
      await tx.insert(shipmentEvents).values({
        id: crypto.randomUUID(),
        shipmentId,
        eventType: 'DELIVERED',
        actorType: 'CARRIER',
        notes: `Carrier delivery via ${source}`,
      });

      // 5. M7.3-B.4: Exception resolution event (if applicable)
      if (hasOpenException) {
        await tx.insert(shipmentEvents).values({
          id: crypto.randomUUID(),
          shipmentId,
          eventType: 'DELIVERY_EXCEPTION_RESOLVED',
          actorType: 'CARRIER',
          notes: 'Auto-resolved: carrier delivery confirmed',
          metadata: {
            resolvedBy: 'carrier',
            exceptionType: (shipment as any)['exceptionType'],
            source,
          },
        });

        await tx.insert(outboxEvents).values({
          id: crypto.randomUUID(),
          eventType: 'shipment.delivery_exception_resolved',
          aggregateId: shipmentId,
          payload: { shipmentId, orderId, resolution: 'carrier_delivery', source },
          metadata: { storeId: order['storeId'] },
          status: 'PENDING',
        });
      }

      // 6. Order status history
      await tx.insert(orderStatusHistory).values({
        id: crypto.randomUUID(),
        orderId,
        fromStatus: order['status'] as string,
        toStatus: 'DELIVERED',
        changedBy: null,
        actorType: 'CARRIER',
      });

      // 7. Outbox: order delivered
      await tx.insert(outboxEvents).values({
        id: crypto.randomUUID(),
        eventType: 'order.fulfillment.delivered',
        aggregateId: orderId,
        payload: { orderId, storeId: order['storeId'], source },
        metadata: {},
        status: 'PENDING',
      });
    });

    // Realtime
    this.realtime?.server?.to(`order:${orderId}`).emit('order:updated', {
      orderId,
      status: 'DELIVERED',
    });

    // Set auto-complete schedule
    const windowHours = parseInt(process.env['ORDER_AUTO_COMPLETE_HOURS'] || '72', 10);
    const autoCompleteAt = new Date(Date.now() + windowHours * 60 * 60 * 1000);
    await this.db.db
      .update(orders)
      .set({ autoCompleteAt, updatedAt: new Date() })
      .where(eq(orders.id, orderId));

    // Recalculate master order
    await this.recalculateMasterOrderStatus(order['masterOrderId'] as string);

    return true;
  }
}

// ── Input types ──────────────────────────────────────────────────

export interface CheckoutInput {
  buyerId: string;
  deliveryAddress: Record<string, unknown>;
  notes?: string;
  idempotencyKey?: string;
  /** @deprecated Transitional — use shippingSelections for per-store control. */
  fulfillmentMethod?: string;
  /** M7.2.2: Per-store shipping selections (preferred over global fulfillmentMethod). */
  shippingSelections?: ShippingSelection[];
  /** P12: Payment method for this checkout (applied to all sub-orders). */
  paymentMethod?: string;
}

/**
 * M7.2.2: Per-store shipping selection provided by the buyer at checkout.
 * Each merchant group in the cart must have exactly one selection.
 */
export interface ShippingSelection {
  storeId: string;
  fulfillmentMethod: string;
  shippingMethodId?: string;
}

export interface ItemConfirmation {
  itemId: string;
  qtyConfirmed: number;
}

export interface PriceDelta {
  itemId: string;
  variantId: string | null;
  sku: string;
  snapshotPrice: number;
  currentPrice: number;
  delta: number;
  deltaPercent: number;
}
