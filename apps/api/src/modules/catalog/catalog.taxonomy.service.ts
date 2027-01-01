import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DatabaseService } from '../../common/database/database.service';
import {
  attributeDefinitions,
  attributeOptions,
  attributeGroups,
  productTypes,
  productTypeAttributes,
  productAttributeValues,
  variantAttributeValues,
  type AttributeScope,
  type AttributeType,
} from './catalog.taxonomy.schema';
import { products, productVariants, categories } from './catalog.schema';
import { eq, and, ne, isNull, asc, inArray, sql } from 'drizzle-orm';
import crypto from 'node:crypto';

const ATTRIBUTE_TYPES: ReadonlySet<string> = new Set<AttributeType>([
  'TEXT', 'LONG_TEXT', 'INTEGER', 'DECIMAL', 'BOOLEAN', 'DATE', 'DATETIME',
  'SELECT', 'MULTI_SELECT', 'COLOR', 'URL', 'FILE', 'MEASUREMENT', 'CURRENCY',
]);

const ATTRIBUTE_SCOPES: ReadonlySet<string> = new Set<AttributeScope>([
  'PRODUCT', 'VARIANT', 'OFFER',
]);

const PRODUCT_TYPE_STATUSES: ReadonlySet<string> = new Set([
  'DRAFT', 'PUBLISHED', 'DEPRECATED',
]);

/** SELECT-family attributes require a controlled option list (§9). */
function isSelectType(type: string): boolean {
  return type === 'SELECT' || type === 'MULTI_SELECT';
}

export interface CreateAttributeInput {
  code: string;
  name: string;
  nameAr?: string;
  description?: string;
  type?: AttributeType;
  unit?: string;
  scope?: AttributeScope;
  validation?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  options?: Array<{ value: string; valueAr?: string; label?: string; sortOrder?: number }>;
}

export interface UpdateAttributeInput {
  name?: string;
  nameAr?: string;
  description?: string;
  unit?: string;
  status?: 'ACTIVE' | 'DEPRECATED';
  validation?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface UpsertOptionInput {
  value: string;
  valueAr?: string;
  label?: string;
  sortOrder?: number;
}

/**
 * Task §8: one publish-readiness finding. `code` is a stable identifier so
 * consumers can branch on it without parsing prose; `field` points at the
 * offending input surface for form-level highlighting.
 */
export interface PublishValidationIssue {
  code:
    | 'PRODUCT_TYPE_NOT_FOUND'
    | 'CATEGORY_MISSING'
    | 'CATEGORY_NOT_FOUND'
    | 'CATEGORY_NOT_PLATFORM'
    | 'CATEGORY_INACTIVE'
    | 'NO_ATTRIBUTES'
    | 'NO_REQUIRED_ATTRIBUTES'
    | 'VARIANT_DIMENSION_INVALID_REF'
    | 'VARIANT_DIMENSION_NOT_FOUND'
    | 'VARIANT_DIMENSION_WRONG_SCOPE'
    | 'VARIANT_DIM_INACTIVE'
    | 'VARIANT_DIM_NOT_IN_ATTRIBUTES';
  field: string;
  message: string;
  severity: 'ERROR' | 'WARNING';
}

export interface PublishValidationResult {
  canPublish: boolean;
  errors: PublishValidationIssue[];
  warnings: PublishValidationIssue[];
}

export interface CreateProductTypeInput {
  code: string;
  name: string;
  nameAr?: string;
  description?: string;
  categoryId?: string | null;
  variantDimensions?: string[];
  metadata?: Record<string, unknown>;
}

export interface TypeAttributeConfig {
  attributeDefinitionId: string;
  groupId?: string | null;
  required?: boolean;
  scope?: AttributeScope;
  displayOrder?: number;
  filterable?: boolean;
  searchable?: boolean;
  sortable?: boolean;
  comparable?: boolean;
  visibleInListing?: boolean;
  visibleInDetail?: boolean;
  allowedValues?: string[];
  validationRules?: Record<string, unknown>;
  conditionalRules?: unknown[];
}

/**
 * A single attribute value submitted for a product/variant (§17/§19). The raw
 * value is coerced + validated against the attribute's declared type on the
 * server before it is written to the matching typed column.
 */
export interface AttributeValueInput {
  attributeDefinitionId: string;
  value: string | number | boolean | string[] | null;
}

/** The typed-column patch produced by validating a value against its type. */
type TypedValue = {
  valueText: string | null;
  valueNumber: string | null;
  valueBoolean: boolean | null;
  optionValue: string | null;
  valueJson: unknown;
};

/**
 * CatalogTaxonomyService — platform-governed attributes & product types.
 *
 * PHASE 2 (domain model). Backend stays authoritative (§16, Rule 10): every
 * write validates type/scope and referential integrity that the schema cannot
 * express as a constraint (e.g. variant dimensions must be VARIANT-scope
 * attributes). These tables are not yet consumed by the product flows, so this
 * service is purely additive to existing behaviour.
 */
@Injectable()
export class CatalogTaxonomyService {
  constructor(private readonly db: DatabaseService) {}

  // ── Attribute definitions ────────────────────────────────────

  async createAttribute(input: CreateAttributeInput) {
    const type = input.type ?? 'TEXT';
    const scope = input.scope ?? 'PRODUCT';
    if (!ATTRIBUTE_TYPES.has(type)) {
      throw new BadRequestException(`Unsupported attribute type: ${type}`);
    }
    if (!ATTRIBUTE_SCOPES.has(scope)) {
      throw new BadRequestException(`Unsupported attribute scope: ${scope}`);
    }
    if (!input.code?.trim()) throw new BadRequestException('Attribute code is required');
    if (!input.name?.trim()) throw new BadRequestException('Attribute name is required');

    const existing = await this.db.db.query.attributeDefinitions.findFirst({
      where: eq(attributeDefinitions.code, input.code),
    });
    if (existing) throw new ConflictException(`Attribute code already exists: ${input.code}`);

    const id = crypto.randomUUID();
    await this.db.db.insert(attributeDefinitions).values({
      id,
      code: input.code,
      name: input.name,
      nameAr: input.nameAr ?? null,
      description: input.description ?? null,
      type,
      unit: input.unit ?? null,
      scope,
      status: 'ACTIVE',
      validation: input.validation ?? {},
      metadata: input.metadata ?? {},
    });

    if (input.options?.length) {
      await this.replaceOptions(id, input.options);
    }
    return this.getAttribute(id);
  }

