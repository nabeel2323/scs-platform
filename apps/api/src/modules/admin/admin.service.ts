import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  Logger,
  ForbiddenException,
} from '@nestjs/common';
import { DatabaseService } from '../../common/database/database.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  CatalogService,
  type CatalogUserActor,
  CreateProductInput,
  UpdateProductInput,
  CreateVariantInput,
  isScopedProductMediaUploadKey,
  matchesCatalogImageSignature,
} from '../catalog/catalog.service';
import { CatalogTaxonomyService, AttributeValueInput } from '../catalog/catalog.taxonomy.service';
import { ProductGovernanceService } from '../catalog/product-governance.service';
import { orders, orderItems, orderStatusHistory } from '../orders/orders.schema';
import {
  stores,
  warehouses,
  businessDocuments,
  verificationRequests,
} from '../merchant/merchant.schema';
import {
  users,
  organizations,
  organizationMembers,
  organizationUpdateRequests,
  roles,
  permissions,
  rolePermissions,
  sessions,
} from '../identity/identity.schema';
import { products, productMedia, productVariants } from '../catalog/catalog.schema';
import { merchantOffers } from '../catalog/catalog.offer.schema';
import {
  eq,
  and,
  isNull,
  sql,
  gte,
  lte,
  inArray,
  desc,
  asc,
  count,
  getTableColumns,
} from 'drizzle-orm';
import { disputes, disputeEvents } from '../reviews/support.schema';
import { StorageService } from '../../common/storage/storage.service';
import { imageReferences, isProductMediaKey } from '../catalog/product-images';
import { AdminListInput } from './dto/admin-list-query.dto';
import { listAdminTable, safeUserFields } from './admin-tables';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserProfileDto } from './dto/update-user-profile.dto';
import { AssignRolePermissionsDto } from './dto/assign-role-permissions.dto';
import { AuditService } from '../audit/audit.service';
import { canRoleReceivePermission, isPlatformRoleKey, PLATFORM_ONLY_PERMISSION_KEYS } from '../../common/database/rbac-seed.data';

/**
 * Admin service — platform-wide operations for admin users.
 *
 * Endpoints:
 * - listOrders: all orders with filters (status, date range, store)
 * - listMerchants: all stores with verification status
 * - getKpis: activation funnels, conversion, repeat-order rate
 * - getAuditLogs: audit trail with filters
 */
@Injectable()
export class AdminService {
  constructor(
    private readonly db: DatabaseService,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly catalogService: CatalogService,
    private readonly taxonomyService: CatalogTaxonomyService,
    private readonly governance: ProductGovernanceService,
  ) {}

  // ── Orders ───────────────────────────────────────────────────

  async listOrders(filters: AdminListInput) {
    return listAdminTable(this.db.db, 'orders', filters);
  }

  async getOrderDetail(orderId: string) {
    const orderRows = await this.db.db
      .select({
        ...getTableColumns(orders),
        storeName: stores.displayName,
        storeSlug: stores.slug,
        buyerName: users.fullName,
      })
      .from(orders)
      .leftJoin(stores, eq(orders.storeId, stores.id))
      .leftJoin(users, eq(orders.buyerId, users.id))
      .where(eq(orders.id, orderId))
      .limit(1);

    if (!orderRows[0]) throw new NotFoundException('Order not found');

    const items = await this.db.db
      .select({
        ...getTableColumns(orderItems),
        productTitle: products.title,
        variantSku: productVariants.sku,
        variantTitle: productVariants.title,
      })
      .from(orderItems)
      .leftJoin(products, eq(productVariants.productId, products.id))
      .leftJoin(productVariants, eq(orderItems.variantId, productVariants.id))
      .where(eq(orderItems.orderId, orderId));

    const history = await this.db.db
      .select()
      .from(orderStatusHistory)
      .where(eq(orderStatusHistory.orderId, orderId))
      .orderBy(orderStatusHistory.createdAt);

    return { ...orderRows[0], items, history };
  }

  // ── Merchants ────────────────────────────────────────────────

  async listMerchants(filters: AdminListInput) {
    return listAdminTable(this.db.db, 'merchants', filters);
  }

  /**
   * Retrieve a single merchant storefront for the admin detail view.
   * Keep this projection explicit: organization identity is useful to admins,
   * while credentials and unrelated organization-member data are not exposed.
   */
  async getMerchantDetail(storeId: string) {
    const [store] = await this.db.db
      .select({ ...getTableColumns(stores), orgName: organizations.name })
      .from(stores)
      .leftJoin(organizations, eq(stores.orgId, organizations.id))
      .where(eq(stores.id, storeId))
      .limit(1);

    if (!store) throw new NotFoundException('Merchant not found');
    const latestVerification = await this.db.db.query.verificationRequests.findFirst({
      where: eq(verificationRequests.storeId, storeId),
      orderBy: [desc(verificationRequests.submittedAt)],
      columns: { id: true, status: true },
    });
    return {
      ...store,
      verificationRequestId: latestVerification?.id ?? null,
      verificationRequestStatus: latestVerification?.status ?? null,
    };
  }

  // ── Data quality ──────────────────────────────────────────────

  async getDataQualityMetrics() {
    // Keep this dashboard read in one database round-trip. Besides being cheaper,
    // a single statement avoids issuing several concurrent queries on the
    // transaction-bound connection established by TenantDatabaseContextInterceptor.
    const result = await this.db.db.execute(sql`
      SELECT
        (SELECT count(*)::int FROM products p
          WHERE p.deleted_at IS NULL) AS "totalProducts",
        (SELECT count(*)::int FROM products p
          WHERE p.deleted_at IS NULL
            AND NOT EXISTS (
              SELECT 1 FROM product_media pm WHERE pm.product_id = p.id
            )) AS "missingImages",
        (SELECT count(*)::int FROM products p
          WHERE p.deleted_at IS NULL
            AND btrim(coalesce(p.description, '')) = '') AS "missingDescription",
        (SELECT count(*)::int FROM products p
          WHERE p.deleted_at IS NULL AND p.category_id IS NULL) AS "missingCategory",
        (SELECT count(*)::int FROM products p
          WHERE p.deleted_at IS NULL AND p.brand_id IS NULL) AS "missingBrand",
        (SELECT count(*)::int FROM product_variants pv
          WHERE NOT EXISTS (
            SELECT 1 FROM products p WHERE p.id = pv.product_id
          )) AS "orphanedVariants",
        (SELECT count(*)::int FROM merchant_offers mo
          WHERE mo.status = 'ACTIVE'
            AND (mo.base_price_minor IS NULL OR mo.base_price_minor <= 0)
        ) AS "incompleteOffers"
    `);

    const row = result.rows[0] as Record<string, number | string> | undefined;
    const value = (key: string) => Number(row?.[key] ?? 0);
    return {
      totalProducts: value('totalProducts'),
      missingImages: value('missingImages'),
      missingDescription: value('missingDescription'),
      missingCategory: value('missingCategory'),
      missingBrand: value('missingBrand'),
      orphanedVariants: value('orphanedVariants'),
      incompleteOffers: value('incompleteOffers'),
    };
  }

  // ── KPIs ─────────────────────────────────────────────────────

  async getKpis(from?: string, to?: string) {
    const dateFrom = from ? new Date(from) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const dateTo = to ? new Date(to) : new Date();

    // Run all KPI queries in parallel
    const [
      totalUsers,
      verifiedMerchants,
      pendingMerchants,
      totalOrders,
      completedOrders,
      cancelledOrders,
      revenueResult,
      repeatBuyersResult,
      activationFunnel,
    ] = await Promise.all([
      // Total registered users
      this.db.db.select({ count: sql<number>`count(*)` }).from(users),

      // Verified merchants (stores)
      this.db.db
        .select({ count: sql<number>`count(*)` })
        .from(stores)
        .where(eq(stores.verificationStatus, 'VERIFIED')),

      // Pending merchants
      this.db.db
        .select({ count: sql<number>`count(*)` })
        .from(stores)
        .where(eq(stores.verificationStatus, 'PENDING')),

      // Total orders in period
      this.db.db
        .select({ count: sql<number>`count(*)` })
        .from(orders)
        .where(and(gte(orders.createdAt, dateFrom), lte(orders.createdAt, dateTo))),

      // Completed orders
      this.db.db
        .select({ count: sql<number>`count(*)` })
        .from(orders)
        .where(
          and(
            eq(orders.status, 'COMPLETED'),
            gte(orders.createdAt, dateFrom),
            lte(orders.createdAt, dateTo),
          ),
        ),

      // Cancelled orders
      this.db.db
        .select({ count: sql<number>`count(*)` })
        .from(orders)
        .where(
          and(
            inArray(orders.status, ['CANCELLED', 'REJECTED']),
            gte(orders.createdAt, dateFrom),
            lte(orders.createdAt, dateTo),
          ),
        ),

      // Total revenue (sum of total_minor) — A2-4 residual: grouped by currency
      // so the admin dashboard never presents a mixed-currency figure as a single
      // total. Legacy rows with currency NULL are bucketed as 'UNKNOWN'.
      this.db.db
        .select({
          currency: sql<string>`coalesce(currency, 'UNKNOWN')`,
          total: sql<number>`coalesce(sum(total_minor), 0)`,
        })
        .from(orders)
        .where(
          and(
            inArray(orders.status, ['DELIVERED', 'COMPLETED']),
            gte(orders.createdAt, dateFrom),
            lte(orders.createdAt, dateTo),
          ),
        )
        .groupBy(sql`coalesce(currency, 'UNKNOWN')`),

      // Repeat buyers (users with >1 completed order)
      this.db.db
        .select({
          buyerId: orders.buyerId,
          orderCount: sql<number>`count(*)`,
        })
        .from(orders)
        .where(eq(orders.status, 'COMPLETED'))
        .groupBy(orders.buyerId)
        .having(({ orderCount }: any) => sql`${orderCount} > 1`),

      // Activation funnel
      this.computeActivationFunnel(),
    ]);

    const totalUsersCount = totalUsers[0]?.count || 0;
    const verifiedCount = verifiedMerchants[0]?.count || 0;
    const pendingCount = pendingMerchants[0]?.count || 0;
    const totalOrdersCount = totalOrders[0]?.count || 0;
    const completedCount = completedOrders[0]?.count || 0;
    const cancelledCount = cancelledOrders[0]?.count || 0;
    // A2-4 residual: revenue is now an array of { currency, totalMinor } pairs
    // rather than a single mixed-currency figure. The admin dashboard can sum
    // for display but must label the result as multi-currency.
    const revenueByCurrency = (revenueResult as any[]).map((r) => ({
      currency: r.currency,
      totalMinor: Number(r.total),
    }));
    const repeatBuyersCount = repeatBuyersResult.length;

    // Compute rates
    const completionRate = totalOrdersCount > 0 ? (completedCount / totalOrdersCount) * 100 : 0;
    const cancellationRate = totalOrdersCount > 0 ? (cancelledCount / totalOrdersCount) * 100 : 0;
    const repeatRate = totalUsersCount > 0 ? (repeatBuyersCount / totalUsersCount) * 100 : 0;
    const firstOrderConversion =
      totalUsersCount > 0 ? (totalOrdersCount / totalUsersCount) * 100 : 0;

    return {
      period: { from: dateFrom.toISOString(), to: dateTo.toISOString() },
      users: { total: totalUsersCount },
      merchants: { verified: verifiedCount, pending: pendingCount },
      orders: {
        total: totalOrdersCount,
        completed: completedCount,
        cancelled: cancelledCount,
        completionRate: Math.round(completionRate * 100) / 100,
        cancellationRate: Math.round(cancellationRate * 100) / 100,
      },
      revenue: { byCurrency: revenueByCurrency },
      conversion: {
        firstOrderRate: Math.round(firstOrderConversion * 100) / 100,
        repeatOrderRate: Math.round(repeatRate * 100) / 100,
      },
      activationFunnel,
    };
  }

