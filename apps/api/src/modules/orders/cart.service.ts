import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { IsNotEmpty, IsOptional, IsInt, Min, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DatabaseService } from '../../common/database/database.service';
import { PromotionsService } from '../promotions/promotions.service';
import { carts, cartItems } from './cart.schema';
import { products, productVariants } from '../catalog/catalog.schema';
import { merchantOffers } from '../catalog/catalog.offer.schema';
import { stores } from '../merchant/merchant.schema';
import {
  resolveOfferPrices,
  resolveSelectedOfferPrices,
  selectedOfferPriceKey,
  type SelectedOfferPrice,
  type VariantPricing,
} from '../pricing/price-resolution';
import { eq, and, inArray, isNull, or } from 'drizzle-orm';
import crypto from 'node:crypto';
import { getOrderQuantityViolation } from './order-quantity';

/**
 * Cart service — multi-supplier cart with price snapshots.
 *
 * One active cart per user. Items grouped by store_id for supplier grouping.
 * Price is SNAPSHOT at add time (not live from price list).
 */
@Injectable()
export class CartService {
  constructor(
    private readonly db: DatabaseService,
    private readonly promotions: PromotionsService,
  ) {}

  /**
   * Resolve the automatic offer identity before looking up an existing cart
   * line. The pricing resolver stores offerId only when the winning offer has
   * a price list; variant-level offers take precedence over product-level ones.
   * Keeping this selection aligned with resolveOfferPrices prevents a repeated
   * add from searching for a NULL offer line when the priced line is offer-backed.
   */
  private async resolveAutomaticOfferId(
    storeId: string,
    productId: string,
    variantId: string,
  ): Promise<string | null> {
    const offers = await this.db.db.query.merchantOffers.findMany({
      where: and(
        eq(merchantOffers.storeId, storeId),
        eq(merchantOffers.status, 'ACTIVE'),
        or(
          eq(merchantOffers.variantId, variantId),
          and(isNull(merchantOffers.variantId), eq(merchantOffers.productId, productId)),
        ),
      ),
    });
    const offer =
      offers.find((candidate) => candidate.variantId === variantId) ??
      offers.find((candidate) => candidate.variantId == null && candidate.productId === productId);
    return offer?.priceListId ? offer.id : null;
  }

  // ── Cart ─────────────────────────────────────────────────────

  async getOrCreateCart(userId: string) {
    const existing = await this.db.db.query.carts.findFirst({
      where: and(eq(carts.userId, userId), eq(carts.status, 'ACTIVE')),
    });
    if (existing) return existing;

    const id = crypto.randomUUID();
    await this.db.db.insert(carts).values({
      id,
      userId,
      status: 'ACTIVE',
      totalMinor: 0,
    });

    return this.getCart(id);
  }

  async getCart(cartId: string) {
    const cart = await this.db.db.query.carts.findFirst({
      where: eq(carts.id, cartId),
    });
    if (!cart) throw new NotFoundException('Cart not found');
    return cart;
  }

  async getActiveCartWithItems(userId: string) {
    const cart = await this.getOrCreateCart(userId);
    const items = await this.listCartItems(cart['id']);
    return { ...cart, items };
  }

  // ── Cart Items ───────────────────────────────────────────────