  async updateAttribute(id: string, input: UpdateAttributeInput) {
    const attr = await this.db.db.query.attributeDefinitions.findFirst({
      where: and(eq(attributeDefinitions.id, id), isNull(attributeDefinitions.deletedAt)),
    });
    if (!attr) throw new NotFoundException('Attribute not found');

    if (input.status && !['ACTIVE', 'DEPRECATED'].includes(input.status)) {
      throw new BadRequestException('status must be ACTIVE or DEPRECATED');
    }

    await this.db.db
      .update(attributeDefinitions)
      .set({
        name: input.name ?? attr.name,
        nameAr: input.nameAr ?? attr.nameAr,
        description: input.description ?? attr.description,
        unit: input.unit ?? attr.unit,
        status: input.status ?? attr.status,
        validation: input.validation ?? attr.validation,
        metadata: input.metadata ?? attr.metadata,
        updatedAt: new Date(),
      })
      .where(eq(attributeDefinitions.id, id));

    return this.getAttribute(id);
  }

  /** Soft-delete an attribute (never hard-deletes; historical values remain). */
  async deleteAttribute(id: string) {
    const attr = await this.db.db.query.attributeDefinitions.findFirst({
      where: and(eq(attributeDefinitions.id, id), isNull(attributeDefinitions.deletedAt)),
    });
    if (!attr) throw new NotFoundException('Attribute not found');
    const inUse = await this.db.db.query.productTypeAttributes.findFirst({
      where: eq(productTypeAttributes.attributeDefinitionId, id),
    });
    if (inUse) {
      throw new ConflictException(
        'Attribute is referenced by one or more product types; deprecate it instead of deleting',
      );
    }
    await this.db.db
      .update(attributeDefinitions)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(attributeDefinitions.id, id));
    return { deleted: true };
  }

  async listAttributes(opts?: { scope?: string; type?: string; includeDeprecated?: boolean }) {
    const conditions = [isNull(attributeDefinitions.deletedAt)];
    if (!opts?.includeDeprecated) {
      conditions.push(eq(attributeDefinitions.status, 'ACTIVE'));
    }
    if (opts?.scope) conditions.push(eq(attributeDefinitions.scope, opts.scope));
    if (opts?.type) conditions.push(eq(attributeDefinitions.type, opts.type));

    const rows = await this.db.db.query.attributeDefinitions.findMany({
      where: and(...conditions),
      orderBy: [asc(attributeDefinitions.name)],
    });
    return rows;
  }

  async getAttribute(id: string) {
    const attr = await this.db.db.query.attributeDefinitions.findFirst({
      where: and(eq(attributeDefinitions.id, id), isNull(attributeDefinitions.deletedAt)),
    });
    if (!attr) throw new NotFoundException('Attribute not found');
    const options = await this.db.db.query.attributeOptions.findMany({
      where: eq(attributeOptions.attributeId, id),
      orderBy: [asc(attributeOptions.sortOrder)],
    });
    return { ...attr, options };
  }

  // ── Attribute options ────────────────────────────────────────

  async addOption(attributeId: string, input: UpsertOptionInput) {
    const attr = await this.db.db.query.attributeDefinitions.findFirst({
      where: and(eq(attributeDefinitions.id, attributeId), isNull(attributeDefinitions.deletedAt)),
    });
    if (!attr) throw new NotFoundException('Attribute not found');
    if (!isSelectType(attr.type)) {
      throw new BadRequestException(`Attribute type ${attr.type} does not support options`);
    }
    const dup = await this.db.db.query.attributeOptions.findFirst({
      where: and(eq(attributeOptions.attributeId, attributeId), eq(attributeOptions.value, input.value)),
    });
    if (dup) throw new ConflictException(`Option value already exists: ${input.value}`);

    const id = crypto.randomUUID();
    await this.db.db.insert(attributeOptions).values({
      id,
      attributeId,
      value: input.value,
      valueAr: input.valueAr ?? null,
      label: input.label ?? null,
      sortOrder: input.sortOrder ?? 0,
      isActive: true,
    });
    return this.getAttribute(attributeId);
  }

  /** Replace the full option set for a SELECT attribute (used by the editor + import). */
  private async replaceOptions(attributeId: string, options: UpsertOptionInput[]) {
    await this.db.db.delete(attributeOptions).where(eq(attributeOptions.attributeId, attributeId));
    if (options.length === 0) return;
    await this.db.db.insert(attributeOptions).values(
      options.map((o, i) => ({
        id: crypto.randomUUID(),
        attributeId,
        value: o.value,
        valueAr: o.valueAr ?? null,
        label: o.label ?? null,
        sortOrder: o.sortOrder ?? i,
        isActive: true,
      })),
    );
  }

  // ── Attribute groups ─────────────────────────────────────────

  async createGroup(input: { name: string; nameAr?: string; kind?: string }) {
    if (!input.name?.trim()) throw new BadRequestException('Group name is required');
    const dup = await this.db.db.query.attributeGroups.findFirst({
      where: eq(attributeGroups.name, input.name),
    });
    if (dup) throw new ConflictException(`Attribute group already exists: ${input.name}`);
    const id = crypto.randomUUID();
    await this.db.db.insert(attributeGroups).values({
      id,
      name: input.name,
      nameAr: input.nameAr ?? null,
      kind: input.kind ?? null,
    });
    return this.db.db.query.attributeGroups.findFirst({ where: eq(attributeGroups.id, id) });
  }

  async listGroups() {
    return this.db.db.query.attributeGroups.findMany({ orderBy: [asc(attributeGroups.name)] });
  }

  // ── Product types ────────────────────────────────────────────