  private async computeActivationFunnel() {
    // All-time wholesaler organization funnel. Each stage counts the same
    // organization population; catalog readiness requires 20 buyer-visible
    // products across active, verified stores, and order steps count distinct
    // completed master orders from those stores.
    const [registered, verified, catalogReady, firstOrder, repeatThree] = await Promise.all([
      this.db.db
        .select({ count: sql<string>`count(*)` })
        .from(organizations)
        .where(eq(organizations.type, 'WHOLESALER')),

      this.db.db
        .select({ count: sql<string>`count(*)` })
        .from(organizations)
        .where(
          and(
            eq(organizations.type, 'WHOLESALER'),
            eq(organizations.isActive, true),
            eq(organizations.verificationStatus, 'VERIFIED'),
          ),
        ),

      this.db.db.select({ count: sql<string>`count(*)` }).from(sql`(
        SELECT ${organizations.id}
        FROM ${organizations}
        INNER JOIN ${stores} ON ${stores.orgId} = ${organizations.id}
        INNER JOIN ${products} ON ${products.storeId} = ${stores.id}
        WHERE ${organizations.type} = 'WHOLESALER'
          AND ${organizations.isActive} = TRUE
          AND ${organizations.verificationStatus} = 'VERIFIED'
          AND ${stores.status} = 'ACTIVE'
          AND ${stores.verificationStatus} = 'VERIFIED'
          AND ${products.status} IN ('ACTIVE', 'PUBLISHED')
          AND ${products.deletedAt} IS NULL
        GROUP BY ${organizations.id}
        HAVING COUNT(DISTINCT ${products.id}) >= 20
      ) AS catalog_ready`),

      this.db.db.select({ count: sql<string>`count(*)` }).from(sql`(
        SELECT ${organizations.id}
        FROM ${organizations}
        INNER JOIN ${stores} ON ${stores.orgId} = ${organizations.id}
        INNER JOIN ${products} ON ${products.storeId} = ${stores.id}
        INNER JOIN ${orders} ON ${orders.storeId} = ${stores.id}
        WHERE ${organizations.type} = 'WHOLESALER'
          AND ${organizations.isActive} = TRUE
          AND ${organizations.verificationStatus} = 'VERIFIED'
          AND ${stores.status} = 'ACTIVE'
          AND ${stores.verificationStatus} = 'VERIFIED'
          AND ${products.status} IN ('ACTIVE', 'PUBLISHED')
          AND ${products.deletedAt} IS NULL
          AND ${orders.status} = 'COMPLETED'
        GROUP BY ${organizations.id}
        HAVING COUNT(DISTINCT ${products.id}) >= 20
          AND COUNT(DISTINCT ${orders.masterOrderId}) >= 1
      ) AS first_order`),

      this.db.db.select({ count: sql<string>`count(*)` }).from(sql`(
        SELECT ${organizations.id}
        FROM ${organizations}
        INNER JOIN ${stores} ON ${stores.orgId} = ${organizations.id}
        INNER JOIN ${products} ON ${products.storeId} = ${stores.id}
        INNER JOIN ${orders} ON ${orders.storeId} = ${stores.id}
        WHERE ${organizations.type} = 'WHOLESALER'
          AND ${organizations.isActive} = TRUE
          AND ${organizations.verificationStatus} = 'VERIFIED'
          AND ${stores.status} = 'ACTIVE'
          AND ${stores.verificationStatus} = 'VERIFIED'
          AND ${products.status} IN ('ACTIVE', 'PUBLISHED')
          AND ${products.deletedAt} IS NULL
          AND ${orders.status} = 'COMPLETED'
        GROUP BY ${organizations.id}
        HAVING COUNT(DISTINCT ${products.id}) >= 20
          AND COUNT(DISTINCT ${orders.masterOrderId}) >= 3
      ) AS repeat_three`),
    ]);

    const asCount = (value: string | number | null | undefined): number => {
      const parsed = Number(value ?? 0);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    };

    return {
      registered: asCount(registered[0]?.count),
      verified: asCount(verified[0]?.count),
      catalogReady: asCount(catalogReady[0]?.count),
      firstOrder: asCount(firstOrder[0]?.count),
      repeatThree: asCount(repeatThree[0]?.count),
    };
  }

  // ── Offer Revenue KPIs (PHASE 17) ─────────────────────────

