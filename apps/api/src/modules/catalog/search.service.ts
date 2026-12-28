import { ForbiddenException, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../common/database/database.service';
import { StorageService } from '../../common/storage/storage.service';
import { RedisService } from '../../common/redis/redis.service';
import { timeQuery, recordCacheHit, recordCacheMiss } from '../../common/query-metrics';
import { products, productVariants, brands, categories } from './catalog.schema';
import { merchantOffers } from './catalog.offer.schema';
import { searchQueries } from './search.schema';
import {
  attributeDefinitions,
  productTypeAttributes,
  productAttributeValues,
  productTypes,
} from './catalog.taxonomy.schema';
import { eq, and, isNull, or, sql, desc, asc, inArray } from 'drizzle-orm';
import { createMediaRefResolver, enrichProductCards } from './product-card';
import crypto from 'node:crypto';

type SearchUserActor = {
  sub: string;
  role: string;
  activeOrg?: string | null;
};

/**
 * Search service — FTS + trigram fuzzy search with Arabic normalization.
 *
 * Strategy:
 * 1. SKU/barcode exact match → fast path (returns immediately)
 * 2. Full-text search via tsvector (normalized Arabic)
 * 3. Trigram similarity fallback for fuzzy matching
 * 4. Search history logged for analytics
 *
 * The normalize_arabic() function is defined in migration 0007_search.
 * This service calls it via raw SQL.
 */
@Injectable()
export class SearchService {
  /** Signed/absolute URL for the first renderable card image. */
  private readonly resolveImage: (ref: string) => Promise<string | null>;

  constructor(
    private readonly db: DatabaseService,
    private readonly storage: StorageService,
    private readonly redis: RedisService,
  ) {
    this.resolveImage = createMediaRefResolver(storage);
  }

  private withUserActorContext<T>(
    actor: SearchUserActor,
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

  /** Offer-derived public data requires an eligible store and owning organization. */
  private eligibleOfferStoreSql(alias = 'mo') {
    return sql`EXISTS (
      SELECT 1
      FROM stores seller_store
      INNER JOIN organizations seller_org ON seller_org.id = seller_store.org_id
      WHERE seller_store.id = ${sql.raw(alias + '.store_id')}
        AND seller_store.status = 'ACTIVE'
        AND seller_store.verification_status = 'VERIFIED'
        AND seller_org.is_active = true
        AND seller_org.verification_status = 'VERIFIED'
    )`;
  }

  /** Canonical products remain platform-visible; merchant products require an eligible store + org. */
  private publicStoreEligibilitySql(productAlias: 'products' | 'p' = 'products') {
    if (productAlias === 'p') {
      return sql`(p.store_id IS NULL OR EXISTS (
        SELECT 1
        FROM stores s
        INNER JOIN organizations o ON o.id = s.org_id
        WHERE s.id = p.store_id
          AND s.status = 'ACTIVE'
          AND s.verification_status = 'VERIFIED'
          AND o.is_active = true
          AND o.verification_status = 'VERIFIED'
      ))`;
    }
    return sql`(${products.storeId} IS NULL OR EXISTS (
      SELECT 1
      FROM stores s
      INNER JOIN organizations o ON o.id = s.org_id
      WHERE s.id = ${products.storeId}
        AND s.status = 'ACTIVE'
        AND s.verification_status = 'VERIFIED'
        AND o.is_active = true
        AND o.verification_status = 'VERIFIED'
    ))`;
  }

  async search(query: string, options?: SearchOptions) {
    // Handle missing or empty query — return paginated published products (legacy ACTIVE + governed PUBLISHED)
    if (!query || !query.trim()) {
      const limit = options?.limit || 20;
      const offset = options?.offset || 0;
      const conditions = [isNull(products.deletedAt), sql`${products.status} IN ('ACTIVE', 'PUBLISHED')`, this.publicStoreEligibilitySql()];
      if (options?.storeId) conditions.push(eq(products.storeId, options.storeId));
      if (options?.categoryId) conditions.push(eq(products.categoryId, options.categoryId));
      if (options?.brandId) conditions.push(eq(products.brandId, options.brandId));
      if (options?.hasOffers) {
        conditions.push(sql`EXISTS (
          SELECT 1 FROM merchant_offers mo
          WHERE mo.product_id = ${products.id}
            AND mo.status = 'ACTIVE'
            AND mo.is_available = true
            AND ${this.eligibleOfferStoreSql()}
        )`);
      }

      // PHASE 6: attribute filter via EXISTS subquery
      const attrSql = this.buildAttributeFilterSql(options?.attributeFilters);

      // P9: price range filter (EXISTS — semantically equivalent to MIN check)
      // P9: price range filter
      if (options?.priceMin != null || options?.priceMax != null) {
        const priceConditions = [
          sql`mo.product_id = ${products.id}`,
          sql`mo.status = 'ACTIVE'`,
          sql`mo.base_price_minor IS NOT NULL`,
          this.eligibleOfferStoreSql(),
        ];
        if (options?.priceMin != null)
          priceConditions.push(sql`mo.base_price_minor >= ${options.priceMin}`);
        if (options?.priceMax != null)
          priceConditions.push(sql`mo.base_price_minor <= ${options.priceMax}`);
        conditions.push(sql`EXISTS (
          SELECT 1 FROM merchant_offers mo
          WHERE ${sql.join(priceConditions, sql` AND `)}
        )`);
      }

      // P9: availability filter
      if (options?.availability === 'inStock') {
        conditions.push(sql`EXISTS (
          SELECT 1
          FROM merchant_offers mo
          JOIN product_variants pv ON pv.product_id = mo.product_id
          JOIN inventory_items ii ON ii.variant_id = pv.id
          JOIN warehouses w ON w.id = ii.warehouse_id AND w.store_id = mo.store_id
          WHERE mo.product_id = ${products.id}
            AND mo.status = 'ACTIVE'
            AND ii.qty_on_hand > 0
            AND ${this.eligibleOfferStoreSql()}
        )`);
      }

      // P9: sort order
      const allConditions = [...conditions, ...(attrSql ? [attrSql] : [])];
      let orderByExpr: ReturnType<typeof sql>;
      switch (options?.sort) {
        case 'price_asc':
          orderByExpr = sql`(SELECT MIN(mo.base_price_minor) FROM merchant_offers mo WHERE mo.product_id = ${products.id} AND mo.status = 'ACTIVE' AND mo.base_price_minor IS NOT NULL AND ${this.eligibleOfferStoreSql()}) ASC NULLS LAST, ${desc(products.createdAt)}, ${sql`${products.id} ASC`}`;
          break;
        case 'price_desc':
          orderByExpr = sql`(SELECT MIN(mo.base_price_minor) FROM merchant_offers mo WHERE mo.product_id = ${products.id} AND mo.status = 'ACTIVE' AND mo.base_price_minor IS NOT NULL AND ${this.eligibleOfferStoreSql()}) DESC NULLS LAST, ${desc(products.createdAt)}, ${sql`${products.id} ASC`}`;
          break;
        case 'newest':
          orderByExpr = sql`${desc(products.createdAt)}, ${sql`${products.id} ASC`}`;
          break;
        case 'name':
          orderByExpr = sql`${asc(products.title)}, ${sql`${products.id} ASC`}`;
          break;
        default:
          orderByExpr = sql`${desc(products.createdAt)}`;
      }

      const [rows, countResult] = await Promise.all([
        this.db.db.query.products.findMany({
          where: and(...allConditions),
          orderBy: [orderByExpr as any],
          limit,
          offset,
        }),
        this.db.db
          .select({ count: sql<number>`count(*)` })
          .from(products)
          .where(and(...allConditions)),
      ]);

      const total = Number(countResult[0]?.count ?? 0);

      return {
        items: await enrichProductCards(
          this.db.db,
          rows.map((row) => ({
            id: row.id,
            storeId: row.storeId,
            categoryId: row.categoryId,
            brandId: row.brandId,
            slug: row.slug,
            title: row.title,
            titleAr: row.titleAr,
            description: row.description,
            status: row.status,
            condition: row.condition,
            isAvailable: row.isAvailable,
            moq: row.moq,
            images: row.images,
            attributes: row.attributes,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
            score: null,
          })),
          { resolveImage: this.resolveImage },
        ),
        total,
        matchType: 'all',
        query: '',
        facets:
          options?.includeFacets === false ? undefined : await this.getFacets(options?.categoryId),
      };
    }

    const normalized = this.normalizeQuery(query);
    const limit = options?.limit || 20;
    const offset = options?.offset || 0;

    // 1. Fast path: SKU/barcode exact match. Filters that require offer-price,
    // stock or dynamic-attribute evaluation use the full-text path so the fast
    // path cannot silently bypass a requested constraint.
    const exactFastPathAllowed =
      options?.priceMin == null &&
      options?.priceMax == null &&
      options?.availability == null &&
      (!options?.attributeFilters || Object.keys(options.attributeFilters).length === 0);
    const skuMatch = exactFastPathAllowed
      ? await this.db.db.query.productVariants.findFirst({
          where: or(
            eq(productVariants.sku, query.trim()),
            eq(productVariants.barcode, query.trim()),
          ),
        })
      : null;

    if (skuMatch) {
      const productConditions = [
        eq(products.id, skuMatch['productId']),
        isNull(products.deletedAt),
        sql`${products.status} IN ('ACTIVE', 'PUBLISHED')`,
        this.publicStoreEligibilitySql(),
      ];
      if (options?.storeId) productConditions.push(eq(products.storeId, options.storeId));
      if (options?.categoryId) productConditions.push(eq(products.categoryId, options.categoryId));
      if (options?.brandId) productConditions.push(eq(products.brandId, options.brandId));
      const product = await this.db.db.query.products.findFirst({
        where: and(...productConditions),
      });
      // The other two paths filter on buyer-published status; the fast path must too,
      // otherwise scanning the SKU of a DRAFT, SUBMITTED or SUSPENDED listing exposes it to
      // any buyer who happens to have its code.
      if (product) {
        const hasMatchingOffer =
          !options?.hasOffers ||
          Boolean(
            await this.db.db.query.merchantOffers.findFirst({
              where: and(
                eq(merchantOffers.productId, product.id),
                eq(merchantOffers.status, 'ACTIVE'),
                eq(merchantOffers.isAvailable, true),
                this.eligibleOfferStoreSql(),
              ),
              columns: { id: true },
            }),
          );
        if (hasMatchingOffer) {
          // A5-2 residual: use the same explicit projection as the other two
          // paths so no client can depend on matchedVariant being present.
          return {
            items: await enrichProductCards(
              this.db.db,
              [
                {
                  id: product.id,
                  storeId: product.storeId,
                  categoryId: product.categoryId,
                  brandId: product.brandId,
                  slug: product.slug,
                  title: product.title,
                  titleAr: product.titleAr,
                  description: product.description,
                  status: product.status,
                  condition: product.condition,
                  isAvailable: product.isAvailable,
                  moq: product.moq,
                  images: product.images,
                  attributes: product.attributes,
                  createdAt: product.createdAt,
                  updatedAt: product.updatedAt,
                  score: null,
                },
              ],
              { resolveImage: this.resolveImage },
            ),
            total: 1,
            matchType: 'exact',
            query,
          };
        }
      }
    }

    // 2. Full-text search with trigram fallback via raw SQL
    const conditions = [sql`${products.deletedAt} IS NULL`];

    if (options?.storeId) {
      conditions.push(eq(products.storeId, options.storeId));
    }
    if (options?.categoryId) {
      conditions.push(eq(products.categoryId, options.categoryId));
    }
    if (options?.brandId) {
      conditions.push(eq(products.brandId, options.brandId));
    }
    // Buyer search is always publication-gated; client status cannot widen it.
    conditions.push(sql`${products.status} IN ('ACTIVE', 'PUBLISHED')`);
    conditions.push(this.publicStoreEligibilitySql());

    // Use raw SQL for trigram similarity + FTS
    const attrFilterSql = this.buildRawAttrFilter(options?.attributeFilters);

    // P9: build additional filter fragments for the raw SQL path
    const extraFilters: ReturnType<typeof sql>[] = [];
    if (options?.priceMin != null || options?.priceMax != null) {
      let priceSql = sql`AND EXISTS (SELECT 1 FROM merchant_offers mo WHERE mo.product_id = p.id AND mo.status = 'ACTIVE' AND mo.base_price_minor IS NOT NULL AND ${this.eligibleOfferStoreSql()}`;
      if (options?.priceMin != null)
        priceSql = sql`${priceSql} AND mo.base_price_minor >= ${options.priceMin}`;
      if (options?.priceMax != null)
        priceSql = sql`${priceSql} AND mo.base_price_minor <= ${options.priceMax}`;
      priceSql = sql`${priceSql})`;
      extraFilters.push(priceSql);
    }
    if (options?.hasOffers) {
      extraFilters.push(sql`AND EXISTS (
        SELECT 1 FROM merchant_offers mo
        WHERE mo.product_id = p.id
          AND mo.status = 'ACTIVE'
          AND mo.is_available = true
          AND ${this.eligibleOfferStoreSql()}
      )`);
    }
    if (options?.availability === 'inStock') {
      extraFilters.push(sql`AND EXISTS (
        SELECT 1 FROM merchant_offers mo
        JOIN product_variants pv ON pv.product_id = mo.product_id
        JOIN inventory_items ii ON ii.variant_id = pv.id
        JOIN warehouses w ON w.id = ii.warehouse_id AND w.store_id = mo.store_id
        WHERE mo.product_id = p.id AND mo.status = 'ACTIVE' AND ii.qty_on_hand > 0
          AND ${this.eligibleOfferStoreSql()}
      )`);
    }
    const extraFiltersSql = extraFilters.length > 0 ? sql.join(extraFilters, sql` `) : sql``;

    // P9: sort expression for text-query path (replaces default sim_score ordering
    // when an explicit sort is requested)
    let textSortExpr: ReturnType<typeof sql>;
    switch (options?.sort) {
      case 'price_asc':
        textSortExpr = sql`(SELECT MIN(mo.base_price_minor) FROM merchant_offers mo WHERE mo.product_id = p.id AND mo.status = 'ACTIVE' AND mo.base_price_minor IS NOT NULL AND ${this.eligibleOfferStoreSql()}) ASC NULLS LAST, p.created_at DESC, p.id ASC`;
        break;
      case 'price_desc':
        textSortExpr = sql`(SELECT MIN(mo.base_price_minor) FROM merchant_offers mo WHERE mo.product_id = p.id AND mo.status = 'ACTIVE' AND mo.base_price_minor IS NOT NULL AND ${this.eligibleOfferStoreSql()}) DESC NULLS LAST, p.created_at DESC, p.id ASC`;
        break;
      case 'newest':
        textSortExpr = sql`p.created_at DESC, p.id ASC`;
        break;
      case 'name':
        textSortExpr = sql`p.title ASC, p.id ASC`;
        break;
      default:
        textSortExpr = sql`sim_score DESC, p.created_at DESC`;
    }

    const [results, countResult] = await Promise.all([
      this.db.db.execute(sql`
        SELECT p.*, 
          similarity(
            normalize_arabic(p.title),
            normalize_arabic(${query})
          ) AS sim_score
        FROM products p
        WHERE p.deleted_at IS NULL
          AND p.status IN ('ACTIVE', 'PUBLISHED')
          AND ${this.publicStoreEligibilitySql('p')}
          ${options?.storeId ? sql`AND p.store_id = ${options.storeId}` : sql``}
          ${options?.categoryId ? sql`AND p.category_id = ${options.categoryId}` : sql``}
          ${options?.brandId ? sql`AND p.brand_id = ${options.brandId}` : sql``}
          ${attrFilterSql}
          ${extraFiltersSql}
          AND (
            to_tsvector('simple', normalize_arabic(COALESCE(p.title, ''))) @@ plainto_tsquery('simple', normalize_arabic(${query}))
            OR similarity(normalize_arabic(p.title), normalize_arabic(${query})) > 0.3
            OR normalize_arabic(p.title) ILIKE '%' || normalize_arabic(${query}) || '%'
          )
        ORDER BY ${textSortExpr}
        LIMIT ${limit}
        OFFSET ${offset}
      `),
      this.db.db.execute(sql`
        SELECT count(*) AS total
        FROM products p
        WHERE p.deleted_at IS NULL
          AND p.status IN ('ACTIVE', 'PUBLISHED')
          AND ${this.publicStoreEligibilitySql('p')}
          ${options?.storeId ? sql`AND p.store_id = ${options.storeId}` : sql``}
          ${options?.categoryId ? sql`AND p.category_id = ${options.categoryId}` : sql``}
          ${attrFilterSql}
          ${extraFiltersSql}
          AND (
            to_tsvector('simple', normalize_arabic(COALESCE(p.title, ''))) @@ plainto_tsquery('simple', normalize_arabic(${query}))
            OR similarity(normalize_arabic(p.title), normalize_arabic(${query})) > 0.3
            OR normalize_arabic(p.title) ILIKE '%' || normalize_arabic(${query}) || '%'
          )
      `),
    ]);

    const rows = (results as any).rows ?? results;
    const countRows = (countResult as any).rows ?? countResult;
    const items = (rows as any[]).map((row) => ({
      id: row.id,
      storeId: row.store_id,
      categoryId: row.category_id,
      brandId: row.brand_id,
      slug: row.slug,
      title: row.title,
      titleAr: row.title_ar,
      description: row.description,
      status: row.status,
      condition: row.condition,
      isAvailable: row.is_available,
      moq: row.moq,
      images: row.images,
      attributes: row.attributes,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      score: row.sim_score,
    }));

    const total = Number((countRows as any[])?.[0]?.total ?? items.length);

    // 3. Log search query for analytics
    await this.logSearchQuery(query, normalized, options?.storeId, options?.userId, items.length);

    return {
      items: await enrichProductCards(this.db.db, items, { resolveImage: this.resolveImage }),
      total,
      matchType: items.length > 0 ? 'fuzzy' : 'none',
      query,
      facets:
        options?.includeFacets === false ? undefined : await this.getFacets(options?.categoryId),
    };
  }

  async getTopCategories(storeId?: string) {
    const conditions = [eq(categories.isActive, true)];
    if (storeId) conditions.push(eq(categories.storeId, storeId));
    else conditions.push(isNull(categories.storeId));

    const topCategories = await this.db.db.query.categories.findMany({
      where: and(...conditions),
      orderBy: [categories.sortOrder],
      limit: 20,
    });
    if (topCategories.length === 0) return topCategories;

    const productCounts = await this.db.db
      .select({
        categoryId: products.categoryId,
        count: sql<number>`count(*)::int`,
      })
      .from(products)
      .where(
        and(
          inArray(products.categoryId, topCategories.map((category) => category.id)),
          inArray(products.status, ['ACTIVE', 'PUBLISHED']),
          isNull(products.deletedAt),
          storeId ? eq(products.storeId, storeId) : isNull(products.storeId),
        ),
      )
      .groupBy(products.categoryId);
    const countByCategory = new Map(
      productCounts.map((row) => [row.categoryId, Number(row.count)] as const),
    );

    return topCategories.map((category) => ({
      ...category,
      productCount: countByCategory.get(category.id) ?? 0,
    }));
  }

  async getPopularBrands() {
    return this.db.db.query.brands.findMany({
      where: eq(brands.isActive, true),
      orderBy: [brands.name],
      limit: 20,
    });
  }

  // ── Helpers ──────────────────────────────────────────────────

  private normalizeQuery(query: string): string {
    return query.toLowerCase().trim().replace(/\s+/g, ' ');
  }

  private async logSearchQuery(
    query: string,
    normalized: string,
    storeId?: string,
    userId?: string,
    resultsCount = 0,
  ) {
    try {
      await this.db.db.insert(searchQueries).values({
        id: crypto.randomUUID(),
        queryText: query,
        normalizedText: normalized,
        storeId: storeId || null,
        userId: userId || null,
        resultsCount,
      });
    } catch {
      // Non-critical: don't fail search if logging fails
    }
  }

  /**
   * Build an EXISTS subquery SQL condition that filters products by attribute
   * values. Each attr code requires a matching row in product_attribute_values
   * joined to attribute_definitions. Multiple codes are ANDed; multiple values
   * within a code are ORed.
   */
  private buildAttributeFilterSql(
    filters?: Record<string, string[]>,
  ): ReturnType<typeof sql> | undefined {
    if (!filters || Object.keys(filters).length === 0) return undefined;
    const conditions: ReturnType<typeof sql>[] = [];
    for (const [code, values] of Object.entries(filters)) {
      if (!values || values.length === 0) continue;
      const placeholders = sql.join(
        values.map((v) => sql`${v}`),
        sql`, `,
      );
      conditions.push(sql`EXISTS (
        SELECT 1 FROM product_attribute_values pav
        JOIN attribute_definitions ad ON ad.id = pav.attribute_definition_id
        WHERE pav.product_id = ${products.id}
          AND ad.code = ${code}
          AND (pav.value_text IN (${placeholders}) OR pav.option_value IN (${placeholders}))
      )`);
    }
    if (conditions.length === 0) return undefined;
    if (conditions.length === 1) return conditions[0];
    return sql`(${sql.join(conditions, sql` AND `)})`;
  }

  /**
   * Variant of buildAttributeFilterSql for the raw SQL FTS path (uses `p.id` alias).
   */
  private buildRawAttrFilter(filters?: Record<string, string[]>): ReturnType<typeof sql> {
    if (!filters || Object.keys(filters).length === 0) return sql``;
    const parts: ReturnType<typeof sql>[] = [];
    for (const [code, values] of Object.entries(filters)) {
      if (!values || values.length === 0) continue;
      const placeholders = sql.join(
        values.map((v) => sql`${v}`),
        sql`, `,
      );
      parts.push(sql`AND EXISTS (
        SELECT 1 FROM product_attribute_values pav
        JOIN attribute_definitions ad ON ad.id = pav.attribute_definition_id
        WHERE pav.product_id = p.id
          AND ad.code = ${code}
          AND (pav.value_text IN (${placeholders}) OR pav.option_value IN (${placeholders}))
      )`);
    }
    if (parts.length === 0) return sql``;
    return sql.join(parts, sql` `);
  }

  /** PHASE 8: Read-through cache for facets (TTL 2 min). */
  private static readonly FACETS_CACHE_PREFIX = 'search:facets:v2:';
  private static readonly FACETS_TTL_S = 120;

  async getFacetsCached(categoryId: string | undefined, actor: SearchUserActor): Promise<FacetEntry[]> {
    if (!actor?.sub?.trim() || !actor?.role?.trim()) {
      throw new ForbiddenException('Authenticated user actor context is required');
    }
    const key = SearchService.FACETS_CACHE_PREFIX + (categoryId ?? 'all');
    try {
      const hit = await this.redis.client.get(key);
      if (hit) {
        recordCacheHit('facets');
        return JSON.parse(hit);
      }
      recordCacheMiss('facets');
    } catch {
      recordCacheMiss('facets');
    }

    const facets = await timeQuery(`getFacets:${categoryId ?? 'all'}`, () =>
      this.withUserActorContext(actor, () => this.getFacets(categoryId)),
    );

    try {
      await this.redis.client.set(key, JSON.stringify(facets), 'EX', SearchService.FACETS_TTL_S);
    } catch {
      /* non-blocking */
    }

    return facets;
  }

  /**
   * PHASE 6: Return dynamic facet metadata for the given category context.
   * Finds published product types linked to the category, their filterable
   * attributes, and aggregates distinct values from products' attribute_values.
   */
  async getFacets(categoryId?: string): Promise<FacetEntry[]> {
    try {
      // 1. Only global taxonomy is exposed by public facets. Historical product
      // types may predate the platform-category ownership invariant, so enforce
      // the category scope in this read as well as on create/update.
      const typeConditions = [
        eq(productTypes.status, 'PUBLISHED'),
        isNull(categories.storeId),
        eq(categories.isActive, true),
      ];
      if (categoryId) typeConditions.push(eq(productTypes.categoryId, categoryId));
      const types = await this.db.db
        .select({ id: productTypes.id })
        .from(productTypes)
        .leftJoin(categories, eq(productTypes.categoryId, categories.id))
        .where(and(...typeConditions));
      if (types.length === 0) return [];
      const typeIds = types.map((t) => t.id);

      // 2. Find filterable attributes for these types
      const filterableAttrs = await this.db.db
        .select({
          code: attributeDefinitions.code,
          name: attributeDefinitions.name,
          type: attributeDefinitions.type,
        })
        .from(productTypeAttributes)
        .innerJoin(
          attributeDefinitions,
          eq(productTypeAttributes.attributeDefinitionId, attributeDefinitions.id),
        )
        .where(
          and(
            inArray(productTypeAttributes.productTypeId, typeIds),
            eq(productTypeAttributes.filterable, true),
          ),
        );
      if (filterableAttrs.length === 0) return [];
      const attrCodes = filterableAttrs.map((a) => a.code);

      // 3. Aggregate distinct values for each filterable attribute via raw SQL
      const attrDefs = await this.db.db.query.attributeDefinitions.findMany({
        where: inArray(attributeDefinitions.code, attrCodes),
        columns: { id: true, code: true },
      });
      const facets: FacetEntry[] = [];

      for (const attr of attrDefs) {
        const valueExpression = sql`COALESCE(
          ${productAttributeValues.valueText},
          ${productAttributeValues.optionValue},
          ${productAttributeValues.valueNumber}::text,
          ${productAttributeValues.valueBoolean}::text
        )`;
        const valueConditions = [
          eq(productAttributeValues.attributeDefinitionId, attr.id),
          inArray(products.productTypeId, typeIds),
          sql`${products.status} IN ('ACTIVE', 'PUBLISHED')`,
          isNull(products.deletedAt),
          this.publicStoreEligibilitySql(),
        ];
        if (categoryId) valueConditions.push(eq(products.categoryId, categoryId));

        const rows = await this.db.db
          .select({
            val: valueExpression,
            cnt: sql<number>`count(*)::int`,
          })
          .from(productAttributeValues)
          .innerJoin(products, eq(productAttributeValues.productId, products.id))
          .where(and(...valueConditions))
          .groupBy(valueExpression)
          .orderBy(desc(sql`count(*)`))
          .limit(20);
        const def = filterableAttrs.find((f) => f.code === attr.code);
        if (def && Array.isArray(rows) && rows.length > 0) {
          facets.push({
            code: def.code,
            label: def.name,
            type: def.type,
            values: rows
              .filter((r: any) => r.val != null)
              .map((r: any) => ({ value: String(r.val), count: Number(r.cnt) })),
          });
        }
      }
      return facets;
    } catch {
      return []; // taxonomy may not be available in all envs
    }
  }
}

export interface SearchOptions {
  storeId?: string;
  categoryId?: string;
  brandId?: string;
  status?: string;
  userId?: string;
  limit?: number;
  offset?: number;
  /** PHASE 6: dynamic attribute filtering — attr code → selected values. */
  attributeFilters?: Record<string, string[]>;
  /** When true, include facet aggregation in the response (default true). */
  includeFacets?: boolean;
  /** P9: price range filter — in minor currency units (halalas). */
  priceMin?: number;
  /** P9: price range filter — in minor currency units (halalas). */
  priceMax?: number;
  /** P9: availability filter. */
  availability?: 'inStock';
  /** Restrict results to products with at least one ACTIVE merchant offer. */
  hasOffers?: boolean;
  /** P9: sort order. */
  sort?: 'price_asc' | 'price_desc' | 'newest' | 'name';
}

export interface FacetEntry {
  code: string;
  label: string;
  type: string;
  values: Array<{ value: string; count: number }>;
}