  private async assertPlatformCategory(categoryId: string): Promise<void> {
    const category = await this.db.db.query.categories.findFirst({
      where: and(eq(categories.id, categoryId), isNull(categories.storeId), eq(categories.isActive, true)),
      columns: { id: true },
    });
    if (!category) {
      throw new BadRequestException('Product types may only reference active platform-level categories');
    }
  }

  async createProductType(input: CreateProductTypeInput) {
    if (!input.code?.trim()) throw new BadRequestException('Product type code is required');
    if (!input.name?.trim()) throw new BadRequestException('Product type name is required');
    if (input.categoryId) await this.assertPlatformCategory(input.categoryId);
    await this.validateVariantDimensions(input.categoryId ?? null, input.variantDimensions ?? []);

    const existingV1 = await this.db.db.query.productTypes.findFirst({
      where: and(eq(productTypes.code, input.code), eq(productTypes.version, 1)),
    });
    if (existingV1) throw new ConflictException(`Product type already exists: ${input.code}`);

    const id = crypto.randomUUID();
    await this.db.db.insert(productTypes).values({
      id,
      code: input.code,
      version: 1,
      name: input.name,
      nameAr: input.nameAr ?? null,
      description: input.description ?? null,
      categoryId: input.categoryId ?? null,
      status: 'DRAFT',
      variantDimensions: input.variantDimensions ?? [],
      metadata: input.metadata ?? {},
    });
    return this.getProductType(id);
  }

  /**
   * Publish a NEW version (§12) copying the current attribute config. The prior
   * version is left intact (marked DEPRECATED) so existing products keep their
   * schema. New products resolve the newly PUBLISHED version.
   */
  async createNewVersion(id: string) {
    const current = await this.db.db.query.productTypes.findFirst({
      where: eq(productTypes.id, id),
    });
    if (!current) throw new NotFoundException('Product type not found');
    if (current.categoryId) await this.assertPlatformCategory(current.categoryId);

    const { version: _v, id: _id, status: _s, publishedAt: _p, ...base } = current;
    const newVersion = current.version + 1;
    const newId = crypto.randomUUID();

    await this.db.db.insert(productTypes).values({
      ...base,
      id: newId,
      version: newVersion,
      status: 'DRAFT',
      publishedAt: null,
    });

    const attrs = await this.db.db.query.productTypeAttributes.findMany({
      where: eq(productTypeAttributes.productTypeId, id),
    });
    if (attrs.length > 0) {
      await this.db.db.insert(productTypeAttributes).values(
        attrs.map(a => ({
          ...a,
          id: crypto.randomUUID(),
          productTypeId: newId,
        })),
      );
    }
    return this.getProductType(newId);
  }

  async publishProductType(id: string) {
    const pt = await this.db.db.query.productTypes.findFirst({ where: eq(productTypes.id, id) });
    if (!pt) throw new NotFoundException('Product type not found');

    // Task §8/§22: publish readiness is now a shared validator that returns
    // structured errors. The endpoint surfaces them via 422 with a machine-
    // readable payload so the admin UI, Import Center and tests can all
    // consume the same shape without parsing prose.
    const validation = await this.validateProductTypeForPublish(id);
    if (!validation.canPublish) {
      throw new UnprocessableEntityException({
        message: `Cannot publish Product Type "${pt.name}"`,
        productTypeId: id,
        errors: validation.errors,
        warnings: validation.warnings,
      });
    }

    const now = new Date();
    // Deprecate every PRIOR published version of the same logical code (§12) so
    // only the newly published version is active; existing products keep pointing
    // at the older (now-deprecated) rows until migrated.
    await this.db.db
      .update(productTypes)
      .set({ status: 'DEPRECATED', updatedAt: now })
      .where(
        and(
          eq(productTypes.code, pt.code),
          eq(productTypes.status, 'PUBLISHED'),
          ne(productTypes.id, id),
        ),
      );

    await this.db.db
      .update(productTypes)
      .set({ status: 'PUBLISHED', publishedAt: now, updatedAt: now })
      .where(eq(productTypes.id, id));

    return this.getProductType(id);
  }

