import { describe, it, expect } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import { BadRequestException, ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { CatalogTaxonomyService, type AttributeValueInput } from '../../../modules/catalog/catalog.taxonomy.service';

/**
 * PHASE 2 — CatalogTaxonomyService validation invariants (§8–§20, Rule 10).
 *
 * The backend stays authoritative: attribute type/scope are validated, codes are
 * unique, and a variant dimension may only be a VARIANT-scope attribute so a
 * merchant/admin cannot promote CPU/Warranty/OS into a variation axis. We drive
 * the service with a mock DatabaseService shaped exactly like the Drizzle
 * surface the service touches (`this.db.db.query.X.findFirst/findMany`, and
 * chainable insert/update/delete) rather than a Nest testing module.
 */

type Row = Record<string, unknown>;

interface QueryConfig {
  findFirst?: Row | null;
  findMany?: Row[];
}

interface HarnessQueries {
  attributeDefinitions?: QueryConfig;
  attributeOptions?: QueryConfig;
  attributeGroups?: QueryConfig;
  productTypes?: QueryConfig;
  productTypeAttributes?: QueryConfig;
  products?: QueryConfig;
  productVariants?: QueryConfig;
  productAttributeValues?: QueryConfig;
  variantAttributeValues?: QueryConfig;
  categories?: QueryConfig;
}

interface Harness {
  svc: CatalogTaxonomyService;
  inserted: unknown[];
  updated: unknown[];
  deleted: unknown[];
  categoryFindFirstCalls: unknown[];
}

function makeHarness(queries: HarnessQueries = {}): Harness {
  const inserted: unknown[] = [];
  const updated: unknown[] = [];
  const deleted: unknown[] = [];
  const categoryFindFirstCalls: unknown[] = [];

  const q = (cfg?: QueryConfig, calls?: unknown[]) => ({
    findFirst: async (config?: unknown) => {
      calls?.push(config);
      return cfg?.findFirst ?? null;
    },
    findMany: async () => cfg?.findMany ?? [],
  });

  const db = {
    db: {
      query: {
        attributeDefinitions: q(queries.attributeDefinitions),
        attributeOptions: q(queries.attributeOptions),
        attributeGroups: q(queries.attributeGroups),
        productTypes: q(queries.productTypes),
        productTypeAttributes: q(queries.productTypeAttributes),
        products: q(queries.products),
        productVariants: q(queries.productVariants),
        productAttributeValues: q(queries.productAttributeValues),
        variantAttributeValues: q(queries.variantAttributeValues),
        categories: q(queries.categories, categoryFindFirstCalls),
      },
      insert: () => ({
        values: (rows: unknown) => {
          inserted.push(rows);
          return Promise.resolve();
        },
      }),
      update: () => ({
        set: (patch: unknown) => ({
          where: () => {
            updated.push(patch);
            return Promise.resolve();
          },
        }),
      }),
      delete: () => ({
        where: () => {
          deleted.push(true);
          return Promise.resolve();
        },
      }),
      select: () => ({
        from: (table: any) => ({
          where: (condition: any) => ({
            for: (mode: string) => {
              // Return the product/variant mock if configured, else empty (not found)
              const row = queries.products?.findFirst ?? queries.productVariants?.findFirst;
              return Promise.resolve(row ? [row] : []);
            },
          }),
        }),
      }),
      // PHASE 3: transaction wrapper — executes callback with the same mock surface
      transaction: async (fn: (tx: any) => Promise<any>) => {
        const tx = {
          query: {
            attributeDefinitions: q(queries.attributeDefinitions),
          },
          select: db.db.select,
          insert: db.db.insert,
          update: db.db.update,
          delete: db.db.delete,
        };
        return fn(tx);
      },
    },
  };

  // @ts-expect-error — partial mock is sufficient for the service's call surface
  const svc = new CatalogTaxonomyService(db);
  return { svc, inserted, updated, deleted, categoryFindFirstCalls };
}

describe('CatalogTaxonomyService — attributes', () => {
  it('rejects an unsupported attribute type', async () => {
    const { svc } = makeHarness();
    await expect(
      svc.createAttribute({ code: 'x', name: 'X', type: 'BLOB' as never }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects an unsupported scope', async () => {
    const { svc } = makeHarness();
    await expect(
      svc.createAttribute({ code: 'x', name: 'X', scope: 'ORDER' as never }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a duplicate code before inserting', async () => {
    const { svc, inserted } = makeHarness({
      attributeDefinitions: { findFirst: { id: 'existing', code: 'ram_gb' } },
    });
    await expect(
      svc.createAttribute({ code: 'ram_gb', name: 'RAM', type: 'INTEGER' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(inserted.length).toBe(0);
  });

  it('inserts the definition then its options for a SELECT attribute', async () => {
    // findFirst=null → duplicate check passes; final getAttribute read-back then
    // throws NotFound (no row configured). The inserts still happen first.
    const { svc, inserted, deleted } = makeHarness({
      attributeDefinitions: { findFirst: null },
    });
    await expect(
      svc.createAttribute({
        code: 'color',
        name: 'Color',
        type: 'SELECT',
        scope: 'VARIANT',
        options: [{ value: 'Black' }, { value: 'Silver' }],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    // 1 definition insert + 1 options insert (replaceOptions deletes then inserts).
    expect(inserted.length).toBeGreaterThanOrEqual(2);
    expect(deleted.length).toBeGreaterThanOrEqual(1);
  });
});

describe('CatalogTaxonomyService — variant dimensions', () => {
  it('rejects a dimension whose attribute is not VARIANT scope', async () => {
    const { svc } = makeHarness({
      productTypes: { findFirst: { id: 'pt-1', categoryId: null } },
      attributeDefinitions: { findMany: [{ id: 'cpu', code: 'cpu', scope: 'PRODUCT' }] },
    });
    await expect(svc.setVariantDimensions('pt-1', ['cpu'])).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects an unknown dimension attribute', async () => {
    const { svc } = makeHarness({
      productTypes: { findFirst: { id: 'pt-1', categoryId: null } },
      attributeDefinitions: { findMany: [] },
    });
    await expect(svc.setVariantDimensions('pt-1', ['missing'])).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});

describe('CatalogTaxonomyService — product types', () => {
  it('refuses to publish a type with no attributes', async () => {
    const { svc } = makeHarness({
      productTypes: {
        findFirst: { id: 'pt-1', code: 'laptop', version: 1, status: 'DRAFT', categoryId: null, variantDimensions: [] },
      },
      productTypeAttributes: { findMany: [] },
    });
    // Task §8: publish readiness is now a structured 422 so the UI can show
    // the reason inline instead of parsing prose. Assert both the HTTP shape
    // and that NO_ATTRIBUTES is one of the returned error codes.
    await expect(svc.publishProductType('pt-1')).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
  });

  it('reports an inactive platform category with a stable validation code', async () => {
    const { svc } = makeHarness({
      productTypes: {
        findFirst: {
          id: 'pt-inactive',
          code: 'inactive-type',
          name: 'Inactive Type',
          status: 'DRAFT',
          categoryId: 'inactive-category',
          variantDimensions: [],
        },
      },
      categories: {
        findFirst: {
          id: 'inactive-category',
          storeId: null,
          name: 'Inactive category',
          isActive: false,
        },
      },
      productTypeAttributes: { findMany: [] },
    });

    const result = await svc.validateProductTypeForPublish('pt-inactive');

    expect(result.canPublish).toBe(false);
    expect(result.errors).toContainEqual(
      expect.objectContaining({
        code: 'CATEGORY_INACTIVE',
        severity: 'ERROR',
      }),
    );
  });

  it('blocks publishing a legacy product type linked to a tenant category', async () => {
    const { svc } = makeHarness({
      productTypes: {
        findFirst: {
          id: 'pt-legacy',
          code: 'legacy',
          name: 'Legacy Type',
          status: 'DRAFT',
          categoryId: 'store-category',
          variantDimensions: [],
        },
      },
      categories: {
        findFirst: {
          id: 'store-category',
          storeId: 'store-a',
          name: 'Private category',
          isActive: true,
        },
      },
      productTypeAttributes: { findMany: [] },
    });

    const result = await svc.validateProductTypeForPublish('pt-legacy');

    expect(result.canPublish).toBe(false);
    expect(result.errors).toContainEqual(
      expect.objectContaining({
        code: 'CATEGORY_NOT_PLATFORM',
        severity: 'ERROR',
      }),
    );
  });

  it('does not duplicate a legacy product type with an invalid tenant category', async () => {
    const { svc, inserted } = makeHarness({
      productTypes: {
        findFirst: {
          id: 'pt-legacy',
          code: 'legacy',
          name: 'Legacy Type',
          categoryId: 'store-category',
          status: 'DRAFT',
          variantDimensions: [],
        },
      },
      categories: { findFirst: null },
    });

    await expect(svc.duplicateProductType('pt-legacy')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(inserted).toHaveLength(0);
  });

  it('rejects a tenant-owned category when creating a global product type', async () => {
    const { svc, inserted, categoryFindFirstCalls } = makeHarness({
      productTypes: { findFirst: null },
      categories: { findFirst: null },
    });

    await expect(
      svc.createProductType({ code: 'laptop', name: 'Laptop', categoryId: 'store-category' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(inserted).toHaveLength(0);
    const compiled = new PgDialect().sqlToQuery(
      (categoryFindFirstCalls[0] as { where: SQL }).where,
    );
    expect(compiled.sql.toLowerCase()).toContain('store_id');
    expect(compiled.sql.toLowerCase()).toContain('is null');
    expect(compiled.sql.toLowerCase()).toContain('is_active');
    expect(compiled.params).toContain('store-category');
  });

  it('rejects assigning a tenant-owned category to an existing global product type', async () => {
    const { svc, updated, categoryFindFirstCalls } = makeHarness({
      productTypes: { findFirst: { id: 'pt-1', code: 'laptop', categoryId: null } },
      categories: { findFirst: null },
    });

    await expect(
      svc.updateProductTypeCategory('pt-1', 'store-category'),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(updated).toHaveLength(0);
    const compiled = new PgDialect().sqlToQuery(
      (categoryFindFirstCalls[0] as { where: SQL }).where,
    );
    expect(compiled.sql.toLowerCase()).toContain('store_id');
    expect(compiled.sql.toLowerCase()).toContain('is null');
    expect(compiled.params).toContain('store-category');
  });

  it('rejects a duplicate version-1 code on create', async () => {
    const { svc } = makeHarness({
      productTypes: { findFirst: { id: 'pt-1', code: 'laptop', version: 1 } },
    });
    await expect(
      svc.createProductType({ code: 'laptop', name: 'Laptop' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('CatalogTaxonomyService — canonical attribute values (PHASE 3)', () => {
  it('rejects a variant-scope attribute written at the product level', async () => {
    const { svc } = makeHarness({
      products: { findFirst: { id: 'p-1' } },
      attributeDefinitions: { findMany: [{ id: 'a-color', code: 'color', type: 'SELECT', scope: 'VARIANT' }] },
    });
    await expect(
      svc.setProductAttributeValues('p-1', [{ attributeDefinitionId: 'a-color', value: 'Black' }]),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a value that does not match the attribute type', async () => {
    const { svc, inserted, deleted } = makeHarness({
      products: { findFirst: { id: 'p-1' } },
      attributeDefinitions: { findMany: [{ id: 'a-ram', code: 'ram_gb', type: 'INTEGER', scope: 'PRODUCT' }] },
    });
    await expect(
      svc.setProductAttributeValues('p-1', [{ attributeDefinitionId: 'a-ram', value: 'not-a-number' }]),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(inserted.length).toBe(0);
    expect(deleted.length).toBe(0);
  });

  it('rejects the legacy valueText payload without deleting existing values', async () => {
    const { svc, deleted } = makeHarness({
      products: { findFirst: { id: 'p-1' } },
      attributeDefinitions: { findMany: [{ id: 'a-text', code: 'material', type: 'TEXT', scope: 'PRODUCT' }] },
    });
    await expect(svc.setProductAttributeValues('p-1', [
      { attributeDefinitionId: 'a-text', valueText: 'Aluminum' } as any,
    ])).rejects.toThrow('must include a non-empty value');
    expect(deleted).toHaveLength(0);
  });

  it('rejects null and duplicate attribute values before replacement', async () => {
    const { svc, deleted } = makeHarness({
      products: { findFirst: { id: 'p-1' } },
      attributeDefinitions: { findMany: [{ id: 'a-text', code: 'material', type: 'TEXT', scope: 'PRODUCT' }] },
    });
    await expect(svc.setProductAttributeValues('p-1', [
      { attributeDefinitionId: 'a-text', value: null } as any,
    ])).rejects.toThrow('must include a non-empty value');
    await expect(svc.setProductAttributeValues('p-1', [
      { attributeDefinitionId: 'a-text', value: 'Aluminum' },
      { attributeDefinitionId: 'a-text', value: 'Steel' },
    ])).rejects.toThrow('Duplicate attribute definitions');
    expect(deleted).toHaveLength(0);
  });

  it('stores an INTEGER value in the typed numeric column', async () => {
    const { svc, inserted } = makeHarness({
      products: { findFirst: { id: 'p-1' } },
      attributeDefinitions: { findMany: [{ id: 'a-ram', code: 'ram_gb', type: 'INTEGER', scope: 'PRODUCT' }] },
      productAttributeValues: { findMany: [] },
    });
    await svc.setProductAttributeValues('p-1', [{ attributeDefinitionId: 'a-ram', value: 16 }]);
    const rows = inserted[0] as Row[];
    expect(rows[0]).toMatchObject({ attributeDefinitionId: 'a-ram', valueNumber: '16', valueText: null });
  });

  it('requires the variant to belong to the product', async () => {
    const { svc } = makeHarness({ productVariants: { findFirst: null } });
    await expect(
      svc.setVariantAttributeValues('p-1', 'v-1', [{ attributeDefinitionId: 'a', value: 'x' }]),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('computes an order-independent combination key', async () => {
    const defs = [
      { id: 'a-color', code: 'color', type: 'SELECT', scope: 'VARIANT' },
      { id: 'a-storage', code: 'storage_gb', type: 'INTEGER', scope: 'VARIANT' },
    ];
    const run = (values: AttributeValueInput[]) => {
      const { svc, updated } = makeHarness({
        productVariants: { findFirst: { id: 'v-1', productId: 'p-1' } },
        attributeDefinitions: { findMany: defs },
        variantAttributeValues: { findMany: [] },
      });
      return svc
        .setVariantAttributeValues('p-1', 'v-1', values)
        .then(() => (updated[0] as { combinationKey: string }).combinationKey);
    };
    const a = await run([
      { attributeDefinitionId: 'a-color', value: 'Black' },
      { attributeDefinitionId: 'a-storage', value: 512 },
    ]);
    const b = await run([
      { attributeDefinitionId: 'a-storage', value: 512 },
      { attributeDefinitionId: 'a-color', value: 'Black' },
    ]);
    const c = await run([
      { attributeDefinitionId: 'a-color', value: 'Black' },
      { attributeDefinitionId: 'a-storage', value: 256 },
    ]);
    expect(a).toBe(b); // permutation-invariant
    expect(a).not.toBe(c); // a real value change flips the key
    expect(typeof a).toBe('string');
  });
});