  /** Product-level offer purchase for a published product with no variants. */
  private async addProductOfferItem(
    userId: string,
    productId: string,
    offerId: string | undefined,
    quantity: number,
  ) {
    if (!offerId) throw new BadRequestException('A product-level seller offer is required');
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      throw new BadRequestException('Quantity must be a positive integer');
    }
    const product = await this.db.db.query.products.findFirst({
      where: and(eq(products.id, productId), isNull(products.deletedAt)),
    });
    if (!product || !['ACTIVE', 'PUBLISHED'].includes(product.status)) {
      throw new NotFoundException('Published product not found');
    }
    const offer = await this.db.db.query.merchantOffers.findFirst({
      where: eq(merchantOffers.id, offerId),
    });
    if (
      !offer ||
      offer.productId !== product.id ||
      offer.variantId != null ||
      offer.status !== 'ACTIVE' ||
      !offer.isAvailable
    ) {
      throw new BadRequestException('Selected product-level offer is no longer available');
    }
    // With no variant there is no variant price-list key to resolve. The offer
    // must carry an explicit base price; client-supplied prices are never used.
    if (!Number.isSafeInteger(offer.basePriceMinor) || (offer.basePriceMinor ?? 0) <= 0) {
      throw new BadRequestException('Selected offer has no valid product-level price');
    }
    const violation = getOrderQuantityViolation(quantity, offer.moq, offer.orderIncrement ?? null);
    if (violation) throw new BadRequestException(violation);
    const cart = await this.getOrCreateCart(userId);
    const existing = await this.db.db.query.cartItems.findFirst({
      where: and(
        eq(cartItems.cartId, cart.id),
        eq(cartItems.productId, product.id),
        isNull(cartItems.variantId),
        eq(cartItems.offerId, offer.id),
      ),
    });
    const finalQty = (existing?.quantity ?? 0) + quantity;
    const finalViolation = getOrderQuantityViolation(finalQty, offer.moq, offer.orderIncrement ?? null);
    if (finalViolation) throw new BadRequestException(finalViolation);
    const priceMinor = offer.basePriceMinor as number;
    const values = {
      quantity: finalQty,
      priceMinor,
      tierMinQty: 1,
      offerId: offer.id,
      lineTotalMinor: finalQty * priceMinor,
      updatedAt: new Date(),
    };
    if (existing) {
      await this.db.db.update(cartItems).set(values).where(eq(cartItems.id, existing.id));
    } else {
      await this.db.db.insert(cartItems).values({
        id: crypto.randomUUID(),
        cartId: cart.id,
        storeId: offer.storeId,
        productId: product.id,
        variantId: null,
        ...values,
      });
    }
    await this.recalculateTotal(cart.id);
    return this.getActiveCartWithItems(userId);
  }

  async addItem(userId: string, input: AddCartItemInput) {
    if (!input.variantId && input.productId) {
      return this.addProductOfferItem(userId, input.productId, input.offerId, input.quantity);
    }
    if (!input.variantId || input.productId) {
      throw new BadRequestException('Provide exactly one of variantId or productId');
    }
    if (!Number.isInteger(input.quantity) || input.quantity < 1) {
      throw new BadRequestException('Quantity must be a positive integer');
    }

    // The client must send a variant id — cart_items.variant_id is a FK to
    // product_variants, so a product id (or any non-variant) is rejected here
    // rather than failing deep in the insert.
    const variant = await this.db.db.query.productVariants.findFirst({
      where: eq(productVariants.id, input.variantId),
    });
    if (!variant) throw new NotFoundException('Product variant not found');
    if (!variant['isActive']) throw new BadRequestException('This item is no longer available');

    // Derive the authoritative store from the variant's product. The client's
    // storeId is never trusted, so a buyer cannot pair a variant with an
    // unrelated store's price list.
    const product = await this.db.db.query.products.findFirst({
      where: eq(products.id, variant['productId']),
    });
    if (!product) throw new NotFoundException('Product not found');
    let storeId: string | null = product['storeId'];

    // PHASE 13: If the buyer picked a specific merchant offer, validate it and
    // route the line through that offer's store/price-list instead of the
    // product-owner's default.
    let selectedOfferId: string | null = null;
    let selectedOffer: any | null = null;
    if (input.offerId) {
      const offer = await this.db.db.query.merchantOffers.findFirst({
        where: eq(merchantOffers.id, input.offerId),
      });
      if (!offer) throw new NotFoundException('Offer not found');
      if (offer.status !== 'ACTIVE') {
        throw new BadRequestException('This offer is no longer active');
      }
      if (!offer.isAvailable) {
        throw new BadRequestException('This offer is no longer available');
      }
      // Match scope: variant-scoped offers pin to the exact variant, product-
      // scoped offers (variant_id IS NULL) can back any variant of that product.
      const matchesVariant = offer.variantId != null && offer.variantId === variant['id'];
      const matchesProduct = offer.variantId == null && offer.productId === variant['productId'];
      if (!matchesVariant && !matchesProduct) {
        throw new BadRequestException('The selected offer does not apply to this item');
      }
      storeId = offer.storeId;
      selectedOfferId = offer.id;
      selectedOffer = offer;
    }

    // Canonical products without an owning store require an explicit offer
    // selection so the cart can resolve pricing through the offer's store.
    if (!storeId) {
      throw new BadRequestException('This product requires a seller selection');
    }

    const cart = await this.getOrCreateCart(userId);
    // The final line key must use the automatically resolved offer as well as
    // an explicitly selected one. Otherwise a repeat add misses its existing
    // offer-backed line and collides with the partial unique index on insert.
    const lineOfferId =
      selectedOfferId ??
      (await this.resolveAutomaticOfferId(storeId, product['id'], variant['id']));
    const existingConditions = [
      eq(cartItems.cartId, cart['id']),
      eq(cartItems.variantId, variant['id']),
      lineOfferId ? eq(cartItems.offerId, lineOfferId) : isNull(cartItems.offerId),
    ];
    const existing = await this.db.db.query.cartItems.findFirst({
      where: and(...existingConditions),
    });
    const finalQty = existing ? existing['quantity'] + input.quantity : input.quantity;
    if (selectedOffer) {
      const violation = getOrderQuantityViolation(
        finalQty,
        selectedOffer.moq,
        selectedOffer.orderIncrement ?? null,
      );
      if (violation) throw new BadRequestException(violation);
    }

    // Resolve the unit price server-side from the store's active price lists
    // (highest-priority list, best tier whose minQty <= finalQty). The price is
    // SNAPSHOT here and is NEVER taken from the client — a client-supplied
    // price would be a tampering vector. A5-1: the same shared resolver backs the
    // product detail page, so what a buyer is shown is what they are charged.
    const tier = selectedOffer
      ? resolveSelectedOfferPrices(
          this.db.db,
          [selectedOffer],
          [{ offerId: selectedOffer.id, variantId: variant['id'], quantity: finalQty }],
        ).then((prices) =>
          prices.get(selectedOfferPriceKey(selectedOffer.id, variant['id'], finalQty)),
        )
      : resolveOfferPrices(
          this.db.db,
          storeId,
          [variant['id']],
          finalQty,
          // Snapshotting needs the unit price only; the tier ladder is for display.
          { ladder: false },
        ).then((pricing) => pricing.get(variant['id']));
    const resolvedTier = await tier;

    if (!resolvedTier) {
      throw new BadRequestException(
        selectedOffer
          ? 'Selected offer has no valid price for this variant and quantity'
          : 'No price is available for this item at the requested quantity',
      );
    }
    const offerId = selectedOfferId ?? resolvedTier.offerId ?? null; // PHASE 10/13
    if (offerId !== lineOfferId) {
      throw new ConflictException('The selected offer changed while pricing this item; please retry');
    }
    if (!selectedOffer && offerId) {
      const resolvedOffer = await this.db.db.query.merchantOffers.findFirst({
        where: eq(merchantOffers.id, offerId),
      });
      if (!resolvedOffer || resolvedOffer.status !== 'ACTIVE' || !resolvedOffer.isAvailable) {
        throw new BadRequestException('Selected offer is no longer available');
      }
      const violation = getOrderQuantityViolation(
        finalQty,
        resolvedOffer.moq,
        resolvedOffer.orderIncrement ?? null,
      );
      if (violation) throw new BadRequestException(violation);
    } else if (!offerId) {
      const violation = getOrderQuantityViolation(finalQty, product['moq'] ?? 1);
      if (violation) throw new BadRequestException(violation);
    }
    const priceMinor = resolvedTier.unitPriceMinor;
    const lineTotalMinor = finalQty * priceMinor;
    // Prefer the buyer's chosen offer; the resolver otherwise picks the store's
    // best-matching offer (legacy behaviour preserved when none is provided).
    if (existing) {
      // Re-snapshot the price: the applicable tier can change with quantity.
      await this.db.db
        .update(cartItems)
        .set({
          quantity: finalQty,
          priceMinor,
          tierMinQty: resolvedTier.minQty,
          offerId,
          lineTotalMinor,
          updatedAt: new Date(),
        })
        .where(eq(cartItems.id, existing['id']));
    } else {
      await this.db.db.insert(cartItems).values({
        id: crypto.randomUUID(),
        cartId: cart['id'],
        storeId,
        productId: product['id'],
        variantId: variant['id'],
        quantity: finalQty,
        priceMinor,
        tierMinQty: resolvedTier.minQty,
        offerId,
        lineTotalMinor,
      });
    }

    // Recalculate cart total
    await this.recalculateTotal(cart['id']);
    return this.getActiveCartWithItems(userId);
  }

  /**
   * Batch add — used by reorder to add multiple lines in one call.
   * A5-4 residual: the old path called addItem once per line, re-reading
   * and re-snapshotting the whole cart each time. This batches the reads
   * and does a single recalculateTotal at the end.
   */
  async addItems(userId: string, items: AddCartItemInput[]) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new BadRequestException('items must be a non-empty array');
    }
    const cart = await this.getOrCreateCart(userId);
    const skipped: { variantId: string; reason: string }[] = [];
    const added: string[] = [];

    for (const input of items) {
      if (!Number.isInteger(input.quantity) || input.quantity < 1) {
        skipped.push({ variantId: input.variantId, reason: 'Invalid quantity' });
        continue;
      }
      try {
        const variant = await this.db.db.query.productVariants.findFirst({
          where: eq(productVariants.id, input.variantId),
        });
        if (!variant || !variant['isActive']) {
          skipped.push({ variantId: input.variantId, reason: 'No longer available' });
          continue;
        }
        const product = await this.db.db.query.products.findFirst({
          where: eq(products.id, variant['productId']),
        });
        if (!product) {
          skipped.push({ variantId: input.variantId, reason: 'Product not found' });
          continue;
        }
        let storeId: string | null = product['storeId'];
        // PHASE 13: honour per-line explicit offer selection.
        let selectedOfferId: string | null = null;
        let selectedOffer: any | null = null;
        if (input.offerId) {
          const offer = await this.db.db.query.merchantOffers.findFirst({
            where: eq(merchantOffers.id, input.offerId),
          });
          if (!offer || offer.status !== 'ACTIVE' || !offer.isAvailable) {
            skipped.push({ variantId: input.variantId, reason: 'Selected offer is not available' });
            continue;
          }
          const matchesVariant = offer.variantId != null && offer.variantId === variant['id'];
          const matchesProduct =
            offer.variantId == null && offer.productId === variant['productId'];
          if (!matchesVariant && !matchesProduct) {
            skipped.push({
              variantId: input.variantId,
              reason: 'Selected offer does not apply to this item',
            });
            continue;
          }
          storeId = offer.storeId;
          selectedOfferId = offer.id;
          selectedOffer = offer;
        }
        // Canonical products without an owning store require offer selection.
        if (!storeId) {
          skipped.push({
            variantId: input.variantId,
            reason: 'Product requires a seller selection',
          });
          continue;
        }
        const lineOfferId =
          selectedOfferId ??
          (await this.resolveAutomaticOfferId(storeId, product['id'], variant['id']));
        const existingConditions = [
          eq(cartItems.cartId, cart['id']),
          eq(cartItems.variantId, variant['id']),
          lineOfferId ? eq(cartItems.offerId, lineOfferId) : isNull(cartItems.offerId),
        ];
        const existing = await this.db.db.query.cartItems.findFirst({
          where: and(...existingConditions),
        });
        const finalQty = existing ? existing['quantity'] + input.quantity : input.quantity;
        if (selectedOffer) {
          const violation = getOrderQuantityViolation(
            finalQty,
            selectedOffer.moq,
            selectedOffer.orderIncrement ?? null,
          );
          if (violation) {
            skipped.push({ variantId: input.variantId, reason: violation });
            continue;
          }
        }
        const tier = selectedOffer
          ? (
              await resolveSelectedOfferPrices(
                this.db.db,
                [selectedOffer],
                [{ offerId: selectedOffer.id, variantId: variant['id'], quantity: finalQty }],
              )
            ).get(selectedOfferPriceKey(selectedOffer.id, variant['id'], finalQty))
          : (
              await resolveOfferPrices(this.db.db, storeId, [variant['id']], finalQty, {
                ladder: false,
              })
            ).get(variant['id']);
        if (!tier) {
          skipped.push({ variantId: input.variantId, reason: 'No price at this quantity' });
          continue;
        }
        const offerId = selectedOfferId ?? tier.offerId ?? null; // PHASE 10/13
        if (offerId !== lineOfferId) {
          skipped.push({
            variantId: input.variantId,
            reason: 'Offer selection changed while pricing; retry this item',
          });
          continue;
        }
        if (!selectedOffer && offerId) {
          const resolvedOffer = await this.db.db.query.merchantOffers.findFirst({
            where: eq(merchantOffers.id, offerId),
          });
          if (!resolvedOffer || resolvedOffer.status !== 'ACTIVE' || !resolvedOffer.isAvailable) {
            skipped.push({
              variantId: input.variantId,
              reason: 'Selected offer is no longer available',
            });
            continue;
          }
          const violation = getOrderQuantityViolation(
            finalQty,
            resolvedOffer.moq,
            resolvedOffer.orderIncrement ?? null,
          );
          if (violation) {
            skipped.push({ variantId: input.variantId, reason: violation });
            continue;
          }
        } else if (!offerId) {
          const violation = getOrderQuantityViolation(finalQty, product['moq'] ?? 1);
          if (violation) {
            skipped.push({ variantId: input.variantId, reason: violation });
            continue;
          }
        }
        const priceMinor = tier.unitPriceMinor;
        const lineTotalMinor = finalQty * priceMinor;
        if (existing) {
          await this.db.db
            .update(cartItems)
            .set({
              quantity: finalQty,
              priceMinor,
              tierMinQty: tier.minQty,
              offerId,
              lineTotalMinor,
              updatedAt: new Date(),
            })
            .where(eq(cartItems.id, existing['id']));
        } else {
          await this.db.db.insert(cartItems).values({
            id: crypto.randomUUID(),
            cartId: cart['id'],
            storeId,
            productId: product['id'],
            variantId: variant['id'],
            quantity: finalQty,
            priceMinor,
            tierMinQty: tier.minQty,
            offerId,
            lineTotalMinor,
          });
        }
        added.push(variant['id']);
      } catch {
        skipped.push({ variantId: input.variantId, reason: 'Internal error' });
      }
    }

    await this.recalculateTotal(cart['id']);
    const cartWithItems = await this.getActiveCartWithItems(userId);
    return { ...cartWithItems, added, skipped };
  }

  async updateItemQuantity(userId: string, itemId: string, quantity: number) {
    const cart = await this.getOrCreateCart(userId);
    const item = await this.getCartItem(itemId);

    if (item['cartId'] !== cart['id']) {
      throw new BadRequestException('Item does not belong to your cart');
    }

    // Zero is the explicit remove-from-cart gesture. Negative, fractional,
    // NaN and infinite values are invalid quantities and must never delete a line.
    if (quantity === 0) {
      return this.removeItem(userId, itemId);
    }
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new BadRequestException(
        'Quantity must be a positive integer or zero to remove the item',
      );
    }

    if (item['variantId'] == null) {
      const offerId = item['offerId'] as string | null;
      const offer = offerId ? await this.db.db.query.merchantOffers.findFirst({ where: eq(merchantOffers.id, offerId) }) : null;
      if (!offer || offer.productId !== item['productId'] || offer.storeId !== item['storeId'] || offer.variantId != null || offer.status !== 'ACTIVE' || !offer.isAvailable || !Number.isSafeInteger(offer.basePriceMinor) || (offer.basePriceMinor ?? 0) <= 0) {
        throw new BadRequestException('Selected product-level offer is no longer available');
      }
      const violation = getOrderQuantityViolation(quantity, offer.moq, offer.orderIncrement ?? null);
      if (violation) throw new BadRequestException(violation);
      const priceMinor = offer.basePriceMinor as number;
      await this.db.db.update(cartItems).set({ quantity, priceMinor, lineTotalMinor: quantity * priceMinor, updatedAt: new Date() }).where(eq(cartItems.id, itemId));
      await this.recalculateTotal(cart.id);
      return this.getActiveCartWithItems(userId);
    }

    // ADVERSARIAL FIX: re-resolve the price tier when quantity changes. Without
    // this, a buyer who added 5 units at tier-1 price ($10) and then increased
    // to 50 units would still pay $10/unit even though tier-2 ($8) applies.
    // Conversely, decreasing from 50 to 5 must move back to the higher tier.
    const variantId = item['variantId'] as string;
    const storeId = item['storeId'] as string;
    const selectedOfferId = item['offerId'] as string | null;
    let tier: SelectedOfferPrice | VariantPricing | undefined;
    if (selectedOfferId) {
      const offer = await this.db.db.query.merchantOffers.findFirst({
        where: eq(merchantOffers.id, selectedOfferId),
      });
      if (!offer || offer.status !== 'ACTIVE' || !offer.isAvailable) {
        throw new BadRequestException(
          'Selected offer is no longer available; validate the cart before repricing',
        );
      }
      const violation = getOrderQuantityViolation(
        quantity,
        offer.moq,
        offer.orderIncrement ?? null,
      );
      if (violation) throw new BadRequestException(violation);
      tier = (
        await resolveSelectedOfferPrices(
          this.db.db,
          [offer],
          [{ offerId: offer.id, variantId, quantity }],
        )
      ).get(selectedOfferPriceKey(offer.id, variantId, quantity));
    } else {
      tier = (
        await resolveOfferPrices(this.db.db, storeId, [variantId], quantity, { ladder: false })
      ).get(variantId);
    }
    if (!tier) {
      throw new BadRequestException('No price available for this item at the new quantity');
    }
    const offerId = tier.offerId ?? (item['offerId'] as string | null) ?? null;
    if (!selectedOfferId && offerId) {
      const resolvedOffer = await this.db.db.query.merchantOffers.findFirst({
        where: eq(merchantOffers.id, offerId),
      });
      if (!resolvedOffer || resolvedOffer.status !== 'ACTIVE' || !resolvedOffer.isAvailable) {
        throw new BadRequestException('Selected offer is no longer available');
      }
      const violation = getOrderQuantityViolation(
        quantity,
        resolvedOffer.moq,
        resolvedOffer.orderIncrement ?? null,
      );
      if (violation) throw new BadRequestException(violation);
    } else if (!offerId) {
      const variant = await this.db.db.query.productVariants.findFirst({
        where: eq(productVariants.id, variantId),
      });
      const product = variant
        ? await this.db.db.query.products.findFirst({ where: eq(products.id, variant.productId) })
        : null;
      const violation = getOrderQuantityViolation(quantity, product?.moq ?? 1);
      if (violation) throw new BadRequestException(violation);
    }
    const newLineTotal = quantity * tier.unitPriceMinor;

    await this.db.db
      .update(cartItems)
      .set({
        quantity,
        priceMinor: tier.unitPriceMinor,
        tierMinQty: tier.minQty,
        offerId,
        lineTotalMinor: newLineTotal,
        updatedAt: new Date(),
      })
      .where(eq(cartItems.id, itemId));

    await this.recalculateTotal(cart['id']);
    return this.getActiveCartWithItems(userId);
  }

  async removeItem(userId: string, itemId: string) {
    const cart = await this.getOrCreateCart(userId);
    const item = await this.getCartItem(itemId);

    if (item['cartId'] !== cart['id']) {
      throw new BadRequestException('Item does not belong to your cart');
    }

    await this.db.db.delete(cartItems).where(eq(cartItems.id, itemId));
    await this.recalculateTotal(cart['id']);
    return this.getActiveCartWithItems(userId);
  }

  async clearCart(userId: string) {
    const cart = await this.getOrCreateCart(userId);
    await this.db.db.delete(cartItems).where(eq(cartItems.cartId, cart['id']));
    await this.db.db
      .update(carts)
      .set({ totalMinor: 0, promoCode: null, promotionId: null, updatedAt: new Date() })
      .where(eq(carts.id, cart['id']));
    return { success: true };
  }

  async applyPromoCode(userId: string, promoCode: string, promotionId?: string) {
    const cart = await this.getOrCreateCart(userId);
    const items = await this.listCartItems(cart['id']);

    // Validate the code against the stores currently in the cart. A promotion is
    // store-scoped, so it is only valid if it matches an active promotion for one
    // of the suppliers the buyer actually has items from. Resolving here also
    // captures the concrete promotionId, so checkout applies a stable reference
    // rather than re-deriving it from the raw code. An empty cart cannot be
    // validated yet, so the code is stored optimistically.
    let resolvedId: string | null = promotionId || null;
    if (items.length > 0) {
      const storeIds = Array.from(new Set(items.map((i) => i['storeId'] as string)));
      let matched: any = null;
      for (const storeId of storeIds) {
        matched = await this.promotions.resolveApplicable(storeId, {
          promotionId: resolvedId,
          code: promoCode,
          userId,
        });
        if (matched) {
          resolvedId = matched['id'];
          break;
        }
      }
      if (!matched) {
        throw new BadRequestException('Invalid or expired promo code for the items in your cart');
      }
    }

    await this.db.db
      .update(carts)
      .set({ promoCode, promotionId: resolvedId, updatedAt: new Date() })
      .where(eq(carts.id, cart['id']));
    return this.getActiveCartWithItems(userId);
  }

  /** Remove the applied promotion from the buyer's active cart. */
  async removePromoCode(userId: string) {
    const cart = await this.getOrCreateCart(userId);
    await this.db.db
      .update(carts)
      .set({ promoCode: null, promotionId: null, updatedAt: new Date() })
      .where(eq(carts.id, cart['id']));
    return this.getActiveCartWithItems(userId);
  }

  // ── Helpers ──────────────────────────────────────────────────

  async getCartItem(itemId: string) {
    const item = await this.db.db.query.cartItems.findFirst({
      where: eq(cartItems.id, itemId),
    });
    if (!item) throw new NotFoundException('Cart item not found');
    return item;
  }

  async listCartItems(cartId: string) {
    // A5-3: project readable labels onto the raw rows. `cart_items` stores no
    // title/sku/store snapshot, so without this join the cart and checkout UIs
    // rendered "Item" for every line and a UUID stub for every supplier.
    // LEFT joins keep lines visible even if a variant/product/store is gone.
    const rows = await this.db.db
      .select({
        item: cartItems,
        variantTitle: productVariants.title,
        productTitle: products.title,
        productMpn: products.mpn,
        sku: productVariants.sku,
        storeName: stores.displayName,
        storeSlug: stores.slug,
        storeCurrency: stores.currency,
        productMoq: products.moq,
        // PHASE 14: expose per-line offer metadata so the cart UI can label
        // which seller's offer backs each row (lead time, MOQ, status).
        offerLeadTimeDays: merchantOffers.leadTimeDays,
        offerMoq: merchantOffers.moq,
        offerOrderIncrement: merchantOffers.orderIncrement,
        offerStatus: merchantOffers.status,
      })
      .from(cartItems)
      .leftJoin(productVariants, eq(cartItems.variantId, productVariants.id))
      .leftJoin(products, eq(cartItems.productId, products.id))
      .leftJoin(stores, eq(cartItems.storeId, stores.id))
      .leftJoin(merchantOffers, eq(cartItems.offerId, merchantOffers.id))
      // Scope to this cart: without the WHERE the join would return every cart
      // line on the platform.
      .where(eq(cartItems.cartId, cartId))
      .orderBy(cartItems.createdAt);

    return rows.map(
      ({
        item,
        variantTitle,
        productTitle,
        productMpn,
        sku,
        storeName,
        storeSlug,
        storeCurrency,
        productMoq,
        offerLeadTimeDays,
        offerMoq,
        offerOrderIncrement,
        offerStatus,
      }) => ({
        ...item,
        title: variantTitle || productTitle || undefined,
        sku: sku || productMpn || undefined,
        storeName: storeName || undefined,
        storeSlug: storeSlug || undefined,
        currency: storeCurrency || undefined,
        moq: item.offerId ? (offerMoq ?? 1) : (productMoq ?? 1),
        // PHASE 14: only populated when the line is backed by a merchant offer.
        offer: item.offerId
          ? {
              id: item.offerId,
              leadTimeDays: offerLeadTimeDays,
              moq: offerMoq,
              orderIncrement: offerOrderIncrement,
              status: offerStatus,
            }
          : null,
      }),
    );
  }

  private async recalculateTotal(cartId: string) {
    const items = await this.listCartItems(cartId);
    const total = items.reduce((sum, item) => sum + item['lineTotalMinor'], 0);
    await this.db.db
      .update(carts)
      .set({ totalMinor: total, updatedAt: new Date() })
      .where(eq(carts.id, cartId));
  }

  /**
   * PHASE 11: Validate cart offers and re-price stale items.
   * Returns a report indicating which items are still valid and which
   * have been re-priced or are no longer purchasable.
   */
  async validateCart(userId: string) {
    const cart = await this.getOrCreateCart(userId);
    const items = await this.listCartItems(cart['id']);

    const offerIds = items.map((i) => i['offerId']).filter(Boolean) as string[];
    let activeSet: Set<string> | null = null;
    let offerTermsById = new Map<
      string,
      { id: string; moq: number; orderIncrement: number | null }
    >();
    if (offerIds.length > 0) {
      const validOffers = await this.db.db.query.merchantOffers.findMany({
        where: and(
          inArray(merchantOffers.id, offerIds),
          eq(merchantOffers.status, 'ACTIVE'),
          eq(merchantOffers.isAvailable, true),
        ),
        columns: { id: true, moq: true, orderIncrement: true },
      });
      activeSet = new Set(validOffers.map((o) => o.id));
      offerTermsById = new Map(validOffers.map((offer) => [offer.id, offer]));
    }

    const report: {
      valid: string[];
      repriced: Array<{ itemId: string; oldPriceMinor: number; newPriceMinor: number }>;
      stale: Array<{ itemId: string; reason: string }>;
    } = { valid: [], repriced: [], stale: [] };

    for (const item of items) {
      const oid = item['offerId'] as string | null;
      if (item['variantId'] == null) {
        const product = await this.db.db.query.products.findFirst({ where: eq(products.id, item['productId']) });
        const offer = oid ? await this.db.db.query.merchantOffers.findFirst({ where: eq(merchantOffers.id, oid) }) : null;
        if (!product || !['ACTIVE', 'PUBLISHED'].includes(product.status) || product.deletedAt || !offer || offer.productId !== product.id || offer.storeId !== item['storeId'] || offer.variantId != null || offer.status !== 'ACTIVE' || !offer.isAvailable || !Number.isSafeInteger(offer.basePriceMinor) || (offer.basePriceMinor ?? 0) <= 0) {
          report.stale.push({ itemId: item['id'] as string, reason: 'Product-level offer is no longer available' });
          continue;
        }
        const violation = getOrderQuantityViolation(item['quantity'], offer.moq, offer.orderIncrement ?? null);
        if (violation) { report.stale.push({ itemId: item['id'] as string, reason: violation }); continue; }
        const currentPriceMinor = offer.basePriceMinor as number;
        if (item['priceMinor'] !== currentPriceMinor) {
          await this.db.db.update(cartItems).set({ priceMinor: currentPriceMinor, lineTotalMinor: item['quantity'] * currentPriceMinor, updatedAt: new Date() }).where(eq(cartItems.id, item['id'] as string));
          report.repriced.push({ itemId: item['id'] as string, oldPriceMinor: item['priceMinor'] as number, newPriceMinor: currentPriceMinor });
        } else report.valid.push(item['id'] as string);
        continue;
      }
      if (!oid) {
        const variant = await this.db.db.query.productVariants.findFirst({
          where: eq(productVariants.id, item['variantId']),
        });
        if (!variant || !variant.isActive) {
          report.stale.push({
            itemId: item['id'] as string,
            reason: 'Variant no longer available',
          });
          continue;
        }
        const product = await this.db.db.query.products.findFirst({
          where: eq(products.id, variant.productId),
        });
        if (!product) {
          report.stale.push({ itemId: item['id'] as string, reason: 'Product not found' });
          continue;
        }
        const violation = getOrderQuantityViolation(item['quantity'], product.moq ?? 1);
        if (violation) report.stale.push({ itemId: item['id'] as string, reason: violation });
        else report.valid.push(item['id'] as string);
        continue;
      }
      if (activeSet && !activeSet.has(oid)) {
        // Offer was suspended/withdrawn — try to re-price via fallback
        const variant = await this.db.db.query.productVariants.findFirst({
          where: eq(productVariants.id, item['variantId']),
        });
        if (!variant || !variant['isActive']) {
          report.stale.push({
            itemId: item['id'] as string,
            reason: 'Variant no longer available',
          });
          continue;
        }
        const product = await this.db.db.query.products.findFirst({
          where: eq(products.id, variant['productId']),
        });
        if (!product) {
          report.stale.push({ itemId: item['id'] as string, reason: 'Product not found' });
          continue;
        }
        // Re-resolve pricing (will use fallback or a different offer)
        if (!product['storeId']) {
          report.stale.push({ itemId: item['id'] as string, reason: 'Product has no seller' });
          continue;
        }
        const pricing = await resolveOfferPrices(
          this.db.db,
          product['storeId'],
          [variant['id']],
          item['quantity'],
          { ladder: false },
        );
        const tier = pricing.get(variant['id']);
        if (!tier) {
          report.stale.push({ itemId: item['id'] as string, reason: 'No price available' });
          continue;
        }
        const replacementOfferId = tier.offerId ?? null;
        if (replacementOfferId) {
          const replacementOffer = await this.db.db.query.merchantOffers.findFirst({
            where: eq(merchantOffers.id, replacementOfferId),
          });
          const violation =
            replacementOffer && replacementOffer.status === 'ACTIVE' && replacementOffer.isAvailable
              ? getOrderQuantityViolation(
                  item['quantity'],
                  replacementOffer.moq,
                  replacementOffer.orderIncrement ?? null,
                )
              : 'Replacement offer could not be verified';
          if (violation) {
            report.stale.push({ itemId: item['id'] as string, reason: violation });
            continue;
          }
        } else {
          const violation = getOrderQuantityViolation(item['quantity'], product['moq'] ?? 1);
          if (violation) {
            report.stale.push({ itemId: item['id'] as string, reason: violation });
            continue;
          }
        }
        // Update the cart line
        const newLineTotal = item['quantity'] * tier.unitPriceMinor;
        await this.db.db
          .update(cartItems)
          .set({
            priceMinor: tier.unitPriceMinor,
            tierMinQty: tier.minQty,
            offerId: tier.offerId ?? null,
            lineTotalMinor: newLineTotal,
            updatedAt: new Date(),
          })
          .where(eq(cartItems.id, item['id'] as string));
        report.repriced.push({
          itemId: item['id'] as string,
          oldPriceMinor: item['priceMinor'] as number,
          newPriceMinor: tier.unitPriceMinor,
        });
        continue;
      }
      const offerTerms = offerTermsById.get(oid);
      const quantityViolation = offerTerms
        ? getOrderQuantityViolation(
            item['quantity'],
            offerTerms.moq,
            offerTerms.orderIncrement ?? null,
          )
        : 'Selected offer terms could not be verified';
      if (quantityViolation)
        report.stale.push({ itemId: item['id'] as string, reason: quantityViolation });
      else report.valid.push(item['id'] as string);
    }

    if (report.repriced.length > 0) {
      await this.recalculateTotal(cart['id']);
    }

    const freshCart = await this.getActiveCartWithItems(userId);
    return { ...report, cart: freshCart };
  }
}

// ── Input types ──────────────────────────────────────────────────

/**
 * Class DTO (not an interface) so the global ValidationPipe can validate
 * incoming cart-add requests. Interface DTOs erase to Object at runtime and
 * bypass validation entirely — the root cause of the long-standing cart 400s.
 */
export class AddCartItemInput {
  @ApiPropertyOptional({ format: 'uuid', description: 'Required for variant purchases; omit for a product-level offer on a product with no variants.' })
  @IsOptional()
  @IsUUID()
  variantId!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Product id for product-level offers when the product has no variants.' })
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      "Accepted for backward compat; never trusted for pricing — derived from the variant's product.",
  })
  @IsOptional()
  @IsUUID()
  storeId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'PHASE 13: Explicit merchant offer to buy under.',
  })
  @IsOptional()
  @IsUUID()
  offerId?: string;
}