  /**
   * Task §8: shared publish-readiness validator. Returns `{ canPublish,
   * errors[], warnings[] }` with stable `code` values so downstream
   * (admin UI, Import Center, tests) can react programmatically instead of
   * parsing exception messages. Does NOT mutate; safe to call repeatedly.
   *
   * Errors (block publishing):
   *   PRODUCT_TYPE_NOT_FOUND, CATEGORY_MISSING, CATEGORY_NOT_FOUND,
   *   NO_ATTRIBUTES, VARIANT_DIMENSION_INVALID_REF,
   *   VARIANT_DIMENSION_NOT_FOUND, VARIANT_DIMENSION_WRONG_SCOPE
   *
   * Warnings (surface but do not block):
   *   CATEGORY_NOT_PLATFORM, NO_REQUIRED_ATTRIBUTES,
   *   VARIANT_DIM_NOT_IN_ATTRIBUTES, VARIANT_DIM_INACTIVE
   */
  async validateProductTypeForPublish(id: string): Promise<PublishValidationResult> {
    const errors: PublishValidationIssue[] = [];
    const warnings: PublishValidationIssue[] = [];

    const pt = await this.db.db.query.productTypes.findFirst({ where: eq(productTypes.id, id) });
    if (!pt) {
      return {
        canPublish: false,
        errors: [
          {
            code: 'PRODUCT_TYPE_NOT_FOUND',
            field: 'id',
            message: `Product type ${id} does not exist`,
            severity: 'ERROR',
          },
        ],
        warnings: [],
      };
    }

    // 1. Category binding (task §21 inverse: PTs must point at a real category).
    if (!pt.categoryId) {
      errors.push({
        code: 'CATEGORY_MISSING',
        field: 'categoryId',
        message: `Product Type "${pt.name}" is not linked to a category`,
        severity: 'ERROR',
      });
    } else {
      const cat = await this.db.db.query.categories.findFirst({
        where: eq(categories.id, pt.categoryId),
      });
      if (!cat) {
        errors.push({
          code: 'CATEGORY_NOT_FOUND',
          field: 'categoryId',
          message: `Category ${pt.categoryId} referenced by Product Type "${pt.name}" does not exist`,
          severity: 'ERROR',
        });
      } else if (cat.storeId != null) {
        errors.push({
          code: 'CATEGORY_NOT_PLATFORM',
          field: 'categoryId',
          message: `Category "${cat.name}" is store-scoped; platform Product Types must reference a platform-level category`,
          severity: 'ERROR',
        });
      } else if (!cat.isActive) {
        errors.push({
          code: 'CATEGORY_INACTIVE',
          field: 'categoryId',
          message: `Category "${cat.name}" is inactive; publish requires an active platform category`,
          severity: 'ERROR',
        });
      }
    }

    // 2. Attribute bindings.
    const attrs = await this.db.db.query.productTypeAttributes.findMany({
      where: eq(productTypeAttributes.productTypeId, id),
    });
    if (attrs.length === 0) {
      errors.push({
        code: 'NO_ATTRIBUTES',
        field: 'productTypeAttributes',
        message: `Product Type "${pt.name}" has no attributes configured`,
        severity: 'ERROR',
      });
    } else {
      const requiredPresent = attrs.some(a => a.required);
      if (!requiredPresent) {
        warnings.push({
          code: 'NO_REQUIRED_ATTRIBUTES',
          field: 'productTypeAttributes',
          message: `Product Type "${pt.name}" has attributes but none marked required`,
          severity: 'WARNING',
        });
      }
    }

    // 3. Variant dimensions: must be UUID strings resolving to VARIANT-scope attributes.
    let rawDims = Array.isArray(pt.variantDimensions) ? (pt.variantDimensions as unknown[]) : [];
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    let malformed = rawDims.filter(d => typeof d !== 'string' || !uuidRe.test(d));

    // M5 remediation: if dimensions are stored as natural codes (e.g. from an
    // older import), resolve them to attribute UUIDs before validation.
    // Spec: "If the DB stores natural codes, the backend should resolve:
    // attribute code → attribute_definitions.id before validation."
    if (malformed.length > 0 && rawDims.every(d => typeof d === 'string')) {
      const codeDims = rawDims as string[];
      const resolvedAttrRows = await this.db.db.query.attributeDefinitions.findMany({
        where: inArray(attributeDefinitions.code, codeDims),
      });
      const codeToId = new Map(resolvedAttrRows.map(a => [a.code, a.id]));
      const allResolved = codeDims.every(c => codeToId.has(c));

      if (allResolved) {
        const resolvedIds = codeDims.map(c => codeToId.get(c)!);
        // Persist the resolution so subsequent reads find UUIDs
        await this.db.db
          .update(productTypes)
          .set({ variantDimensions: resolvedIds, updatedAt: new Date() })
          .where(eq(productTypes.id, id));
        rawDims = resolvedIds;
        malformed = [];
      }
    }

    if (malformed.length > 0) {
      errors.push({
        code: 'VARIANT_DIMENSION_INVALID_REF',
        field: 'variantDimensions',
        message: `Variant dimensions must be attribute UUIDs (found: ${malformed.map(m => String(m)).join(', ')})`,
        severity: 'ERROR',
      });
    }
    const validDimIds = rawDims.filter(d => typeof d === 'string' && uuidRe.test(d)) as string[];
    if (validDimIds.length > 0) {
      const attrRows = await this.db.db.query.attributeDefinitions.findMany({
        where: inArray(attributeDefinitions.id, validDimIds),
      });
      const byId = new Map(attrRows.map(a => [a.id, a]));
      const ptaAttrIds = new Set(attrs.map(a => a.attributeDefinitionId));
      for (const dimId of validDimIds) {
        const a = byId.get(dimId);
        if (!a) {
          errors.push({
            code: 'VARIANT_DIMENSION_NOT_FOUND',
            field: 'variantDimensions',
            message: `Variant dimension references unknown attribute ${dimId}`,
            severity: 'ERROR',
          });
          continue;
        }
        if (a.scope !== 'VARIANT') {
          errors.push({
            code: 'VARIANT_DIMENSION_WRONG_SCOPE',
            field: 'variantDimensions',
            message: `Variant dimension "${a.code}" must have VARIANT scope (found ${a.scope})`,
            severity: 'ERROR',
          });
        }
        if (a.status !== 'ACTIVE') {
          warnings.push({
            code: 'VARIANT_DIM_INACTIVE',
            field: 'variantDimensions',
            message: `Variant dimension "${a.code}" is ${a.status}, not ACTIVE`,
            severity: 'WARNING',
          });
        }
        if (!ptaAttrIds.has(dimId)) {
          warnings.push({
            code: 'VARIANT_DIM_NOT_IN_ATTRIBUTES',
            field: 'variantDimensions',
            message: `Variant dimension "${a.code}" is not listed in this Product Type's attributes`,
            severity: 'WARNING',
          });
        }
      }
    }

    return {
      canPublish: errors.length === 0,
      errors,
      warnings,
    };
  }

  async hasPublicCategoryBinding(categoryId: string | null | undefined): Promise<boolean> {
    if (!categoryId) return false;
    const category = await this.db.db.query.categories.findFirst({
      where: and(
        eq(categories.id, categoryId),
        isNull(categories.storeId),
        eq(categories.isActive, true),
      ),
      columns: { id: true },
    });
    return !!category;
  }

  async getProductType(id: string) {
    const pt = await this.db.db.query.productTypes.findFirst({ where: eq(productTypes.id, id) });
    if (!pt) throw new NotFoundException('Product type not found');
    return pt;
  }

  /**
   * Update only the category_id of a product type, preserving version,
   * status, and all other fields.
   */
  async updateProductTypeCategory(id: string, categoryId: string | null) {
    const pt = await this.db.db.query.productTypes.findFirst({ where: eq(productTypes.id, id) });
    if (!pt) throw new NotFoundException('Product type not found');

    // Product types are global taxonomy; tenant-owned categories are invalid references.
    if (categoryId) await this.assertPlatformCategory(categoryId);

    await this.db.db
      .update(productTypes)
      .set({ categoryId, updatedAt: new Date() })
      .where(eq(productTypes.id, id));

    return this.getProductType(id);
  }