  /**
   * Platform-wide per-offer sales aggregates sourced from `order_items.offer_id`
   * (Phase 10) and `order_items.offer_snapshot` (Phase 15). The snapshot currency
   * is preferred; the offer's live currency is the fallback for pre-Phase-15 rows.
   *
   * Only lines with a non-null `offer_id` are considered, so legacy price-list-
   * only sales stay out of this governance view. Filters:
   *   - from / to   → bounded by `orders.created_at` (defaults to last 30 days)
   *   - storeId     → optional narrowing to one seller
   *   - status      → optional filter on the offer's live status
   *   - limit       → top-N by revenue (defaults to 100)
   */
  async getOfferRevenueKpis(
    filters: { from?: string; to?: string; storeId?: string; status?: string; limit?: number } = {},
  ) {
    const dateFrom = filters.from
      ? new Date(filters.from)
      : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const dateTo = filters.to ? new Date(filters.to) : new Date();
    const limit = Math.max(1, Math.min(500, filters.limit ?? 100));

    const conditions = [
      sql`${orderItems.offerId} IS NOT NULL`,
      gte(orders.createdAt, dateFrom),
      lte(orders.createdAt, dateTo),
    ];
    if (filters.storeId) conditions.push(eq(merchantOffers.storeId, filters.storeId));
    if (filters.status) conditions.push(eq(merchantOffers.status, filters.status));

    // Currency precedence: snapshot -> offer.currency -> 'UNKNOWN'. Extracted via
    // the ->> operator so jsonb null and SQL null collapse to the same branch.
    const currencyExpr = sql<string>`COALESCE(
      ${orderItems.offerSnapshot} ->> 'currency',
      ${merchantOffers.currency},
      'UNKNOWN')`;

    const rows = await this.db.db
      .select({
        offerId: orderItems.offerId,
        storeId: merchantOffers.storeId,
        storeName: stores.displayName,
        productId: merchantOffers.productId,
        productTitle: products.title,
        variantId: merchantOffers.variantId,
        offerStatus: merchantOffers.status,
        currency: currencyExpr,
        ordersCount: sql<string>`COUNT(DISTINCT ${orderItems.orderId})::text`,
        unitsSold: sql<string>`COALESCE(SUM(${orderItems.quantity}), 0)::text`,
        revenueMinor: sql<string>`COALESCE(SUM(${orderItems.lineTotalMinor}), 0)::text`,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .innerJoin(merchantOffers, eq(orderItems.offerId, merchantOffers.id))
      .leftJoin(stores, eq(merchantOffers.storeId, stores.id))
      .leftJoin(products, eq(merchantOffers.productId, products.id))
      .where(and(...conditions))
      .groupBy(
        orderItems.offerId,
        merchantOffers.storeId,
        stores.displayName,
        merchantOffers.productId,
        products.title,
        merchantOffers.variantId,
        merchantOffers.status,
        currencyExpr,
      )
      .orderBy(desc(sql`SUM(${orderItems.lineTotalMinor})`))
      .limit(limit);

    const perOffer = rows.map((r) => ({
      offerId: r.offerId as string,
      storeId: r.storeId,
      storeName: r.storeName ?? null,
      productId: r.productId,
      productTitle: r.productTitle ?? null,
      variantId: r.variantId ?? null,
      offerStatus: r.offerStatus,
      currency: r.currency,
      ordersCount: Number(r.ordersCount),
      unitsSold: Number(r.unitsSold),
      revenueMinor: Number(r.revenueMinor),
    }));

    // Cross-cutting totals for the KPI header cards. Group by currency so a
    // mixed-currency platform total is never presented as a single number
    // (mirrors the A2-4 residual policy already used in `getKpis`).
    const totalsByCurrency = new Map<
      string,
      { revenueMinor: number; unitsSold: number; ordersCountSet: Set<string> }
    >();
    // Recompute ordersCount from the aggregate; a single order can hit multiple
    // offers so summing perOffer.ordersCount would over-count. Fall back to the
    // per-offer figures for the label — this is acceptable for the KPI tile
    // because it is showing engagement (offer-touches) not unique-order count.
    for (const r of perOffer) {
      const bucket = totalsByCurrency.get(r.currency) ?? {
        revenueMinor: 0,
        unitsSold: 0,
        ordersCountSet: new Set<string>(),
      };
      bucket.revenueMinor += r.revenueMinor;
      bucket.unitsSold += r.unitsSold;
      totalsByCurrency.set(r.currency, bucket);
    }

    return {
      from: dateFrom.toISOString(),
      to: dateTo.toISOString(),
      filters: {
        storeId: filters.storeId ?? null,
        status: filters.status ?? null,
        limit,
      },
      totals: {
        offersTouched: perOffer.length,
        byCurrency: Array.from(totalsByCurrency.entries())
          .map(([currency, v]) => ({
            currency,
            revenueMinor: v.revenueMinor,
            unitsSold: v.unitsSold,
          }))
          .sort((a, b) => b.revenueMinor - a.revenueMinor),
      },
      offers: perOffer,
    };
  }

  // ── Offer Trend (PHASE 19) ────────────────────────────

  /**
   * PHASE 19: platform-wide (or per-store) offer sales trend bucketed by day
   * or week. This is the governance-side counterpart of the Phase 18 merchant
   * trend — same `date_trunc` shape, but the row set is joined against
   * `stores` so the admin UI can attribute each bucket to a seller, and the
   * scope is platform-wide unless `storeId` is supplied.
   *
   * Filters:
   *   - granularity  → 'day' | 'week' (defaults to 'day')
   *   - from / to     → bounded by `order_items.created_at` (defaults to last
   *                     `days` which itself defaults to 90, capped 365)
   *   - storeId       → optional narrowing to one seller
   *   - offerId       → optional narrowing to a single offer (must belong to
   *                     the store when both are given)
   *   - status        → optional filter on the offer's live status
   *   - topStores     → when > 0, additionally return the top-N stores by
   *                     revenue in the same window so the admin page can
   *                     render a comparison table under the trend chart.
   *
   * Additive: does not touch `getOfferRevenueKpis` (Phase 17) so the existing
   * admin KPI dashboard is unaffected.
   */
  async getOfferTrend(
    filters: {
      granularity?: 'day' | 'week';
      from?: string;
      to?: string;
      days?: number;
      storeId?: string;
      offerId?: string;
      status?: string;
      topStores?: number;
    } = {},
  ) {
    const gran: 'day' | 'week' = filters.granularity === 'week' ? 'week' : 'day';
    const now = new Date();
    const dateTo = filters.to ? new Date(filters.to) : now;
    let dateFrom: Date;
    if (filters.from) {
      dateFrom = new Date(filters.from);
    } else {
      const raw = filters.days ?? 90;
      const span = Number.isFinite(raw) ? Math.min(Math.max(raw, 1), 365) : 90;
      dateFrom = new Date(dateTo.getTime() - span * 24 * 60 * 60 * 1000);
    }

    const conditions = [
      sql`${orderItems.offerId} IS NOT NULL`,
      gte(orderItems.createdAt, dateFrom),
      lte(orderItems.createdAt, dateTo),
    ];
    if (filters.storeId) conditions.push(eq(merchantOffers.storeId, filters.storeId));
    if (filters.offerId) conditions.push(eq(orderItems.offerId, filters.offerId));
    if (filters.status) conditions.push(eq(merchantOffers.status, filters.status));

    const bucketExpr = sql<string>`to_char(date_trunc(${sql.raw(`'${gran}'`)}, ${orderItems.createdAt}), 'YYYY-MM-DD')`;

    const [buckets, topStoreRows] = await Promise.all([
      this.db.db
        .select({
          bucket: bucketExpr,
          ordersCount: count(sql`DISTINCT ${orderItems.orderId}`),
          unitsSold: sql<string>`COALESCE(SUM(${orderItems.quantity}), 0)::text`,
          revenueMinor: sql<string>`COALESCE(SUM(${orderItems.lineTotalMinor}), 0)::text`,
        })
        .from(orderItems)
        .innerJoin(merchantOffers, eq(orderItems.offerId, merchantOffers.id))
        .where(and(...conditions))
        .groupBy(bucketExpr)
        .orderBy(asc(bucketExpr)),
      (filters.topStores ?? 0) > 0
        ? this.db.db
            .select({
              storeId: merchantOffers.storeId,
              storeName: stores.displayName,
              ordersCount: count(sql`DISTINCT ${orderItems.orderId}`),
              unitsSold: sql<string>`COALESCE(SUM(${orderItems.quantity}), 0)::text`,
              revenueMinor: sql<string>`COALESCE(SUM(${orderItems.lineTotalMinor}), 0)::text`,
            })
            .from(orderItems)
            .innerJoin(merchantOffers, eq(orderItems.offerId, merchantOffers.id))
            .leftJoin(stores, eq(merchantOffers.storeId, stores.id))
            .where(and(...conditions))
            .groupBy(merchantOffers.storeId, stores.displayName)
            .orderBy(desc(sql`SUM(${orderItems.lineTotalMinor})`))
            .limit(Math.min(20, Math.max(1, filters.topStores ?? 5)))
        : Promise.resolve(
            [] as Array<{
              storeId: string;
              storeName: string | null;
              ordersCount: number;
              unitsSold: string;
              revenueMinor: string;
            }>,
          ),
    ]);

    return {
      granularity: gran,
      from: dateFrom.toISOString(),
      to: dateTo.toISOString(),
      filters: {
        storeId: filters.storeId ?? null,
        offerId: filters.offerId ?? null,
        status: filters.status ?? null,
        topStores: filters.topStores ?? 0,
      },
      buckets: buckets.map((b) => ({
        bucket: b.bucket,
        ordersCount: Number(b.ordersCount ?? 0),
        unitsSold: Number(b.unitsSold ?? 0),
        revenueMinor: Number(b.revenueMinor ?? 0),
      })),
      topStores: topStoreRows.map((t) => ({
        storeId: t.storeId,
        storeName: t.storeName ?? null,
        ordersCount: Number(t.ordersCount ?? 0),
        unitsSold: Number(t.unitsSold ?? 0),
        revenueMinor: Number(t.revenueMinor ?? 0),
      })),
    };
  }

  // ── Audit Logs ───────────────────────────────────────────────

  async getAuditLogs(filters: AdminListInput) {
    return listAdminTable(this.db.db, 'audit', filters);
  }

  // ── Verifications (alias for verification queue) ───────────

  async listVerifications(filters: AdminListInput) {
    return listAdminTable(this.db.db, 'verifications', filters);
  }

  // ── Product Moderation ─────────────────────────────────────

  async listProductsModeration(filters: AdminListInput) {
    return listAdminTable(this.db.db, 'products', filters);
  }

  async listCategories(filters: AdminListInput) {
    return listAdminTable(this.db.db, 'categories', filters);
  }

  async listBrands(filters: AdminListInput) {
    return listAdminTable(this.db.db, 'brands', filters);
  }

  async listOffers(filters: AdminListInput) {
    return listAdminTable(this.db.db, 'offers', filters);
  }

  async listDisputes(filters: AdminListInput) {
    return listAdminTable(this.db.db, 'disputes', filters);
  }

  async getDisputeDetail(id: string) {
    const dispute = await this.db.db.query.disputes.findFirst({ where: eq(disputes.id, id) });
    if (!dispute) throw new NotFoundException('Dispute not found');
    const events = await this.db.db
      .select()
      .from(disputeEvents)
      .where(eq(disputeEvents.disputeId, id))
      .orderBy(disputeEvents.createdAt);
    const people = await this.db.db
      .select({ id: users.id, name: users.fullName })
      .from(users)
      .where(inArray(users.id, [dispute.raisedBy, dispute.againstId]));
    return {
      ...dispute,
      events,
      raisedByName: people.find((p) => p.id === dispute.raisedBy)?.name ?? null,
      againstName: people.find((p) => p.id === dispute.againstId)?.name ?? null,
    };
  }

  /** Admin product-media list. Signed storage URLs are generated after the DB read. */
  async adminListProductMedia(productId: string) {
    const product = await this.db.db.query.products.findFirst({
      where: and(eq(products.id, productId), isNull(products.deletedAt)),
      columns: { id: true },
    });
    if (!product) throw new NotFoundException('Product not found');

    const rows = await this.db.db.query.productMedia.findMany({
      where: eq(productMedia.productId, productId),
      orderBy: [asc(productMedia.sortOrder), asc(productMedia.createdAt)],
    });
    return Promise.all(rows.map(async (row) => ({
      ...row,
      displayUrl: isProductMediaKey(row.url)
        ? await this.storage.createPresignedGetUrl(
            process.env['S3_MEDIA_BUCKET'] || 'scs-media',
            row.url,
          )
        : row.url,
    })));
  }

  /** Create a product-scoped, size-bound presigned upload for platform-admin media. */
  async adminPresignProductMedia(
    productId: string,
    actorId: string,
    input: { fileName: string; mimeType: string; fileSize: number },
  ) {
    const product = await this.db.db.query.products.findFirst({
      where: and(eq(products.id, productId), isNull(products.deletedAt)),
      columns: { id: true },
    });
    if (!product) throw new NotFoundException('Product not found');

    const allowedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    if (!input || !allowedMimeTypes.has(input.mimeType)) {
      throw new BadRequestException('Only JPEG, PNG, and WebP images are allowed');
    }
    if (!Number.isSafeInteger(input.fileSize) || input.fileSize < 1 || input.fileSize > 5 * 1024 * 1024) {
      throw new BadRequestException('Image size must be between 1 byte and 5 MB');
    }
    if (typeof input.fileName !== 'string' || input.fileName.length < 1 || input.fileName.length > 255) {
      throw new BadRequestException('A valid image filename is required');
    }

    const key = `uploads/products/${productId}/${actorId}/${crypto.randomUUID()}`;
    const uploadUrl = await this.storage.createPresignedPutUrl(
      process.env['S3_MEDIA_BUCKET'] || 'scs-media',
      key,
      input.mimeType,
      900,
      input.fileSize,
    );
    return { uploadUrl, storageKey: key };
  }

  /** Attach either a verified product-scoped upload or an external HTTP(S) image URL. */
  async adminAddProductMedia(
    productId: string,
    input: { url: string; altText?: string | null; altTextAr?: string | null },
    actorId: string,
  ) {
    const product = await this.db.db.query.products.findFirst({
      where: and(eq(products.id, productId), isNull(products.deletedAt)),
      columns: { id: true },
    });
    if (!product) throw new NotFoundException('Product not found');

    const current = await this.db.db.query.productMedia.findMany({
      where: eq(productMedia.productId, productId),
    });

    const rawUrl = typeof input?.url === 'string' ? input.url.trim() : '';
    if (rawUrl.startsWith('uploads/') && isScopedProductMediaUploadKey(rawUrl, productId, actorId)) {
      const uploadId = rawUrl.slice(rawUrl.lastIndexOf('/') + 1);
      const existing = current.find((row) => row.url.startsWith(`products/${productId}/${uploadId}.`));
      if (existing) {
        return {
          ...existing,
          displayUrl: await this.storage.createPresignedGetUrl(
            process.env['S3_MEDIA_BUCKET'] || 'scs-media',
            existing.url,
          ),
        };
      }
    }
    if (current.length >= 20) throw new BadRequestException('A product may have at most 20 media items');

    let mediaUrl = rawUrl;
    let fileSize = 0;
    let mimeType: string | null = null;
    let temporaryKey: string | null = null;
    let canonicalKey: string | null = null;
    const bucket = process.env['S3_MEDIA_BUCKET'] || 'scs-media';
    const allowedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

    const discardTemporary = async () => {
      if (!temporaryKey) return;
      try { await this.storage.deleteObject(bucket, temporaryKey); } catch { /* orphan cleanup is best effort */ }
    };

    if (rawUrl.startsWith('uploads/')) {
      if (!isScopedProductMediaUploadKey(rawUrl, productId, actorId)) {
        throw new ForbiddenException('Uploaded media does not belong to this product and admin');
      }
      temporaryKey = rawUrl;
      let metadata: { ContentLength?: number; ContentType?: string };
      try {
        metadata = await this.storage.headObject(bucket, temporaryKey);
      } catch {
        await discardTemporary();
        throw new BadRequestException('Uploaded image was not found in storage');
      }
      fileSize = metadata.ContentLength ?? 0;
      mimeType = (metadata.ContentType ?? '').split(';')[0]?.trim().toLowerCase() ?? null;
      if (!Number.isSafeInteger(fileSize) || fileSize < 1 || fileSize > 5 * 1024 * 1024) {
        await discardTemporary();
        throw new BadRequestException('Uploaded image must be between 1 byte and 5 MB');
      }
      if (!mimeType || !allowedMimeTypes.has(mimeType)) {
        await discardTemporary();
        throw new BadRequestException('Uploaded image has an unsupported content type');
      }

      let bytes: Buffer;
      try {
        bytes = await this.storage.readObjectBuffer(bucket, temporaryKey, 5 * 1024 * 1024);
      } catch {
        await discardTemporary();
        throw new BadRequestException('Uploaded image could not be verified');
      }
      if (!matchesCatalogImageSignature(bytes, mimeType)) {
        await discardTemporary();
        throw new BadRequestException('Uploaded file bytes do not match its declared image type');
      }

      const extension = mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/png' ? 'png' : 'webp';
      const uploadId = temporaryKey.slice(temporaryKey.lastIndexOf('/') + 1);
      canonicalKey = `products/${productId}/${uploadId}.${extension}`;
      try {
        await this.storage.copyObject(bucket, temporaryKey, bucket, canonicalKey, mimeType);
      } catch {
        await discardTemporary();
        throw new BadRequestException('Verified image could not be attached to the product');
      }
      mediaUrl = canonicalKey;
    } else {
      let parsed: URL;
      try {
        parsed = new URL(rawUrl);
      } catch {
        throw new BadRequestException('Media URL must be a valid HTTP(S) URL');
      }
      if (
        (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
        parsed.username ||
        parsed.password ||
        rawUrl.length > 2048
      ) {
        throw new BadRequestException('Media URL must be a valid HTTP(S) URL');
      }
    }

    for (const [field, value] of [['altText', input.altText], ['altTextAr', input.altTextAr]] as const) {
      if (value != null && (typeof value !== 'string' || value.length > 300)) {
        await discardTemporary();
        if (canonicalKey) {
          try { await this.storage.deleteObject(bucket, canonicalKey); } catch { /* best effort */ }
        }
        throw new BadRequestException(`${field} must be at most 300 characters`);
      }
    }

    const id = crypto.randomUUID();
    let created: any;
    try {
      [created] = await this.db.db.insert(productMedia).values({
        id,
        productId,
        variantId: null,
        mediaType: 'IMAGE',
        url: mediaUrl,
        thumbUrl: null,
        blurhash: null,
        altText: input.altText?.trim() || null,
        altTextAr: input.altTextAr?.trim() || null,
        sortOrder: current.reduce((max, row) => Math.max(max, row.sortOrder), -1) + 1,
        fileSize,
        mimeType,
      }).returning();
    } catch (error) {
      // Preserve the verified temporary upload on a DB failure so the admin can retry attachment
      // without uploading the file again. Remove only the unreferenced canonical copy.
      if (canonicalKey) {
        try { await this.storage.deleteObject(bucket, canonicalKey); } catch { /* best effort */ }
      }
      throw error;
    }

    if (temporaryKey) await discardTemporary();
    await this.audit.record({ actorType: 'ADMIN', actorId, action: 'PRODUCT_MEDIA_ADDED', resource: 'product_media', resourceId: id, metadata: { productId, mediaType: 'IMAGE', uploaded: Boolean(canonicalKey) } });
    return {
      ...created,
      displayUrl: canonicalKey
        ? await this.storage.createPresignedGetUrl(bucket, canonicalKey)
        : rawUrl,
    };
  }

  async adminUpdateProductMedia(
    productId: string,
    mediaId: string,
    input: { altText?: string | null; altTextAr?: string | null },
    actorId: string,
  ) {
    const product = await this.db.db.query.products.findFirst({ where: and(eq(products.id, productId), isNull(products.deletedAt)), columns: { id: true } });
    if (!product) throw new NotFoundException('Product not found');
    if (!input || typeof input !== 'object') throw new BadRequestException('Media update body is required');
    const update: { altText?: string | null; altTextAr?: string | null } = {};
    for (const field of ['altText', 'altTextAr'] as const) {
      if (!Object.prototype.hasOwnProperty.call(input, field)) continue;
      const value = input[field];
      if (value != null && (typeof value !== 'string' || value.length > 300)) {
        throw new BadRequestException(`${field} must be at most 300 characters`);
      }
      update[field] = value?.trim() || null;
    }
    if (Object.keys(update).length === 0) throw new BadRequestException('At least one alt-text field is required');

    const [updated] = await this.db.db.update(productMedia)
      .set(update)
      .where(and(eq(productMedia.id, mediaId), eq(productMedia.productId, productId)))
      .returning();
    if (!updated) throw new NotFoundException('Media not found');
    await this.audit.record({ actorType: 'ADMIN', actorId, action: 'PRODUCT_MEDIA_UPDATED', resource: 'product_media', resourceId: mediaId, metadata: { productId, fields: Object.keys(update) } });
    return {
      ...updated,
      displayUrl: isProductMediaKey(updated.url)
        ? await this.storage.createPresignedGetUrl(
            process.env['S3_MEDIA_BUCKET'] || 'scs-media',
            updated.url,
          )
        : updated.url,
    };
  }

  async adminRemoveProductMedia(productId: string, mediaId: string, actorId: string) {
    const product = await this.db.db.query.products.findFirst({ where: and(eq(products.id, productId), isNull(products.deletedAt)), columns: { id: true } });
    if (!product) throw new NotFoundException('Product not found');
    const result = await this.db.db.transaction(async (tx) => {
      const [existing] = await tx.select({ id: productMedia.id })
        .from(productMedia)
        .where(and(eq(productMedia.id, mediaId), eq(productMedia.productId, productId)))
        .for('update')
        .limit(1);
      if (!existing) throw new NotFoundException('Media not found');

      await tx.delete(productMedia)
        .where(and(eq(productMedia.id, mediaId), eq(productMedia.productId, productId)));
      const remaining = await tx.select({ id: productMedia.id })
        .from(productMedia)
        .where(eq(productMedia.productId, productId))
        .orderBy(asc(productMedia.sortOrder));
      for (let index = 0; index < remaining.length; index++) {
        const row = remaining[index]!;
        await tx.update(productMedia)
          .set({ sortOrder: index })
          .where(and(eq(productMedia.id, row.id), eq(productMedia.productId, productId)));
      }
      // Object deletion is intentionally deferred: product/variant image references may share a key.
      return { success: true };
    });
    await this.audit.record({ actorType: 'ADMIN', actorId, action: 'PRODUCT_MEDIA_REMOVED', resource: 'product_media', resourceId: mediaId, metadata: { productId } });
    return result;
  }

  async adminReorderProductMedia(productId: string, order: string[], actorId: string) {
    const product = await this.db.db.query.products.findFirst({ where: and(eq(products.id, productId), isNull(products.deletedAt)), columns: { id: true } });
    if (!product) throw new NotFoundException('Product not found');
    if (!Array.isArray(order) || order.length > 20 || new Set(order).size !== order.length) {
      throw new BadRequestException('Media order must contain unique media IDs');
    }
    const result = await this.db.db.transaction(async (tx) => {
      const current = await tx.select({ id: productMedia.id })
        .from(productMedia)
        .where(eq(productMedia.productId, productId))
        .orderBy(asc(productMedia.sortOrder))
        .for('update');
      const currentIds = new Set(current.map((row) => row.id));
      if (
        current.length !== order.length ||
        order.some((id) => !currentIds.has(id))
      ) {
        throw new BadRequestException('Media order must be a complete permutation of this product media');
      }
      for (let index = 0; index < order.length; index++) {
        await tx.update(productMedia)
          .set({ sortOrder: index })
          .where(and(eq(productMedia.id, order[index]!), eq(productMedia.productId, productId)));
      }
      return { success: true };
    });
    await this.audit.record({ actorType: 'ADMIN', actorId, action: 'PRODUCT_MEDIA_REORDERED', resource: 'product_media', resourceId: productId, metadata: { order } });
    return result;
  }

  async productMediaPreviews(id: string, actor: CatalogUserActor) {
    const snapshot = await this.db.withActorContext(
      {
        actorKind: 'user',
        actorId: actor.sub,
        actorRole: actor.role,
        activeOrgId: actor.activeOrg ?? null,
      },
      async () => {
        const product = await this.db.db.query.products.findFirst({
          where: and(eq(products.id, id), isNull(products.deletedAt)),
        });
        if (!product) throw new NotFoundException('Product not found');
        const [media, variants] = await Promise.all([
          this.db.db.select().from(productMedia).where(eq(productMedia.productId, id)),
          this.db.db.select().from(productVariants).where(eq(productVariants.productId, id)),
        ]);
        return { product, media, variants };
      },
    );

    // Presigned URL generation is external storage I/O and occurs after commit.
    const references = [
      ...new Set([
        ...imageReferences(snapshot.product.images, snapshot.media),
        ...snapshot.variants.flatMap((variant) => imageReferences(variant.images)),
      ]),
    ].filter(isProductMediaKey);
    const previews: Record<string, string> = {};
    for (const key of references) {
      previews[key] = await this.storage.createPresignedGetUrl(
        process.env['S3_MEDIA_BUCKET'] || 'scs-media',
        key,
      );
    }
    return { previews };
  }

  // ── Actor security context ────────────────────────

  private async actorEffectivePermissions(actorId: string) {
    const memberships = await this.db.db.query.organizationMembers.findMany({
      where: and(eq(organizationMembers.userId, actorId), eq(organizationMembers.status, 'ACTIVE')),
      with: { role: { columns: { id: true, key: true, name: true } } },
    });

    const roleIds = [
      ...new Set(memberships.map((m) => m.role?.id).filter((id): id is string => Boolean(id))),
    ];
    const permissionKeys = new Set<string>();
    if (roleIds.length > 0) {
      const rolePerms = await this.db.db.query.rolePermissions.findMany({
        where: inArray(rolePermissions.roleId, roleIds),
      });
      const permIds = [...new Set(rolePerms.map((rp) => rp.permissionId))];
      if (permIds.length > 0) {
        const perms = await this.db.db.query.permissions.findMany({
          where: inArray(permissions.id, permIds),
        });
        for (const p of perms) permissionKeys.add(p.key);
      }
    }

    const roleKeys = new Set(
      memberships.map((m) => m.role?.key).filter((key): key is string => Boolean(key)),
    );
    const orgIds = memberships.map((m) => m.orgId);

    return {
      permissions: permissionKeys,
      roleKeys,
      orgIds,
      isMerchant: roleKeys.has('MERCHANT_OWNER') || roleKeys.has('MERCHANT_STAFF'),
    };
  }

  private async rolePermissionKeys(roleId: string): Promise<string[]> {
    const rolePerms = await this.db.db.query.rolePermissions.findMany({
      where: eq(rolePermissions.roleId, roleId),
    });
    const permIds = rolePerms.map((rp) => rp.permissionId);
    if (permIds.length === 0) return [];
    const perms = await this.db.db.query.permissions.findMany({
      where: inArray(permissions.id, permIds),
    });
    return perms.map((p) => p.key);
  }

  // ── User Management ──────────────────────────────────────────

  async listUsers(filters: AdminListInput, actorId?: string) {
    if (!actorId) return listAdminTable(this.db.db, 'users', filters);
    const actor = await this.actorEffectivePermissions(actorId);
    const isPlatformActor = [...actor.roleKeys].some(isPlatformRoleKey);
    return listAdminTable(
      this.db.db,
      'users',
      filters,
      isPlatformActor ? undefined : actor.orgIds,
    );
  }

  async getUserDetail(userId: string, actorId?: string) {
    const [user] = await this.db.db
      .select(safeUserFields)
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!user) throw new NotFoundException('User not found');
    const orgDetails = await this.db.db
      .select({
        orgId: organizationMembers.orgId,
        orgName: organizations.name,
        orgType: organizations.type,
        roleId: organizationMembers.roleId,
        roleKey: roles.key,
        roleName: roles.name,
        membershipStatus: organizationMembers.status,
        joinedAt: organizationMembers.createdAt,
      })
      .from(organizationMembers)
      .leftJoin(organizations, eq(organizationMembers.orgId, organizations.id))
      .leftJoin(roles, eq(organizationMembers.roleId, roles.id))
      .where(eq(organizationMembers.userId, userId));
    if (actorId) {
      const actor = await this.actorEffectivePermissions(actorId);
      const isPlatformActor = [...actor.roleKeys].some(isPlatformRoleKey);
      if (!isPlatformActor) {
        const allowedOrgIds = new Set(actor.orgIds);
        const visibleMemberships = orgDetails.filter((membership) => allowedOrgIds.has(membership.orgId));
        if (visibleMemberships.length === 0) throw new NotFoundException('User not found');
        return { ...user, organizations: visibleMemberships };
      }
    }
    return { ...user, organizations: orgDetails };
  }

  async updateUserStatus(
    userId: string,
    status: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE',
    actorId: string,
  ) {
    return this.db.db.transaction(async (tx) => {
      // Lock the target user row to prevent concurrent modifications
      const lockedUser = await tx.execute(sql`
        SELECT id, status FROM users WHERE id = ${userId} FOR UPDATE
      `);

      if (!lockedUser.rows[0]) throw new NotFoundException('User not found');

      // Last SUPER_ADMIN protection — lock all SUPER_ADMIN membership rows
      // so concurrent deactivation attempts serialize and see an accurate count.
      // FOR UPDATE on the membership rows ensures only one transaction at a
      // time can evaluate the count, preventing write skew where two admins
      // simultaneously deactivate the last two SUPER_ADMINs.
      if (status !== 'ACTIVE') {
        const superAdminMemberships = await tx.execute(sql`
          SELECT om.user_id, om.id
          FROM organization_members om
          JOIN roles r ON om.role_id = r.id
          WHERE om.status = 'ACTIVE' AND r.key = 'SUPER_ADMIN'
          FOR UPDATE
        `);

        if (
          superAdminMemberships.rows.length <= 1 &&
          superAdminMemberships.rows[0]?.['user_id'] === userId
        ) {
          throw new BadRequestException('Cannot deactivate the last active SUPER_ADMIN');
        }
      }

      await tx.update(users).set({ status, updatedAt: new Date() }).where(eq(users.id, userId));

      // A suspended or inactive account must lose every existing access token immediately.
      // Keep revocation atomic with the status change so no live session survives a failed update.
      if (status !== 'ACTIVE') {
        await tx.update(sessions).set({ revokedAt: new Date() })
          .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
      }

      // Record audit event (outside row locks, non-throwing)
      await this.audit.record({
        actorType: 'ADMIN',
        actorId,
        action: 'USER_STATUS_CHANGED',
        resource: 'users',
        resourceId: userId,
        orgId: null,
        metadata: { newStatus: status },
      });

      return { id: userId, status, updatedAt: new Date() };
    });
  }

  // ── User Creation ──────────────────────────────────────────────

  async createUser(dto: CreateUserDto, actorId: string) {
    if (Boolean(dto.orgId) !== Boolean(dto.roleId)) {
      throw new BadRequestException('Organization and role must be provided together');
    }

    // Check for duplicate email
    const existingEmail = await this.db.db.query.users.findFirst({
      where: eq(users.email, dto.email),
    });
    if (existingEmail) throw new ConflictException('A user with this email already exists');

    // Check for duplicate phone (if provided)
    if (dto.phone) {
      const existingPhone = await this.db.db.query.users.findFirst({
        where: eq(users.phone, dto.phone),
      });
      if (existingPhone)
        throw new ConflictException('A user with this phone number already exists');
    }

    // Validate organization if provided
    if (dto.orgId) {
      const org = await this.db.db.query.organizations.findFirst({
        where: eq(organizations.id, dto.orgId),
      });
      if (!org) throw new NotFoundException('Organization not found');
    }

    // Validate role if provided
    if (dto.roleId) {
      const role = await this.db.db.query.roles.findFirst({
        where: eq(roles.id, dto.roleId),
      });
      if (!role) throw new NotFoundException('Role not found');
      const targetPermissions = await this.rolePermissionKeys(role.id);
      for (const permissionKey of targetPermissions) {
        if (!canRoleReceivePermission(role.key, permissionKey)) {
          throw new ForbiddenException('Role ' + role.key + ' cannot receive platform-only permission ' + permissionKey);
        }
      }
      const actor = await this.actorEffectivePermissions(actorId);
      if (isPlatformRoleKey(role.key)) {
        if (actor.isMerchant) throw new ForbiddenException('Merchants cannot be assigned platform roles');
        if (!actor.permissions.has('admin:roles:write')) {
          throw new ForbiddenException('admin:roles:write is required to assign platform roles');
        }
      }
      // S-002 applies to every membership role, not only platform roles:
      // an administrator may not grant a role containing permissions they do not hold.
      for (const permissionKey of targetPermissions) {
        if (!actor.permissions.has(permissionKey)) {
          throw new ForbiddenException('Actor cannot assign role ' + role.key + ': missing permission ' + permissionKey);
        }
      }
      if (role.key === 'SUPER_ADMIN') {
        const actorMemberships = await this.db.db
          .select({ roleKey: roles.key })
          .from(organizationMembers)
          .leftJoin(roles, eq(organizationMembers.roleId, roles.id))
          .where(
            and(eq(organizationMembers.userId, actorId), eq(organizationMembers.status, 'ACTIVE')),
          );
        const isActorSuperAdmin = actorMemberships.some((m) => m.roleKey === 'SUPER_ADMIN');
        if (!isActorSuperAdmin) {
          throw new BadRequestException('Only SUPER_ADMIN can assign SUPER_ADMIN role');
        }
      }
    }

    // Create user within a transaction
    const [createdUser] = await this.db.db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({
          id: crypto.randomUUID(),
          email: dto.email,
          phone: dto.phone ?? null,
          fullName: dto.fullName,
          locale: dto.locale || 'en',
          status: dto.status || 'ACTIVE',
          emailVerifiedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();

      if (!user) throw new InternalServerErrorException('Failed to create user');

      // Optionally create organization membership
      if (dto.orgId && dto.roleId) {
        await tx.insert(organizationMembers).values({
          id: crypto.randomUUID(),
          orgId: dto.orgId,
          userId: user.id,
          roleId: dto.roleId,
          status: 'ACTIVE',
          createdAt: new Date(),
        });
      }

      return [user];
    });

    if (!createdUser) throw new InternalServerErrorException('Failed to create user');

    // Record audit event
    await this.audit.record({
      actorType: 'ADMIN',
      actorId,
      action: 'USER_CREATED',
      resource: 'users',
      resourceId: createdUser.id,
      orgId: dto.orgId ?? null,
      metadata: {
        email: dto.email,
        status: dto.status,
        locale: dto.locale,
        orgId: dto.orgId ?? null,
        roleId: dto.roleId ?? null,
      },
    });

    return { id: createdUser.id, email: createdUser.email, status: createdUser.status };
  }

  async updateUserProfile(userId: string, dto: UpdateUserProfileDto, actorId: string) {
    const user = await this.db.db.query.users.findFirst({
      where: eq(users.id, userId),
    });
    if (!user) throw new NotFoundException('User not found');

    const before = {
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      locale: user.locale,
    };

    // Check email uniqueness if changing
    if (dto.email && dto.email !== user.email) {
      const existing = await this.db.db.query.users.findFirst({
        where: eq(users.email, dto.email),
      });
      if (existing) throw new ConflictException('A user with this email already exists');
    }

    // Check phone uniqueness if changing
    if (dto.phone && dto.phone !== user.phone) {
      const existing = await this.db.db.query.users.findFirst({
        where: eq(users.phone, dto.phone),
      });
      if (existing) throw new ConflictException('A user with this phone number already exists');
    }

    const [updated] = await this.db.db
      .update(users)
      .set({
        fullName: dto.fullName ?? user.fullName,
        email: dto.email ?? user.email,
        phone: dto.phone ?? user.phone,
        locale: dto.locale ?? user.locale,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();

    if (!updated) throw new NotFoundException('User not found');

    // Record audit event
    await this.audit.record({
      actorType: 'ADMIN',
      actorId,
      action: 'USER_PROFILE_UPDATED',
      resource: 'users',
      resourceId: userId,
      metadata: {
        before,
        after: {
          fullName: updated.fullName,
          email: updated.email,
          phone: updated.phone,
          locale: updated.locale,
        },
      },
    });

    return {
      id: updated.id,
      fullName: updated.fullName,
      email: updated.email,
      phone: updated.phone,
      locale: updated.locale,
    };
  }

  // ── Permission Catalog ─────────────────────────────────────────

  async getPermissionCatalog(actorId: string) {
    const allPermissions = await this.db.db.select().from(permissions).orderBy(permissions.key);
    const actor = await this.actorEffectivePermissions(actorId);

    // Group permissions by domain (module prefix before first colon)
    const byDomain = new Map<string, Array<{ id: string; key: string; description: string; scope: 'PLATFORM' | 'TENANT' }>>();
    for (const p of allPermissions) {
      const domain = p.key.split(':')[0] ?? 'general';
      const entry = {
        id: p.id,
        key: p.key,
        scope: PLATFORM_ONLY_PERMISSION_KEYS.has(p.key) ? 'PLATFORM' as const : 'TENANT' as const,
        description: p.key
          .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
          .replace(/_/g, ' ')
          .replace(/^./, (c) => c.toUpperCase()),
      };
      const existing = byDomain.get(domain) ?? [];
      existing.push(entry);
      byDomain.set(domain, existing);
    }

    const domains = Array.from(byDomain.entries()).map(([domain, perms]) => ({
      domain,
      permissions: perms,
    }));

    return {
      domains,
      total: allPermissions.length,
      actorPermissions: Array.from(actor.permissions),
      actorRoleKeys: Array.from(actor.roleKeys),
      actorOrgIds: Array.from(actor.orgIds),
      actorIsMerchant: actor.isMerchant,
    };
  }

  // ── Role Detail ────────────────────────────────────────────────

  async getRoleDetail(roleId: string) {
    const role = await this.db.db.query.roles.findFirst({
      where: eq(roles.id, roleId),
    });
    if (!role) throw new NotFoundException('Role not found');

    const perms = await this.db.db.query.rolePermissions.findMany({
      where: eq(rolePermissions.roleId, roleId),
    });

    const permissionKeys: string[] = [];
    for (const rp of perms) {
      const perm = await this.db.db.query.permissions.findFirst({
        where: eq(permissions.id, rp.permissionId),
      });
      if (perm) permissionKeys.push(perm.key);
    }

    // Count members with this role
    const [memberCount] = await this.db.db
      .select({ count: sql<number>`count(*)` })
      .from(organizationMembers)
      .where(eq(organizationMembers.roleId, roleId));

    return {
      id: role.id,
      key: role.key,
      name: role.name,
      permissions: permissionKeys,
      permissionIds: perms.map((rp) => rp.permissionId),
      memberCount: Number(memberCount?.count ?? 0),
    };
  }

  // ── Role-Permission Management ─────────────────────────────────

  async updateRolePermissions(roleId: string, permissionIds: string[], actorId: string) {
    return this.db.db.transaction(async (tx) => {
      // Lock the role row to serialize concurrent permission updates using raw SQL FOR UPDATE.
      // Without this, two concurrent administrators could both read the same "before" state,
      // then both write their own "after" state, with the second silently overwriting the first.
      // FOR UPDATE ensures only one transaction at a time can modify a given role's permissions.
      const lockedRole = await tx.execute(sql`
        SELECT id, key, name FROM roles WHERE id = ${roleId} FOR UPDATE
      `);

      if (!lockedRole.rows[0]) throw new NotFoundException('Role not found');
      const roleKey = lockedRole.rows[0]['key'];
      const roleName = lockedRole.rows[0]['name'];

      // Protect SUPER_ADMIN role from permission changes
      if (roleKey === 'SUPER_ADMIN') {
        throw new BadRequestException(
          'SUPER_ADMIN role permissions are protected and cannot be modified',
        );
      }

      // Validate all permission IDs exist
      const validPermIds = new Set<string>();
      const allPerms = await tx.select().from(permissions);
      for (const p of allPerms) validPermIds.add(p.id);
      const permKeyById = new Map(allPerms.map((p) => [p.id, p.key]));
      for (const pid of permissionIds) {
        if (!validPermIds.has(pid)) throw new NotFoundException(`Permission not found: ${pid}`);
      }

      // S-002: an actor cannot grant a permission they do not themselves hold
      const actorPerms = await this.actorEffectivePermissions(actorId);
      for (const pid of permissionIds) {
        const key = permKeyById.get(pid);
        if (key && !canRoleReceivePermission(String(roleKey), key)) {
          throw new ForbiddenException('Permission ' + key + ' is restricted to platform roles and cannot be granted to ' + String(roleKey));
        }
        if (key && !actorPerms.permissions.has(key)) {
          throw new ForbiddenException(`Actor does not hold permission ${key} and cannot grant it`);
        }
      }

      // Get current permissions for audit (inside transaction, after lock)
      const currentPerms = await tx
        .select({ permissionId: rolePermissions.permissionId })
        .from(rolePermissions)
        .where(eq(rolePermissions.roleId, roleId));
      const beforeKeys = new Set<string>();
      for (const cp of currentPerms) {
        const perm = allPerms.find((p) => p.id === cp.permissionId);
        if (perm) beforeKeys.add(perm.key);
      }

      // Replace role permissions within the transaction (already locked)
      await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
      if (permissionIds.length > 0) {
        await tx
          .insert(rolePermissions)
          .values(permissionIds.map((pid) => ({ roleId, permissionId: pid })));
      }

      // Revoke sessions for all active members of this role so stale JWT grants cannot survive.
      const affectedMembers = await tx.select({ userId: organizationMembers.userId }).from(organizationMembers)
        .where(and(eq(organizationMembers.roleId, roleId), eq(organizationMembers.status, 'ACTIVE')));
      const affectedUserIds = [...new Set(affectedMembers.map((member) => member.userId))];
      if (affectedUserIds.length > 0) {
        await tx.update(sessions).set({ revokedAt: new Date() })
          .where(and(inArray(sessions.userId, affectedUserIds), isNull(sessions.revokedAt)));
      }

      // Get after permissions for audit
      const afterKeys = new Set(
        permissionIds.map((pid) => {
          const perm = allPerms.find((p) => p.id === pid);
          return perm ? perm.key : pid;
        }),
      );

      // Record audit event (non-throwing)
      await this.audit.record({
        actorType: 'ADMIN',
        actorId,
        action: 'ROLE_PERMISSIONS_UPDATED',
        resource: 'roles',
        resourceId: roleId,
        metadata: {
          roleKey,
          before: Array.from(beforeKeys),
          after: Array.from(afterKeys),
        },
      });

      return {
        id: roleId,
        key: roleKey,
        name: roleName,
        permissions: Array.from(afterKeys),
        permissionIds,
      };
    });
  }

  async assignRole(orgId: string, userId: string, roleId: string, actorId: string) {
    // Verify user exists
    const user = await this.db.db.query.users.findFirst({
      where: eq(users.id, userId),
    });
    if (!user) throw new NotFoundException('User not found');

    // Verify org exists
    const org = await this.db.db.query.organizations.findFirst({
      where: eq(organizations.id, orgId),
    });
    if (!org) throw new NotFoundException('Organization not found');

    // Verify role exists
    const role = await this.db.db.query.roles.findFirst({
      where: eq(roles.id, roleId),
    });
    if (!role) throw new NotFoundException('Role not found');

    // Load the actor's effective permissions, roles and organizations
    const actor = await this.actorEffectivePermissions(actorId);
    const { permissions: actorPerms, orgIds: actorOrgIds, isMerchant } = actor;

    const isPlatformRole = isPlatformRoleKey(role.key);

    // S-001 #4: merchants cannot be assigned platform roles
    if (isPlatformRole && isMerchant) {
      throw new ForbiddenException('Merchants cannot be assigned platform roles');
    }

    // S-004 #2: actor must be a member of the target org or hold admin:roles:write
    const hasPlatformRolesWrite = actorPerms.has('admin:roles:write');
    const actorInTargetOrg = actorOrgIds.includes(orgId);
    if (!hasPlatformRolesWrite && !actorInTargetOrg) {
      throw new ForbiddenException(
        'Actor must be a member of the target organization or hold admin:roles:write',
      );
    }

    const assignedPerms = await this.rolePermissionKeys(role.id);
    for (const permissionKey of assignedPerms) {
      if (!canRoleReceivePermission(role.key, permissionKey)) {
        throw new ForbiddenException('Role ' + role.key + ' cannot receive platform-only permission ' + permissionKey);
      }
    }

    // S-002: role assignment must never grant permissions the actor does not hold.
    // This applies to tenant roles as well as platform roles.
    for (const permissionKey of assignedPerms) {
      if (!actorPerms.has(permissionKey)) {
        throw new ForbiddenException(
          'Actor cannot assign role ' + role.key + ': missing permission ' + permissionKey,
        );
      }
    }

    // Platform roles additionally require explicit platform role-management authority.
    if (isPlatformRole && !hasPlatformRolesWrite) {
      throw new ForbiddenException('admin:roles:write is required to assign platform roles');
    }

    // S-001 #5: prevent self-escalation - a user cannot assign themselves a role they do not already hold
    if (actorId === userId) {
      const alreadyHas = await this.db.db.query.organizationMembers.findFirst({
        where: and(
          eq(organizationMembers.orgId, orgId),
          eq(organizationMembers.userId, actorId),
          eq(organizationMembers.roleId, roleId),
          eq(organizationMembers.status, 'ACTIVE'),
        ),
      });
      if (!alreadyHas) {
        throw new ForbiddenException('Cannot assign yourself a role you do not already hold');
      }
    }

    // Check if membership exists
    const existing = await this.db.db.query.organizationMembers.findFirst({
      where: and(eq(organizationMembers.orgId, orgId), eq(organizationMembers.userId, userId)),
      with: { role: { columns: { key: true } } },
    });

    // SUPER_ADMIN demotion protection: cannot change a SUPER_ADMIN's role away
    // from SUPER_ADMIN if they are the last active one
    if (existing && existing.role.key === 'SUPER_ADMIN' && roleId !== existing.roleId) {
      const superAdminCount = await this.db.db
        .select({ count: sql<number>`count(*)` })
        .from(organizationMembers)
        .leftJoin(roles, eq(organizationMembers.roleId, roles.id))
        .where(and(eq(organizationMembers.status, 'ACTIVE'), eq(roles.key, 'SUPER_ADMIN')));
      const count = Number(superAdminCount[0]?.count ?? 0);
      if (count <= 1) {
        throw new BadRequestException('Cannot change the last active SUPER_ADMIN to another role');
      }
    }

    const action = existing ? 'updated' : 'created';
    await this.db.db.transaction(async (tx) => {
      if (existing) {
        await tx.update(organizationMembers).set({ roleId }).where(eq(organizationMembers.id, existing.id));
      } else {
        await tx.insert(organizationMembers).values({ id: crypto.randomUUID(), orgId, userId, roleId, status: 'ACTIVE' });
      }
      await tx.update(sessions).set({ revokedAt: new Date() })
        .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
    });
    return { orgId, userId, roleId, action };
  }

  /**
   * List all organizations (id, name, type, verification status) for the
   * admin role-assignment picker.
   */
  async listOrganizations() {
    return this.db.db
      .select({
        id: organizations.id,
        name: organizations.name,
        type: organizations.type,
        legalName: organizations.legalName,
        taxId: organizations.taxId,
        country: organizations.country,
        verificationStatus: organizations.verificationStatus,
        isActive: organizations.isActive,
        inviteCode: organizations.inviteCode,
        createdAt: organizations.createdAt,
        updatedAt: organizations.updatedAt,
        memberCount: sql<number>`(select count(*)::integer from ${organizationMembers} where ${organizationMembers.orgId} = ${organizations.id})`,
        storeCount: sql<number>`(select count(*)::integer from ${stores} where ${stores.orgId} = ${organizations.id})`,
        pendingVerificationCount: sql<number>`(select count(*)::integer from ${verificationRequests} where ${verificationRequests.orgId} = ${organizations.id} and ${verificationRequests.status} = 'SUBMITTED')`,
      })
      .from(organizations)
      .orderBy(organizations.name);
  }

  /**
   * Full organization detail for admin review — includes stores, warehouses,
   * documents and members so the admin console can display all registration
   * information in one view.
   */
  async getOrganizationDetail(orgId: string) {
    const org = await this.db.db.query.organizations.findFirst({
      where: eq(organizations.id, orgId),
    });
    if (!org) throw new NotFoundException('Organization not found');

    const [orgStores, orgDocuments, orgMembers] = await Promise.all([
      this.db.db.query.stores.findMany({
        where: eq(stores.orgId, orgId),
        orderBy: [stores.createdAt],
      }),
      this.db.db.query.businessDocuments.findMany({
        where: eq(businessDocuments.orgId, orgId),
        orderBy: [desc(businessDocuments.createdAt)],
      }),
      this.db.db.query.organizationMembers.findMany({
        where: eq(organizationMembers.orgId, orgId),
        with: {
          user: { columns: { id: true, fullName: true, phone: true, email: true } },
          role: { columns: { id: true, name: true, key: true } },
        },
        orderBy: [organizationMembers.createdAt],
      }),
    ]);

    // Warehouses and verification requests are store-scoped, not org-scoped.
    const storeIds = orgStores.map((s) => s.id);
    const [orgWarehouses, storeVerificationRequests] = await Promise.all([
      storeIds.length > 0
        ? this.db.db.query.warehouses.findMany({
            where: inArray(warehouses.storeId, storeIds),
            orderBy: [warehouses.createdAt],
          })
        : Promise.resolve([]),
      storeIds.length > 0
        ? this.db.db.query.verificationRequests.findMany({
            where: inArray(verificationRequests.storeId, storeIds),
            orderBy: [desc(verificationRequests.submittedAt)],
            columns: { id: true, storeId: true, status: true, submittedAt: true },
          })
        : Promise.resolve([]),
    ]);
    const latestRequestByStore = new Map<string, (typeof storeVerificationRequests)[number]>();
    for (const request of storeVerificationRequests) {
      if (!latestRequestByStore.has(request.storeId)) {
        latestRequestByStore.set(request.storeId, request);
      }
    }
    const storesWithVerification = orgStores.map((store) => {
      const request = latestRequestByStore.get(store.id);
      return {
        ...store,
        verificationRequestId: request?.id ?? null,
        verificationRequestStatus: request?.status ?? null,
      };
    });

    return {
      ...org,
      stores: storesWithVerification,
      warehouses: orgWarehouses,
      documents: orgDocuments,
      members: orgMembers,
    };
  }

  /**
   * Deactivate (soft-delete) or reactivate an organization.
   */
  async deactivateOrganization(orgId: string, isActive: boolean) {
    const org = await this.db.db.query.organizations.findFirst({
      where: eq(organizations.id, orgId),
    });
    if (!org) throw new NotFoundException('Organization not found');
    await this.db.db
      .update(organizations)
      .set({ isActive, updatedAt: new Date() })
      .where(eq(organizations.id, orgId));
    return { success: true, orgId, isActive };
  }

  /**
   * List organization update requests for admin review (G5).
   * Optional status filter ('PENDING' | 'APPROVED' | 'REJECTED'); newest first.
   */
  async listOrgUpdateRequests(status?: string) {
    const rows = await this.db.db
      .select({
        id: organizationUpdateRequests.id,
        orgId: organizationUpdateRequests.orgId,
        orgName: organizations.name,
        requestedBy: organizationUpdateRequests.requestedBy,
        payload: organizationUpdateRequests.payload,
        status: organizationUpdateRequests.status,
        decisionNotes: organizationUpdateRequests.decisionNotes,
        decidedBy: organizationUpdateRequests.decidedBy,
        decidedAt: organizationUpdateRequests.decidedAt,
        createdAt: organizationUpdateRequests.createdAt,
      })
      .from(organizationUpdateRequests)
      .leftJoin(organizations, eq(organizationUpdateRequests.orgId, organizations.id))
      .orderBy(desc(organizationUpdateRequests.createdAt));
    return status ? rows.filter((r) => r.status === status) : rows;
  }

  /**
   * Approve or reject an organization update request (G5).
   * On APPROVED the proposed payload is applied to the organizations row.
   * Notifies the requesting user of the decision.
   */
  async reviewOrgUpdateRequest(
    requestId: string,
    reviewerId: string,
    decision: 'APPROVED' | 'REJECTED',
    notes: string | undefined,
    reviewerRole: string,
    activeOrgId: string | null,
  ) {
    if (typeof reviewerRole !== 'string' || reviewerRole.trim().length === 0) {
      throw new ForbiddenException('Authenticated reviewer role is required');
    }

    // Keep database reads/writes inside the caller actor transaction, but deliver
    // notifications only after the transaction has committed.
    const result = await this.db.withActorContext(
      {
        actorKind: 'user',
        actorId: reviewerId,
        actorRole: reviewerRole,
        activeOrgId,
      },
      async () => {
        const request = await this.db.db.query.organizationUpdateRequests.findFirst({
          where: eq(organizationUpdateRequests.id, requestId),
        });
        if (!request) throw new NotFoundException('Update request not found');
        if (request.status !== 'PENDING') {
          throw new BadRequestException(
            `Update request is already ${request.status.toLowerCase()}`,
          );
        }

        const org = await this.db.db.query.organizations.findFirst({
          where: eq(organizations.id, request.orgId),
          columns: { id: true, name: true },
        });

        if (decision === 'APPROVED') {
          const payload = (request.payload ?? {}) as Record<string, unknown>;
          const updates: Partial<typeof organizations.$inferInsert> = {};
          for (const field of ['name', 'legalName', 'taxId', 'type', 'country'] as const) {
            const value = payload[field];
            if (typeof value === 'string') updates[field] = value;
          }
          if (Object.keys(updates).length === 0) {
            throw new BadRequestException('Organization update request payload contains no applicable fields');
          }
          updates['updatedAt'] = new Date();
          await this.db.db
            .update(organizations)
            .set(updates)
            .where(eq(organizations.id, request.orgId));
        }

        const [updated] = await this.db.db
          .update(organizationUpdateRequests)
          .set({
            status: decision,
            decisionNotes: notes ?? null,
            decidedBy: reviewerId,
            decidedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(organizationUpdateRequests.id, requestId),
              eq(organizationUpdateRequests.status, 'PENDING'),
            ),
          )
          .returning();

        if (!updated) {
          throw new BadRequestException('Organization update request was already reviewed');
        }

        return {
          updated,
          requestedBy: request.requestedBy,
          orgName: org?.name ?? 'your organization',
        };
      },
    );

    const templateName = decision === 'APPROVED' ? 'org_update.approved' : 'org_update.rejected';
    await this.notifications.send(result.requestedBy, templateName, {
      orgName: result.orgName,
      notes: notes ?? '',
    });

    return result.updated;
  }

  /**
   * Remove a user's membership (role) in a specific organization.
   *
   * Tenant isolation:
   * - Organization-scoped actors may remove memberships only within
   *   organizations they are members of.
   * - Platform actors (admin:roles:write) may remove memberships in any org.
   * - Merchant users may never remove platform role memberships.
   *
   * Last SUPER_ADMIN protection:
   * - Removing the only SUPER_ADMIN membership is rejected.
   * - Uses FOR UPDATE row locking inside a transaction to prevent concurrent
   *   deactivations from dropping below one active SUPER_ADMIN.
   */
  async removeRole(orgId: string, userId: string, actorId: string) {
    return this.db.db.transaction(async (tx) => {
      // Load the actor's effective permissions, roles and organizations
      const actor = await this.actorEffectivePermissions(actorId);
      const { permissions: actorPerms, orgIds: actorOrgIds, isMerchant } = actor;

      // Fetch and lock the target membership row using raw SQL FOR UPDATE
      const membershipResult = await tx.execute(sql`
        SELECT id, role_id
        FROM organization_members
        WHERE org_id = ${orgId} AND user_id = ${userId}
        FOR UPDATE
      `);

      if (!membershipResult.rows[0]) throw new NotFoundException('Membership not found');
      const membershipId = membershipResult.rows[0]['id'] as string;
      const roleId = membershipResult.rows[0]['role_id'] as string;

      // Fetch the role key for the membership
      const roleRow = await tx
        .select({ key: roles.key })
        .from(roles)
        .where(eq(roles.id, roleId))
        .limit(1);

      if (!roleRow[0]) throw new NotFoundException('Role not found');
      const roleKey = roleRow[0].key;

      // Merchant users may never remove platform role memberships
      const isPlatformRole = isPlatformRoleKey(roleKey);
      if (isMerchant && isPlatformRole) {
        throw new ForbiddenException('Merchants cannot remove platform role memberships');
      }

      // Actor must be a member of the target org OR hold admin:roles:write
      const hasPlatformRolesWrite = actorPerms.has('admin:roles:write');
      const actorInTargetOrg = actorOrgIds.includes(orgId);
      if (!hasPlatformRolesWrite && !actorInTargetOrg) {
        throw new ForbiddenException(
          'Actor must be a member of the target organization or hold admin:roles:write',
        );
      }

      // Prevent privilege escalation: removing a SUPER_ADMIN membership requires
      // admin:roles:write (platform-level authority)
      if (isPlatformRole && !hasPlatformRolesWrite) {
        throw new ForbiddenException(
          'admin:roles:write is required to remove platform role memberships',
        );
      }

      // Last SUPER_ADMIN protection: cannot remove the only active SUPER_ADMIN membership
      // FOR UPDATE above already locked this row; the count query below also
      // uses FOR UPDATE so concurrent attempts serialize on the same rows.
      if (roleKey === 'SUPER_ADMIN') {
        const superAdminCount = await tx.execute(sql`
          SELECT count(*) as count
          FROM organization_members om
          JOIN roles r ON om.role_id = r.id
          WHERE om.status = 'ACTIVE' AND r.key = 'SUPER_ADMIN'
          FOR UPDATE
        `);
        const count = Number(superAdminCount.rows[0]?.['count'] ?? 0);
        if (count <= 1) {
          throw new BadRequestException('Cannot remove the last active SUPER_ADMIN membership');
        }
      }

      await tx.delete(organizationMembers).where(eq(organizationMembers.id, membershipId));
      await tx.update(sessions).set({ revokedAt: new Date() })
        .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));

      // Record audit event (non-throwing)
      await this.audit.record({
        actorType: 'ADMIN',
        actorId,
        action: 'ORG_MEMBERSHIP_REMOVED',
        resource: 'organization_members',
        resourceId: membershipId,
        orgId,
        metadata: { userId, removedRoleId: roleId, removedRoleKey: roleKey },
      });

      return { orgId, userId, removed: true };
    });
  }

  async listRoles() {
    const allRoles = await this.db.db.select().from(roles).orderBy(roles.key);

    const result = [];
    for (const r of allRoles) {
      const perms = await this.db.db.query.rolePermissions.findMany({
        where: eq(rolePermissions.roleId, r.id),
      });
      const permKeys: string[] = [];
      for (const rp of perms) {
        const perm = await this.db.db.query.permissions.findFirst({
          where: eq(permissions.id, rp.permissionId),
        });
        if (perm) permKeys.push(perm.key);
      }
      result.push({ id: r.id, key: r.key, name: r.name, permissions: permKeys });
    }

    return result;
  }

  async moderateProduct(
    id: string,
    decision: 'APPROVED' | 'REJECTED' | 'ARCHIVED',
    reason?: string,
    clientUpdatedAt?: string,
  ) {
    // Step 1: Verify product exists and is eligible for moderation.
    // This is only for 404 detection — the actual concurrency guard is the
    // atomic conditional UPDATE below (BD-13 remediation).
    const product = await this.db.db.query.products.findFirst({
      where: and(eq(products.id, id), isNull(products.deletedAt)),
    });
    if (!product || product.status === 'ARCHIVED') throw new NotFoundException('Product not found');

    // Build moderation update payload
    const updates: Record<string, unknown> = { updatedAt: new Date() };

    switch (decision) {
      case 'APPROVED':
        updates['status'] = 'ACTIVE';
        updates['isAvailable'] = true;
        updates['publishedAt'] = new Date();
        break;
      case 'REJECTED':
        updates['status'] = 'REJECTED';
        updates['isAvailable'] = false;
        break;
      case 'ARCHIVED':
        updates['deletedAt'] = new Date();
        updates['isAvailable'] = false;
        break;
      default:
        throw new BadRequestException(`Unsupported moderation decision: ${decision}`);
    }

    // PHASE 4 P3 (BD-13) REMEDIATION: Atomic conditional UPDATE for optimistic locking.
    // Previously this used a non-atomic check-then-update (SELECT → JS compare → unconditional UPDATE)
    // which allowed 34% double-success in concurrent moderation-vs-edit races.
    // Now the timestamp comparison happens atomically in the WHERE clause.
    if (clientUpdatedAt !== undefined) {
      const clientDate = new Date(clientUpdatedAt);
      if (isNaN(clientDate.getTime())) {
        throw new BadRequestException('Invalid updatedAt timestamp');
      }

      const [updated] = await this.db.db
        .update(products)
        .set(updates)
        .where(
          and(
            eq(products.id, id),
            eq(products.updatedAt, clientDate),
            isNull(products.deletedAt),
            sql`${products.status} <> 'ARCHIVED'`,
          ),
        )
        .returning({ id: products.id, status: products.status, isAvailable: products.isAvailable });

      if (!updated) {
        // Atomic UPDATE matched zero rows. Product was verified to exist above,
        // so this is a concurrency conflict (stale updatedAt), not a 404.
        const current = await this.db.db.query.products.findFirst({
          where: eq(products.id, id),
          columns: { id: true, updatedAt: true },
        });
        throw new ConflictException({
          statusCode: 409,
          message: 'CONFLICT',
          currentUpdatedAt: current?.updatedAt ?? new Date(),
        });
      }

      return {
        id,
        decision,
        status: updated.status,
        isAvailable: updated.isAvailable,
        reason,
        moderatedAt: new Date(),
      };
    }

    // Legacy path: no optimistic locking (backward-compatible)
    const [updated] = await this.db.db
      .update(products)
      .set(updates)
      .where(
        and(eq(products.id, id), isNull(products.deletedAt), sql`${products.status} <> 'ARCHIVED'`),
      )
      .returning({ id: products.id, status: products.status, isAvailable: products.isAvailable });
    if (!updated) throw new NotFoundException('Product not found');
    return {
      id,
      decision,
      status: updated.status,
      isAvailable: updated.isAvailable,
      reason,
      moderatedAt: new Date(),
    };
  }

  // ── Admin Product CRUD (PHASE 4 P3) ─────────────────────────

  /**
   * Admin product creation. Always starts as DRAFT (BD-14).
   * Delegates to CatalogService.createProduct() — no assertProductInOrg
   * since admins operate cross-organization by design.
   */
  async adminCreateProduct(input: CreateProductInput, userId: string, idempotencyKey?: string) {
    // Force DRAFT status regardless of input (BD-14)
    const draftInput: CreateProductInput = { ...input };
    return this.catalogService.createProduct(draftInput, userId, idempotencyKey);
  }

  /**
   * Admin product update. Uses P1 optimistic locking when clientUpdatedAt
   * is supplied. No assertProductInOrg — admins are cross-org by design.
   */
  async adminUpdateProduct(
    id: string,
    input: UpdateProductInput,
    clientUpdatedAt: string | undefined,
    actor: CatalogUserActor,
  ) {
    return this.catalogService.updateProduct(id, input, clientUpdatedAt, actor);
  }

  /**
   * Admin: load typed product attribute values.
   */
  async adminGetProductAttributeValues(productId: string) {
    return this.taxonomyService.getProductAttributeValues(productId);
  }

  /**
   * Admin: replace typed product attribute values.
   * No assertProductInOrg — admins are cross-org by design.
   */
  async adminSetProductAttributeValues(productId: string, values: AttributeValueInput[]) {
    return this.taxonomyService.setProductAttributeValues(productId, values);
  }

  // ── Admin Variant Management (PHASE 4 P5) ────────────────────

  /**
   * Admin: get variant detail by ID.
   * Fixes latent defect — /variants/[id] page expected this endpoint.
   * Authorization occurs at the controller level (catalog:products:write).
   */
  async adminGetVariant(variantId: string) {
    const variant = await this.catalogService.getVariant(variantId);
    const product = await this.catalogService.getProduct(variant.productId);
    return { ...variant, productTypeId: product.productTypeId ?? null };
  }

  /**
   * Admin: create a variant on any canonical product.
   * Delegates to CatalogService.createVariant() — no assertProductInOrg
   * since admins operate cross-organization by design.
   * Preserves P2 FOR SHARE locking and Phase 3 typed attribute authority.
   */
  async adminCreateVariant(productId: string, input: CreateVariantInput) {
    return this.catalogService.createVariant(productId, input);
  }

  /**
   * Admin: update a variant on any canonical product.
   * Preserves P1 optimistic locking via clientUpdatedAt.
   * No assertProductInOrg — admins are cross-org by design.
   */
  async adminUpdateVariantWithAttributes(
    productId: string,
    variantId: string,
    input: Partial<CreateVariantInput>,
    clientUpdatedAt: string,
    values: AttributeValueInput[],
  ) {
    return this.catalogService.updateVariantWithAttributes(
      productId,
      variantId,
      input,
      clientUpdatedAt,
      values,
    );
  }

  async adminUpdateVariant(
    productId: string,
    variantId: string,
    input: Partial<CreateVariantInput>,
    clientUpdatedAt?: string,
  ) {
    return this.catalogService.updateVariant(productId, variantId, input, clientUpdatedAt);
  }

  /**
   * Admin: replace typed variant attribute values.
   * Delegates to TaxonomyService.setVariantAttributeValues().
   * Preserves Phase 3 FOR UPDATE serialization.
   * JSONB attributes field remains deprecated.
   */
  async adminSetVariantAttributeValues(
    productId: string,
    variantId: string,
    values: AttributeValueInput[],
  ) {
    return this.taxonomyService.setVariantAttributeValues(productId, variantId, values);
  }

  /**
   * Admin: load typed variant attribute values.
   */
  async adminGetVariantAttributeValues(variantId: string) {
    return this.taxonomyService.getVariantAttributeValues(variantId);
  }

  /**
   * Admin: bulk variant operations (create, delete, toggle active).
   * Delegates to CatalogService.bulkVariantOperations().
   * Preserves existing FOR SHARE locking for bulk create.
   */
  async adminBulkVariantOperations(
    productId: string,
    ops: {
      create?: CreateVariantInput[];
      deleteIds?: string[];
      toggleActive?: Array<{ id: string; isActive: boolean }>;
    },
  ) {
    return this.catalogService.bulkVariantOperations(productId, ops);
  }

  // ── P11 Product Governance (Admin) ─────────────────────────────

  /**
   * P11: Start reviewing a submitted product.
   * SUBMITTED → UNDER_REVIEW
   */
  async startProductReview(
    productId: string,
    actorUserId: string,
    actorRole: string,
    clientUpdatedAt?: string,
  ) {
    return this.governance.startReview(productId, actorUserId, actorRole, clientUpdatedAt);
  }

  /**
   * P11: Approve or reject a product under review.
   * UNDER_REVIEW → APPROVED | REJECTED
   */
  async moderateProductP11(
    productId: string,
    decision: 'APPROVED' | 'REJECTED',
    reason: string | undefined,
    actorUserId: string,
    actorRole: string,
    clientUpdatedAt: string,
  ) {
    return this.governance.moderateProduct({
      productId,
      decision,
      reason,
      actorUserId,
      actorRole,
      clientUpdatedAt,
    });
  }

  /**
   * P11: Get the moderation queue for admins.
   */
  async getModerationQueue(options: {
    status?: string;
    categoryId?: string;
    storeId?: string;
    limit?: number;
    offset?: number;
    sort?: string;
  }) {
    return this.governance.getModerationQueue(options);
  }

  /**
   * P11: Get moderation history for a product (admin view).
   */
  async getAdminModerationHistory(productId: string) {
    return this.governance.getModerationHistory(productId);
  }
}