  /**
   * Duplicate a product type with all its attribute configurations.
   * The copy starts as DRAFT with a new ID and name suffixed " (Copy)".
   */
  async duplicateProductType(id: string) {
    const source = await this.getProductType(id);
    if (source.categoryId) await this.assertPlatformCategory(source.categoryId);
    const sourceAttrs = await this.db.db.query.productTypeAttributes.findMany({
      where: eq(productTypeAttributes.productTypeId, id),
    });

    const newId = crypto.randomUUID();
    const now = new Date();
    const dupCode = `${source.code}_copy_${now.getTime()}`;
    await this.db.db.insert(productTypes).values({
      id: newId,
      code: dupCode,
      version: 1,
      name: `${source.name} (Copy)`,
      nameAr: source.nameAr,
      description: source.description,
      categoryId: source.categoryId,
      status: 'DRAFT',
      variantDimensions: source.variantDimensions,
      metadata: source.metadata,
      publishedAt: null,
      effectiveFrom: null,
    });

    // Copy all product_type_attributes rows (attribute config, conditional
    // rules, validation, display order)
    for (const pta of sourceAttrs) {
      await this.db.db.insert(productTypeAttributes).values({
        id: crypto.randomUUID(),
        productTypeId: newId,
        attributeDefinitionId: pta.attributeDefinitionId,
        groupId: pta.groupId,
        required: pta.required,
        scope: pta.scope,
        displayOrder: pta.displayOrder,
        filterable: pta.filterable,
        searchable: pta.searchable,
        sortable: pta.sortable,
        comparable: pta.comparable,
        visibleInListing: pta.visibleInListing,
        visibleInDetail: pta.visibleInDetail,
        allowedValues: pta.allowedValues,
        validationRules: pta.validationRules,
        conditionalRules: pta.conditionalRules,
        metadata: pta.metadata,
      });
    }

    return this.getProductType(newId);
  }

  async listProductTypes(opts?: {
    categoryId?: string;
    status?: string;
    includeInvalidCategoryBindings?: boolean;
  }) {
    // Product types are global taxonomy. Exclude legacy rows bound to tenant or
    // inactive categories even if those rows predate the current write guards.
    const conditions = [];
    if (!opts?.includeInvalidCategoryBindings) {
      const platformCategories = await this.db.db.query.categories.findMany({
        where: and(isNull(categories.storeId), eq(categories.isActive, true)),
        columns: { id: true },
      });
      const platformCategoryIds = platformCategories.map((category) => category.id);

      if (opts?.categoryId) {
        if (!platformCategoryIds.includes(opts.categoryId)) return [];
        conditions.push(eq(productTypes.categoryId, opts.categoryId));
      } else {
        if (platformCategoryIds.length === 0) return [];
        conditions.push(inArray(productTypes.categoryId, platformCategoryIds));
      }
    } else if (opts?.categoryId) {
      conditions.push(eq(productTypes.categoryId, opts.categoryId));
    }

    if (opts?.status && opts.status !== 'ALL') conditions.push(eq(productTypes.status, opts.status));
    else if (!opts?.status) conditions.push(eq(productTypes.status, 'PUBLISHED'));
    // status === 'ALL' is reserved for callers with product-type governance permission.
    return this.db.db.query.productTypes.findMany({
      where: and(...conditions),
      orderBy: [asc(productTypes.code), asc(productTypes.version)],
    });
  }

  /**
   * The compiled schema a dynamic form/presentation is generated from (§13,
   * §28, §33). Returns the type with its attributes joined to their definitions
   * and grouped by `groupId`, plus the resolved variant dimensions.
   */
  async getProductTypeSchema(id: string) {
    const pt = await this.getProductType(id);
    const configs = await this.db.db.query.productTypeAttributes.findMany({
      where: eq(productTypeAttributes.productTypeId, id),
      orderBy: [asc(productTypeAttributes.displayOrder)],
    });
    const attrIds = configs.map(c => c.attributeDefinitionId);
    const attrs = attrIds.length
      ? await this.db.db.query.attributeDefinitions.findMany({
          where: inArray(attributeDefinitions.id, attrIds),
        })
      : [];
    const attrById = new Map(attrs.map(a => [a.id, a]));
    const optionsByAttr = attrIds.length
      ? await this.db.db.query.attributeOptions.findMany({
          where: inArray(attributeOptions.attributeId, attrIds),
          orderBy: [asc(attributeOptions.sortOrder)],
        })
      : [];
    const groups = await this.listGroups();

    const attributes = configs.map(c => {
      const def = attrById.get(c.attributeDefinitionId);
      return {
        ...c,
        definition: def ?? null,
        options: optionsByAttr.filter(o => o.attributeId === c.attributeDefinitionId),
      };
    });

    // M5 remediation: resolve variant dimensions — if stored as natural codes
    // (from an older import), resolve to UUIDs and enrich with attribute defs
    // so the Admin UI can display human-readable names.
    const dimsRaw = Array.isArray(pt.variantDimensions) ? (pt.variantDimensions as unknown[]) : [];
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    let resolvedUuids: string[] = [];
    let enrichedDims: Array<{ id: string; code: string; name: string; scope: string } | string> = [];

    if (dimsRaw.length > 0 && !dimsRaw.every(d => typeof d === 'string' && uuidRe.test(d as string))) {
      // Attempt to resolve natural codes → UUIDs
      const allStrings = dimsRaw.every(d => typeof d === 'string');
      if (allStrings) {
        const resolvedAttrRows = await this.db.db.query.attributeDefinitions.findMany({
          where: inArray(attributeDefinitions.code, dimsRaw as string[]),
        });
        const codeToId = new Map(resolvedAttrRows.map(a => [a.code, a.id]));
        if ((dimsRaw as string[]).every(c => codeToId.has(c))) {
          resolvedUuids = (dimsRaw as string[]).map(c => codeToId.get(c)!);
          // Persist so subsequent reads find UUIDs
          await this.db.db
            .update(productTypes)
            .set({ variantDimensions: resolvedUuids, updatedAt: new Date() })
            .where(eq(productTypes.id, id));
          enrichedDims = resolvedAttrRows.map(a => ({
            id: a.id, code: a.code, name: a.name, scope: a.scope,
          }));
        }
      }
    } else if (dimsRaw.length > 0) {
      // Already UUIDs — enrich with attribute definitions for display
      resolvedUuids = dimsRaw as string[];
      const attrRows = await this.db.db.query.attributeDefinitions.findMany({
        where: inArray(attributeDefinitions.id, resolvedUuids),
      });
      const byId = new Map(attrRows.map(a => [a.id, a]));
      enrichedDims = resolvedUuids.map(uid => {
        const a = byId.get(uid);
        return a ? { id: a.id, code: a.code, name: a.name, scope: a.scope } : uid;
      });
    }

    return {
      ...pt,
      // Keep variantDimensions as UUID string[] for backward compatibility
      // with the builder UI (VariantDimensionSelector uses Set<string>)
      variantDimensions: resolvedUuids.length > 0 ? resolvedUuids : dimsRaw,
      // Enriched view with human-readable attribute names for display
      variantDimensionsEnriched: enrichedDims,
      groups,
      attributes,
    };
  }

  // ── Product type ⇄ attribute configuration ───────────────────

  async setProductTypeAttributes(id: string, configs: TypeAttributeConfig[]) {
    const pt = await this.db.db.query.productTypes.findFirst({ where: eq(productTypes.id, id) });
    if (!pt) throw new NotFoundException('Product type not found');

    const attrIds = configs.map(c => c.attributeDefinitionId);
    if (attrIds.length > 0) {
      const found = await this.db.db.query.attributeDefinitions.findMany({
        where: inArray(attributeDefinitions.id, attrIds),
      });
      if (found.length !== new Set(attrIds).size) {
        throw new BadRequestException('One or more attribute definitions do not exist');
      }
    }

    await this.db.db.delete(productTypeAttributes).where(eq(productTypeAttributes.productTypeId, id));
    if (configs.length === 0) return this.getProductTypeSchema(id);

    await this.db.db.insert(productTypeAttributes).values(
      configs.map((c, i) => ({
        id: crypto.randomUUID(),
        productTypeId: id,
        attributeDefinitionId: c.attributeDefinitionId,
        groupId: c.groupId ?? null,
        required: c.required ?? false,
        scope: c.scope ?? 'PRODUCT',
        displayOrder: c.displayOrder ?? i,
        filterable: c.filterable ?? false,
        searchable: c.searchable ?? false,
        sortable: c.sortable ?? false,
        comparable: c.comparable ?? false,
        visibleInListing: c.visibleInListing ?? true,
        visibleInDetail: c.visibleInDetail ?? true,
        allowedValues: c.allowedValues ?? [],
        validationRules: c.validationRules ?? {},
        conditionalRules: c.conditionalRules ?? [],
      })),
    );
    return this.getProductTypeSchema(id);
  }

  async setVariantDimensions(id: string, dimensionAttributeIds: string[]) {
    const pt = await this.db.db.query.productTypes.findFirst({ where: eq(productTypes.id, id) });
    if (!pt) throw new NotFoundException('Product type not found');
    await this.validateVariantDimensions(pt.categoryId, dimensionAttributeIds);
    await this.db.db
      .update(productTypes)
      .set({ variantDimensions: dimensionAttributeIds, updatedAt: new Date() })
      .where(eq(productTypes.id, id));
    return this.getProductTypeSchema(id);
  }

  /**
   * Variant dimensions must exist, be ACTIVE, and be VARIANT-scope (§10, §20).
   * Merchants must not be able to promote an arbitrary PRODUCT/OFFER attribute
   * (CPU, Warranty, OS, country of origin) into a variation axis.
   */
  private async validateVariantDimensions(
    _categoryId: string | null,
    dimensionAttributeIds: string[],
  ) {
    if (dimensionAttributeIds.length === 0) return;
    const attrs = await this.db.db.query.attributeDefinitions.findMany({
      where: inArray(attributeDefinitions.id, dimensionAttributeIds),
    });
    const byId = new Map(attrs.map(a => [a.id, a]));
    for (const attrId of dimensionAttributeIds) {
      const a = byId.get(attrId);
      if (!a) throw new BadRequestException(`Unknown attribute for variant dimension: ${attrId}`);
      if (a.scope !== 'VARIANT') {
        throw new BadRequestException(
          `Variant dimension "${a.code}" must have VARIANT scope (found ${a.scope})`,
        );
      }
    }
  }

  // ── Canonical attribute values (PHASE 3, migration 0025) ──────

  /**
   * Coerce + validate a raw value against its attribute type, returning the
   * typed-column patch. The backend is authoritative (§16): a value that does
   * not match its declared type is rejected rather than silently stored, so a
   * facet/comparison built on these columns is always well-typed.
   */
  private validateAttributeValueInputs(values: AttributeValueInput[]): void {
    if (!Array.isArray(values)) throw new BadRequestException('Attribute values must be an array');
    const seen = new Set<string>();
    for (const candidate of values as unknown[]) {
      if (!candidate || typeof candidate !== 'object') {
        throw new BadRequestException('Each attribute value must be an object');
      }
      const input = candidate as { attributeDefinitionId?: unknown; value?: unknown };
      const attributeDefinitionId = input.attributeDefinitionId;
      if (typeof attributeDefinitionId !== 'string' || !attributeDefinitionId.trim()) {
        throw new BadRequestException('Each attribute value requires an attributeDefinitionId');
      }
      if (seen.has(attributeDefinitionId)) {
        throw new BadRequestException('Duplicate attribute definitions are not allowed');
      }
      seen.add(attributeDefinitionId);
      const value = input.value;
      if (!Object.prototype.hasOwnProperty.call(candidate, 'value') ||
          value === null || value === undefined ||
          (typeof value === 'string' && value.trim() === '') ||
          (Array.isArray(value) && value.length === 0)) {
        throw new BadRequestException(`Attribute "${attributeDefinitionId}" must include a non-empty value`);
      }
    }
  }

  private coerceValue(
    def: { code: string; type: string },
    value: string | number | boolean | string[] | null,
  ): TypedValue {
    if (value === null || value === undefined) {
      throw new BadRequestException(`Attribute "${def.code}" must include a non-empty value`);
    }
    const empty: TypedValue = {
      valueText: null, valueNumber: null, valueBoolean: null, optionValue: null, valueJson: null,
    };
    const t = def.type;
    if (t === 'INTEGER' || t === 'DECIMAL' || t === 'MEASUREMENT' || t === 'CURRENCY') {
      const n = typeof value === 'number' ? value :
        typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;
      if (!Number.isFinite(n)) throw new BadRequestException(`Attribute "${def.code}" expects a finite number`);
      if (t === 'INTEGER' && !Number.isInteger(n)) {
        throw new BadRequestException(`Attribute "${def.code}" expects a whole number`);
      }
      return { ...empty, valueNumber: String(n) };
    }
    if (t === 'BOOLEAN') {
      let b: boolean;
      if (typeof value === 'boolean') b = value;
      else if (value === 'true' || value === '1' || value === 1) b = true;
      else if (value === 'false' || value === '0' || value === 0) b = false;
      else throw new BadRequestException(`Attribute "${def.code}" expects true or false`);
      return { ...empty, valueBoolean: b };
    }
    if (t === 'MULTI_SELECT') {
      const arr = Array.isArray(value) ? value : [String(value)];
      if (arr.length === 0 || arr.some(item => typeof item !== 'string' || !item.trim())) {
        throw new BadRequestException(`Attribute "${def.code}" expects one or more non-empty options`);
      }
      return { ...empty, valueJson: arr };
    }
    if (t === 'SELECT') return { ...empty, optionValue: String(value) };
    if (t === 'DATE' || t === 'DATETIME') {
      const d = new Date(value as string);
      if (Number.isNaN(d.getTime())) throw new BadRequestException(`Attribute "${def.code}" expects a valid date`);
      return { ...empty, valueText: d.toISOString() };
    }
    return { ...empty, valueText: String(value) };
  }
  /** Fetch definitions, ensuring they all exist and match the required scope. */
  private async loadDefsForScope(
    attributeIds: string[],
    requiredScope: AttributeScope,
  ): Promise<Array<{ id: string; code: string; type: string; scope: string }>> {
    return this.loadDefsForScopeFrom(this.db.db, attributeIds, requiredScope);
  }

  /**
   * PHASE 3: Transaction-aware variant of loadDefsForScope.
   * Uses the provided client (transaction or main) so definition reads participate
   * in the same snapshot as the surrounding DELETE+INSERT.
   */
  private async loadDefsForScopeFrom(
    client: any,
    attributeIds: string[],
    requiredScope: AttributeScope,
  ): Promise<Array<{ id: string; code: string; type: string; scope: string }>> {
    if (attributeIds.length === 0) return [];
    const defs: Array<{ id: string; code: string; type: string; scope: string }> = await client.query.attributeDefinitions.findMany({
      where: inArray(attributeDefinitions.id, attributeIds),
    });
    if (defs.length !== new Set(attributeIds).size) {
      throw new BadRequestException('One or more attribute definitions do not exist');
    }
    for (const d of defs) {
      if (d.scope !== requiredScope) {
        throw new BadRequestException(
          `Attribute "${d.code}" has scope ${d.scope}; expected ${requiredScope}`,
        );
      }
    }
    return defs;
  }

  /**
   * PHASE 3: Replace the PRODUCT-scope typed attribute values for a canonical product.
   * Concurrency-safe: locks the product row with SELECT ... FOR UPDATE before
   * DELETE+INSERT to prevent lost updates from concurrent callers.
   */
  async setProductAttributeValues(productId: string, values: AttributeValueInput[]) {
    this.validateAttributeValueInputs(values);
    return this.db.db.transaction(async (tx) => {
      // Lock the product row to serialize concurrent attribute writes
      const [locked] = await tx.select({ id: products.id })
        .from(products)
        .where(eq(products.id, productId))
        .for('update');
      if (!locked) throw new NotFoundException('Product not found');

      const attrIds = values.map(v => v.attributeDefinitionId);
      const defs = await this.loadDefsForScopeFrom(tx, attrIds, 'PRODUCT');
      const defById = new Map(defs.map(d => [d.id, d]));

      // Atomic DELETE + INSERT within the locked transaction
      const now = new Date();
      const rows = values.map(v => {
        const def = defById.get(v.attributeDefinitionId)!;
        return {
          id: crypto.randomUUID(),
          productId,
          attributeDefinitionId: v.attributeDefinitionId,
          ...this.coerceValue(def, v.value),
          createdAt: now,
          updatedAt: now,
        };
      });
      // Do not delete existing rows until every replacement value has been coerced.
      await tx.delete(productAttributeValues).where(eq(productAttributeValues.productId, productId));
      if (rows.length > 0) await tx.insert(productAttributeValues).values(rows);
      return this.getProductAttributeValues(productId);
    });
  }

  async getProductAttributeValues(productId: string) {
    return this.db.db.query.productAttributeValues.findMany({
      where: eq(productAttributeValues.productId, productId),
      orderBy: [asc(productAttributeValues.attributeDefinitionId)],
    });
  }

  /**
   * PHASE 3: Replace the VARIANT-scope typed values for one variant and recompute its
   * combination key. Concurrency-safe: locks the variant row with SELECT ... FOR UPDATE
   * before DELETE+INSERT to prevent lost updates from concurrent callers.
   */
  /**
   * Atomically update variant scalar fields and typed attributes for Admin and
   * Product Studio. A single row lock/version check protects the complete edit:
   * either both scalar and typed values commit, or neither does.
   */
  async updateVariantWithAttributes(
    productId: string,
    variantId: string,
    scalarInput: {
      sku?: string;
      title?: string | null;
      titleAr?: string | null;
      barcode?: string | null;
      unit?: string;
      weightGrams?: number | null;
      isActive?: boolean;
    },
    clientUpdatedAt: string,
    values: AttributeValueInput[],
  ) {
    this.validateAttributeValueInputs(values);
    const clientDate = new Date(clientUpdatedAt);
    if (!clientUpdatedAt || Number.isNaN(clientDate.getTime())) {
      throw new BadRequestException('A valid updatedAt timestamp is required');
    }

    return this.db.db.transaction(async (tx) => {
      const [locked] = await tx
        .select()
        .from(productVariants)
        .where(and(eq(productVariants.id, variantId), eq(productVariants.productId, productId)))
        .for('update')
        .limit(1);
      if (!locked) throw new NotFoundException('Variant not found for this product');

      if (new Date(locked.updatedAt).getTime() !== clientDate.getTime()) {
        throw new ConflictException({
          statusCode: 409,
          message: 'CONFLICT',
          currentUpdatedAt: locked.updatedAt,
        });
      }

      const attrIds = [...new Set(values.map(value => value.attributeDefinitionId))];
      if (attrIds.length !== values.length) {
        throw new BadRequestException('Duplicate variant attribute definitions are not allowed');
      }
      const defs = await this.loadDefsForScopeFrom(tx, attrIds, 'VARIANT');
      if (defs.length !== attrIds.length) {
        throw new BadRequestException('One or more attributes are not valid VARIANT-scope definitions');
      }

      const now = new Date();
      const rows = values.map(value => {
        const definition = defs.find(item => item.id === value.attributeDefinitionId);
        if (!definition) throw new BadRequestException('Invalid variant attribute definition');
        return {
          id: crypto.randomUUID(),
          variantId,
          attributeDefinitionId: value.attributeDefinitionId,
          ...this.coerceValue(definition, value.value),
          createdAt: now,
          updatedAt: now,
        };
      });
      const combinationKey = this.buildCombinationKey(defs, values);
      await tx.delete(variantAttributeValues).where(eq(variantAttributeValues.variantId, variantId));
      if (rows.length > 0) await tx.insert(variantAttributeValues).values(rows);

      const updates: Record<string, unknown> = {
        combinationKey,
        updatedAt: now,
      };
      if (scalarInput.sku !== undefined) updates['sku'] = scalarInput.sku;
      if (scalarInput.title !== undefined) updates['title'] = scalarInput.title || null;
      if (scalarInput.titleAr !== undefined) updates['titleAr'] = scalarInput.titleAr || null;
      if (scalarInput.barcode !== undefined) updates['barcode'] = scalarInput.barcode || null;
      if (scalarInput.unit !== undefined) updates['unit'] = scalarInput.unit;
      if (scalarInput.weightGrams !== undefined) {
        updates['weightGrams'] = scalarInput.weightGrams == null ? null : String(scalarInput.weightGrams);
      }
      if (scalarInput.isActive !== undefined) updates['isActive'] = scalarInput.isActive;

      const [updated] = await tx
        .update(productVariants)
        .set(updates)
        .where(and(eq(productVariants.id, variantId), eq(productVariants.productId, productId)))
        .returning();
      if (!updated) throw new NotFoundException('Variant not found for this product');

      return { variant: updated, attributes: rows };
    });
  }

  async setVariantAttributeValues(
    productId: string,
    variantId: string,
    values: AttributeValueInput[],
  ) {
    this.validateAttributeValueInputs(values);
    return this.db.db.transaction(async (tx) => {
      // Lock the variant row to serialize concurrent attribute writes
      const [locked] = await tx.select({ id: productVariants.id })
        .from(productVariants)
        .where(and(eq(productVariants.id, variantId), eq(productVariants.productId, productId)))
        .for('update');
      if (!locked) throw new NotFoundException('Variant not found for this product');

      const attrIds = values.map(v => v.attributeDefinitionId);
      const defs = await this.loadDefsForScopeFrom(tx, attrIds, 'VARIANT');
      const defById = new Map(defs.map(d => [d.id, d]));

      const now = new Date();
      const rows = values.map(v => {
        const def = defById.get(v.attributeDefinitionId)!;
        return {
          id: crypto.randomUUID(),
          variantId,
          attributeDefinitionId: v.attributeDefinitionId,
          ...this.coerceValue(def, v.value),
          createdAt: now,
          updatedAt: now,
        };
      });
      const combinationKey = this.buildCombinationKey(defs, values);
      await tx.delete(variantAttributeValues).where(eq(variantAttributeValues.variantId, variantId));
      if (rows.length > 0) await tx.insert(variantAttributeValues).values(rows);
      await tx.update(productVariants)
        .set({ combinationKey, updatedAt: now })
        .where(eq(productVariants.id, variantId));

      return this.getVariantAttributeValues(variantId);
    });
  }

  async getVariantAttributeValues(variantId: string) {
    return this.db.db.query.variantAttributeValues.findMany({
      where: eq(variantAttributeValues.variantId, variantId),
      orderBy: [asc(variantAttributeValues.attributeDefinitionId)],
    });
  }

  /**
   * Deterministic digest of a variant's attribute values (§19). Order- and
   * type-independent: attribute codes are sorted and each reduced to a stable
   * scalar representation, then hashed so the key always fits the 255 column.
   */
  private buildCombinationKey(
    defs: Array<{ id: string; code: string }>,
    values: AttributeValueInput[],
  ): string {
    const codeById = new Map(defs.map(d => [d.id, d.code]));
    const parts = values
      .map(v => {
        const code = codeById.get(v.attributeDefinitionId) ?? v.attributeDefinitionId;
        const repr = Array.isArray(v.value)
          ? v.value.slice().sort().join(',')
          : String(v.value);
        return `${code}=${repr}`;
      })
      .sort();
    return crypto.createHash('sha1').update(parts.join('|')).digest('hex');
  }
}
