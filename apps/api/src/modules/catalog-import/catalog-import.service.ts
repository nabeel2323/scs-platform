import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { DatabaseService } from '../../common/database/database.service';
import { StorageService } from '../../common/storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { catalogImports, catalogImportErrors } from './catalog-import.schema';
import { brands, categories, products, productVariants, productSources } from '../catalog/catalog.schema';
import { attributeDefinitions, attributeOptions, productTypes } from '../catalog/catalog.taxonomy.schema';
import ExcelJS from 'exceljs';
import { and, eq, isNull, desc } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { ExcelParserService, type ParsedWorkbook } from './excel-parser.service';
import { ExcelValidatorService, type ExistingDataSnapshot, type ImportError } from './excel-validator.service';
import { ExcelResolverService, type ResolvedReferences } from './excel-resolver.service';
import { ExcelPlannerService, type ImportPlan, type PlanEntry, type ExistingEntityMap } from './excel-planner.service';
import { ExcelExecutorService, type ExecutionResult, type StructuredError, VARCHAR_LIMITS } from './excel-executor.service';
import { TemplateGeneratorService } from './template-generator.service';
import { CatalogTaxonomyService } from '../catalog/catalog.taxonomy.service';

/** Extended result with publishability info per Catalog Governance §21. */
export interface ImportExecutionResult extends ExecutionResult {
  publishability: PublishabilityReport;
}

/** Per-product-type publishability breakdown after import. */
export interface PublishabilityReport {
  totalProductTypes: number;
  publishable: number;
  notPublishable: number;
  details: Array<{
    code: string;
    name: string;
    canPublish: boolean;
    errors: Array<{ code: string; message: string }>;
  }>;
}

/** Preview-safe publishability summary (Phase 11) — computed from workbook
 *  data and validation errors without touching the database. */
export interface PreviewPublishability {
  totalProductTypes: number;
  publishable: number;
  notPublishable: number;
  warnings: number;
  details: Array<{
    code: string;
    name: string;
    canPublish: boolean;
    errors: string[];
  }>;
}

/**
 * Orchestrates the catalog import pipeline:
 *   upload → parse → validate → resolve → plan → preview → execute → report
 *
 * Each import job is tracked in the `catalog_imports` table with status
 * transitions and row-level errors stored in `catalog_import_errors`.
 */

const UPLOAD_BUCKET = process.env['S3_UPLOADS_BUCKET'] || 'scs-uploads';

type CatalogImportCaller = {
  sub: string;
  role: string;
  activeOrg?: string | null;
};

@Injectable()
export class CatalogImportService {
  private readonly logger = new Logger(CatalogImportService.name);

  /** In-memory cache of plans/errors keyed by import ID (for preview before execute). */
  private readonly planCache = new Map<string, { plan: ImportPlan; refs: ResolvedReferences; errors: ImportError[]; previewPublishability?: PreviewPublishability }>();

  constructor(
    private readonly db: DatabaseService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly parser: ExcelParserService,
    private readonly validator: ExcelValidatorService,
    private readonly resolver: ExcelResolverService,
    private readonly planner: ExcelPlannerService,
    private readonly executor: ExcelExecutorService,
    private readonly templateGenerator: TemplateGeneratorService,
    private readonly taxonomyService: CatalogTaxonomyService,
  ) {}

  private assertCaller(caller: CatalogImportCaller): void {
    if (
      !caller ||
      typeof caller.sub !== 'string' ||
      caller.sub.trim().length === 0 ||
      typeof caller.role !== 'string' ||
      caller.role.trim().length === 0
    ) {
      throw new ForbiddenException('Authenticated catalog import actor context is required');
    }
  }

  private withUserActor<T>(
    caller: CatalogImportCaller,
    operation: () => Promise<T>,
  ): Promise<T> {
    this.assertCaller(caller);
    return this.db.withActorContext(
      {
        actorKind: 'user',
        actorId: caller.sub,
        actorRole: caller.role,
        activeOrgId: typeof caller.activeOrg === 'string' ? caller.activeOrg : null,
      },
      operation,
    );
  }

  private withAuditActor<T>(
    caller: CatalogImportCaller,
    operation: () => Promise<T>,
  ): Promise<T> {
    this.assertCaller(caller);
    return this.db.withActorContext(
      {
        actorKind: 'audit',
        actorId: caller.sub,
        actorRole: caller.role,
        activeOrgId: typeof caller.activeOrg === 'string' ? caller.activeOrg : null,
      },
      operation,
    );
  }

  // ── Upload ────────────────────────────────────────────────────

  async upload(
    file: { buffer: Buffer; originalName: string; size: number },
    caller: CatalogImportCaller,
  ) {
    // Reject an untrusted/malformed actor before the object-storage side effect.
    this.assertCaller(caller);
    const storageKey = `catalog-imports/${randomUUID()}/${file.originalName}`;

    await this.storage.putObject({
      bucket: UPLOAD_BUCKET,
      key: storageKey,
      body: file.buffer,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const id = randomUUID();
    await this.withUserActor(caller, async () => {
      await this.db.db.insert(catalogImports).values({
        id,
        fileName: file.originalName,
        fileSize: file.size,
        fileType: 'XLSX',
        storageKey,
        importType: 'FULL_CATALOG',
        status: 'UPLOADED',
        uploadedBy: caller.sub,
      });
    });

    this.logger.log(`Import ${id} uploaded: ${file.originalName} (${file.size} bytes)`);

    // Auto-validate after upload
    await this.validate(id, caller);

    return this.withUserActor(caller, () => this.getImportDetail(id));
  }

  // ── Validate (parse → validate → resolve → plan) ──────────────

  async validate(
    importId: string,
    caller: CatalogImportCaller,
  ): Promise<{ errors: ImportError[]; plan: ImportPlan }> {
    const job = await this.withUserActor(caller, () => this.getJobOrThrow(importId));

    // Status persistence is a short actor-bound database phase.
    await this.updateStatus(importId, 'VALIDATING', caller);

    // Download file from storage
    const obj = await this.storage.getObject(UPLOAD_BUCKET, job.storageKey);
    const chunks: Uint8Array[] = [];
    for await (const chunk of obj.Body as AsyncIterable<Uint8Array>) {
      chunks.push(chunk);
    }
    const buffer = Buffer.concat(chunks);

    // 1. Parse
    await this.updateStatus(importId, 'PARSING', caller);
    const workbook = await this.parser.parse(buffer, job.fileName);

    // 2. Load existing data snapshot for validation
    const existingData = await this.withUserActor(caller, () => this.loadExistingDataSnapshot());

    // 3. Validate
    const errors = this.validator.validate(workbook, existingData);

    // 4. Resolve references
    const refs = await this.withUserActor(caller, () => this.resolver.resolve(workbook));

    // 5. Build plan
    const existingEntities = await this.withUserActor(caller, () => this.loadExistingEntityMap());
    const plan = this.planner.buildPlan(workbook, refs, existingEntities);

    // Store plan in cache with preview publishability (Phase 11)
    const previewPublishability = this.checkPreviewPublishability(workbook, errors);
    this.planCache.set(importId, { plan, refs, errors, previewPublishability });

    // Persist plan + refs snapshots for retry-without-re-upload (Phase 2)
    await this.withUserActor(caller, () => this.persistPlanSnapshot(importId, plan, refs));

    // Update import record
    const totalRows = this.countTotalRows(workbook);
    const hardErrors = errors.filter(e => e.severity === 'ERROR');

    await this.withUserActor(caller, async () => {
      await this.db.db.update(catalogImports).set({
        status: 'READY',
        totalRows,
        errorCount: hardErrors.length,
        warningCount: errors.length - hardErrors.length,
        stats: {
          summary: plan.summary,
          sheets: [...workbook.sheets.keys()],
          previewPublishability,
        } as any,
        updatedAt: new Date(),
      }).where(eq(catalogImports.id, importId));
    });

    // Replace persisted errors even when the new validation result is empty;
    // otherwise stale errors from an earlier validation survive in previews.
    await this.withUserActor(caller, () => this.storeErrors(importId, errors));

    return { errors, plan };
  }

  // ── Execute ───────────────────────────────────────────────────

  async execute(
    importId: string,
    caller: CatalogImportCaller,
    overrides?: Record<string, Record<string, Record<string, string>>>,
  ): Promise<ImportExecutionResult> {
    this.assertCaller(caller);
    const cached = await this.loadPlanSnapshot(importId, caller);
    // Never apply request-specific overrides to the instance-shared cache object.
    // Concurrent requests on this API instance can receive the same cached plan;
    // a request that later loses the READY claim must not mutate the winner's plan.
    const plan: ImportPlan = structuredClone(cached.plan);
    const refs: ResolvedReferences = structuredClone(cached.refs);

    // Apply interactive corrections (if any) before executing
    if (overrides && Object.keys(overrides).length > 0) {
      const applied = this.applyOverrides(plan, overrides);
      const remaining = this.validateOverrideLengths(plan);
      if (remaining.length > 0) {
        throw new BadRequestException(
          `Overrides still have ${remaining.length} violation(s): ${remaining.join('; ')}`,
        );
      }
      this.logger.log(`Applied ${applied} override(s) to import ${importId}`);
    }

    // Claim execution with a single conditional transition. Two API instances
    // racing on the same READY import cannot both enter the executor.
    const claimed = await this.withUserActor(caller, async () =>
      this.db.db.update(catalogImports).set({
        status: 'IMPORTING',
        startedAt: new Date(),
        updatedAt: new Date(),
      }).where(and(eq(catalogImports.id, importId), eq(catalogImports.status, 'READY')))
        .returning({ id: catalogImports.id }),
    );
    if (claimed.length === 0) {
      throw new ConflictException('Import is not READY or is already being executed');
    }

    try {
      const result = await this.executor.execute(plan, refs, caller);

      // Catalog Governance §21: post-import publishability check. After the
      // transaction commits, validate every product type that was created or
      // updated so the admin knows which ones can be published immediately.
      const publishability = await this.withUserActor(caller, () => this.checkPublishability(plan, refs));

      const hasErrors = result.rejected > 0 || result.skipped > 0 || result.errors.length > 0;
      const status = (hasErrors ? 'COMPLETED_WITH_ERRORS' : 'COMPLETED')
        .slice(0, CatalogImportService.STATUS_MAX_LEN);

      await this.withUserActor(caller, async () => {
        await this.db.db.update(catalogImports).set({
          status,
          processedRows: result.created + result.updated + result.unchanged + result.rejected + result.skipped,
          createdRows: result.created,
          updatedRows: result.updated,
          unchangedRows: result.unchanged,
          rejectedRows: result.rejected,
          skippedRows: result.skipped,
          completedAt: new Date(),
          updatedAt: new Date(),
        }).where(eq(catalogImports.id, importId));
      });

      // Audit
      await this.withAuditActor(caller, () => this.audit.record({
        actorType: 'ADMIN',
        actorId: caller.sub,
        action: 'CATALOG_IMPORT_EXECUTED',
        resource: 'catalog_import',
        resourceId: importId,
        metadata: {
          created: result.created,
          updated: result.updated,
          unchanged: result.unchanged,
          rejected: result.rejected,
        },
      }));

      // Store structured execution errors (Phase 2)
      if (result.structuredErrors?.length) {
        await this.withUserActor(caller, () => this.storeExecutionErrors(importId, result.structuredErrors));
      }

      // Persist plan + refs for retry support
      await this.withUserActor(caller, () => this.persistPlanSnapshot(importId, plan, refs));

      // Clear in-memory cache
      this.planCache.delete(importId);

      this.logger.log(`Import ${importId} completed: ${result.created} created, ${result.updated} updated, ${result.rejected} rejected, ${result.skipped} skipped`);

      // Exclude non-serializable Map from API response
      const { entityOutcomes, ...serializableResult } = result;
      return {
        ...serializableResult,
        publishability,
      } as Omit<typeof result, 'entityOutcomes'> & { publishability: PublishabilityReport };
    } catch (err) {
      await this.updateStatus(importId, 'FAILED', caller);
      // Persist plan for retry even on failure in its own short actor scope.
      await this.withUserActor(caller, () => this.persistPlanSnapshot(importId, plan, refs));
      this.logger.error(`Import ${importId} failed: ${err}`);
      throw err;
    }
  }

  /**
   * Mapping from error sheet/entity names to ImportPlan keys.
   */
  private static readonly ENTITY_PLAN_KEYS: Record<string, keyof ImportPlan> = {
    categories: 'categories',
    brands: 'brands',
    attribute_groups: 'attributeGroups',
    attributes: 'attributes',
    attribute_options: 'attributeOptions',
    product_types: 'productTypes',
    product_type_attributes: 'productTypeAttributes',
    products: 'products',
    variants: 'variants',
  };

  /**
   * Apply interactive overrides to a cached plan.
   * Overrides format: { [entityType]: { [externalKey]: { [field]: newValue } } }
   * Returns the number of plan entries patched.
   */
  private applyOverrides(
    plan: ImportPlan,
    overrides: Record<string, Record<string, Record<string, string>>>,
  ): number {
    let applied = 0;
    for (const [entityType, keyMap] of Object.entries(overrides)) {
      const planKey = CatalogImportService.ENTITY_PLAN_KEYS[entityType];
      if (!planKey) continue;
      const entries = plan[planKey] as PlanEntry[];
      for (const entry of entries) {
        const fieldOverrides = keyMap[entry.externalKey];
        if (!fieldOverrides) continue;
        for (const [field, value] of Object.entries(fieldOverrides)) {
          entry.data[field] = value;
          applied++;
        }
      }
    }
    return applied;
  }

  /**
   * Re-validate string lengths after overrides are applied.
   * Returns an array of human-readable violation descriptions (empty = all good).
   */
  private validateOverrideLengths(plan: ImportPlan): string[] {
    const errors: string[] = [];
    const sections: Array<{ key: keyof ImportPlan; label: string }> = [
      { key: 'attributeGroups', label: 'AttributeGroup' },
      { key: 'categories', label: 'Category' },
      { key: 'brands', label: 'Brand' },
      { key: 'attributes', label: 'Attribute' },
      { key: 'attributeOptions', label: 'AttributeOption' },
      { key: 'productTypes', label: 'ProductType' },
      { key: 'productTypeAttributes', label: 'ProductTypeAttribute' },
      { key: 'products', label: 'Product' },
      { key: 'variants', label: 'Variant' },
    ];
    for (const { key, label } of sections) {
      const constraints = VARCHAR_LIMITS[key];
      if (!constraints) continue;
      for (const entry of plan[key] as PlanEntry[]) {
        if (entry.action === 'UNCHANGED') continue;
        for (const [field, maxLen] of Object.entries(constraints)) {
          const value = entry.data[field];
          if (typeof value === 'string' && value.length > maxLen) {
            errors.push(
              `${label} "${entry.externalKey}": field "${field}" is ${value.length} chars (max ${maxLen})`,
            );
          }
        }
      }
    }
    return errors;
  }

  // ── Query methods ─────────────────────────────────────────────

  async listImports(params: { limit?: number; offset?: number; status?: string }) {
    const limit = params.limit ?? 20;
    const offset = params.offset ?? 0;

    let query = this.db.db.select().from(catalogImports).$dynamic();
    if (params.status) {
      query = query.where(eq(catalogImports.status, params.status)) as typeof query;
    }
    const rows = await query.orderBy(desc(catalogImports.createdAt)).limit(limit).offset(offset);
    return rows;
  }

  async getImportDetail(importId: string) {
    const job = await this.getJobOrThrow(importId);
    return job;
  }

  async getPreview(importId: string, caller: CatalogImportCaller) {
    this.assertCaller(caller);
    const cached = await this.loadPlanSnapshot(importId, caller);
    return {
      plan: cached.plan,
      errors: cached.errors,
      publishability: cached.previewPublishability,
    };
  }

  async getErrors(importId: string) {
    const rows = await this.db.db.select().from(catalogImportErrors)
      .where(eq(catalogImportErrors.importId, importId))
      .orderBy(catalogImportErrors.rowNumber);
    return rows;
  }

  async downloadTemplate(type: string, caller: CatalogImportCaller): Promise<Buffer> {
    return this.templateGenerator.generateTemplate(type, caller);
  }

  async exportCatalog(caller: CatalogImportCaller): Promise<Buffer> {
    return this.templateGenerator.generateExport(caller);
  }

  async downloadReport(importId: string, caller: CatalogImportCaller): Promise<Buffer> {
    // Fetch persisted errors in a short user actor scope; workbook generation is in-memory and outside the DB transaction.
    const errors = await this.withUserActor(caller, () => this.getErrors(importId));
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Import Errors');
    sheet.columns = [
      { header: 'Sheet', key: 'sheet', width: 20 },
      { header: 'Row', key: 'rowNumber', width: 8 },
      { header: 'Entity', key: 'entityType', width: 20 },
      { header: 'Key', key: 'externalKey', width: 25 },
      { header: 'Field', key: 'field', width: 20 },
      { header: 'Code', key: 'errorCode', width: 20 },
      { header: 'Message', key: 'errorMessage', width: 50 },
      { header: 'Severity', key: 'severity', width: 12 },
      { header: 'Dependency', key: 'dependency', width: 30 },
      { header: 'Root Error ID', key: 'rootErrorId', width: 38 },
    ];
    for (const e of errors) {
      sheet.addRow({
        sheet: e.sheet,
        rowNumber: e.rowNumber,
        entityType: e.entityType,
        externalKey: e.externalKey,
        field: e.field,
        errorCode: e.errorCode,
        errorMessage: e.errorMessage,
        severity: e.severity === 'DEPENDENCY' ? 'DEPENDENCY' : e.severity,
        dependency: (e as any).dependency ?? '',
        rootErrorId: (e as any).rootErrorId ?? '',
      });
    }
    const buf = await workbook.xlsx.writeBuffer();
    return Buffer.from(buf);
  }

  // ── Retry ──────────────────────────────────────────────────────

  /**
   * Retry a failed import without re-uploading the file.
   * Re-validates (to rebuild the plan against current DB state) then re-executes.
   * Already-committed entities are classified as UNCHANGED by the planner.
   */
  async retry(importId: string, caller: CatalogImportCaller): Promise<ImportExecutionResult> {
    const job = await this.withUserActor(caller, () => this.getJobOrThrow(importId));
    const status = job.status;

    if (status !== 'COMPLETED_WITH_ERRORS' && status !== 'FAILED') {
      throw new BadRequestException(
        `Import ${importId} has status "${status}" and cannot be retried. ` +
        'Only COMPLETED_WITH_ERRORS or FAILED imports can be retried.',
      );
    }

    // Re-validate to rebuild plan against current DB state
    // (entities created in the first attempt will be classified as UNCHANGED)
    await this.validate(importId, caller);

    // Re-execute with the refreshed plan
    return this.execute(importId, caller);
  }

  // ── Helpers ────────────────────────────────────────────────────

  /**
   * Rehydrate the executable plan from JSONB when this request lands on a
   * different API instance or the process-local cache has been lost.
   */
  private async loadPlanSnapshot(
    importId: string,
    caller: CatalogImportCaller,
  ): Promise<{ plan: ImportPlan; refs: ResolvedReferences; errors: ImportError[]; previewPublishability?: PreviewPublishability }> {
    // Always perform an actor-scoped ownership/visibility read, even when
    // this instance happens to have a cached plan.
    const job = await this.withUserActor(caller, () => this.getJobOrThrow(importId));
    const cached = this.planCache.get(importId);
    if (cached) return cached;

    const errorRows = await this.withUserActor(caller, () =>
      this.db.db.select().from(catalogImportErrors)
        .where(eq(catalogImportErrors.importId, importId))
        .orderBy(catalogImportErrors.rowNumber),
    );
    if (!job.planSnapshot || !job.refsSnapshot) {
      throw new BadRequestException('No durable validated plan is available. Validate the import again.');
    }

    const rawRefs = job.refsSnapshot as Record<string, unknown>;
    const toMap = (key: string) => new Map(
      Object.entries((rawRefs[key] || {}) as Record<string, string>),
    );
    const rawOptions = (rawRefs['attributeOptions'] || {}) as Record<string, Record<string, string>>;
    const refs: ResolvedReferences = {
      brandIds: toMap('brandIds'),
      categoryIds: toMap('categoryIds'),
      attributeGroupIds: toMap('attributeGroupIds'),
      attributeIds: toMap('attributeIds'),
      attributeOptions: new Map(Object.entries(rawOptions).map(([code, values]) => [code, new Map(Object.entries(values))])),
      productTypeIds: toMap('productTypeIds'),
      productIds: toMap('productIds'),
      variantIds: toMap('variantIds'),
      attributeTypes: toMap('attributeTypes'),
    };
    const errors: ImportError[] = errorRows.map((row) => ({
      sheet: row.sheet || '',
      rowNumber: row.rowNumber || 0,
      entityType: row.entityType || '',
      externalKey: row.externalKey,
      field: row.field,
      errorCode: row.errorCode || '',
      errorMessage: row.errorMessage || '',
      rawValue: row.rawValue,
      suggestedFix: row.suggestedFix,
      severity: row.severity as ImportError['severity'],
    }));
    const stats = (job.stats || {}) as Record<string, unknown>;
    const restored = {
      plan: job.planSnapshot as ImportPlan,
      refs,
      errors,
      previewPublishability: stats['previewPublishability'] as PreviewPublishability | undefined,
    };
    this.planCache.set(importId, restored);
    return restored;
  }

  private async getJobOrThrow(importId: string) {
    const rows = await this.db.db.select().from(catalogImports).where(eq(catalogImports.id, importId)).limit(1);
    if (!rows[0]) throw new NotFoundException(`Import job ${importId} not found`);
    return rows[0];
  }

  /** Max length of catalog_imports.status column (varchar(30)). */
  private static readonly STATUS_MAX_LEN = 30;

  private async updateStatus(
    importId: string,
    status: string,
    caller: CatalogImportCaller,
  ): Promise<void> {
    // Safety: truncate to column limit to prevent PG 22001 transaction poisoning.
    const safe = status.slice(0, CatalogImportService.STATUS_MAX_LEN);
    await this.withUserActor(caller, async () => {
      await this.db.db.update(catalogImports)
        .set({ status: safe, updatedAt: new Date() })
        .where(eq(catalogImports.id, importId));
    });
  }

  private async storeErrors(importId: string, errors: ImportError[]): Promise<void> {
    // Delete existing errors for this import
    await this.db.db.delete(catalogImportErrors).where(eq(catalogImportErrors.importId, importId));

    // Insert new errors in batches
    const batchSize = 100;
    for (let i = 0; i < errors.length; i += batchSize) {
      const batch = errors.slice(i, i + batchSize);
      await this.db.db.insert(catalogImportErrors).values(
        batch.map(e => ({
          id: randomUUID(),
          importId,
          sheet: e.sheet,
          rowNumber: e.rowNumber,
          entityType: e.entityType,
          externalKey: e.externalKey,
          field: e.field,
          errorCode: e.errorCode,
          errorMessage: e.errorMessage,
          rawValue: e.rawValue,
          suggestedFix: e.suggestedFix,
          severity: e.severity,
        })),
      );
    }
  }

  /**
   * Store structured execution errors (Phase 2 ROOT_ERROR / DEPENDENCY_ERROR).
   * Clears previous execution errors for this import before inserting.
   */
  private async storeExecutionErrors(importId: string, errors: StructuredError[]): Promise<void> {
    await this.db.db.delete(catalogImportErrors)
      .where(eq(catalogImportErrors.importId, importId));

    const batchSize = 100;
    for (let i = 0; i < errors.length; i += batchSize) {
      const batch = errors.slice(i, i + batchSize);
      await this.db.db.insert(catalogImportErrors).values(
        batch.map(e => ({
          id: e.id,
          importId,
          sheet: e.sheet ?? null,
          rowNumber: e.rowNumber ?? null,
          entityType: e.entityType,
          externalKey: e.externalKey,
          field: e.field ?? null,
          errorCode: e.errorCode,
          errorMessage: e.errorMessage,
          rawValue: e.rawValue ?? null,
          suggestedFix: null,
          severity: e.severity,
          dependency: e.dependency ?? null,
          rootErrorId: e.rootErrorId ?? null,
          normalizedValue: e.normalizedValue ?? null,
          expected: e.expected ?? null,
          actual: e.actual ?? null,
        })),
      );
    }
  }

  /**
   * Persist the import plan and resolved references as JSONB snapshots.
   * Enables retry-without-re-upload after server restart (Phase 2).
   */
  private async persistPlanSnapshot(
    importId: string,
    plan: ImportPlan,
    refs: ResolvedReferences,
  ): Promise<void> {
    const refsObj = {
      categoryIds: Object.fromEntries(refs.categoryIds),
      brandIds: Object.fromEntries(refs.brandIds),
      attributeGroupIds: Object.fromEntries(refs.attributeGroupIds),
      attributeIds: Object.fromEntries(refs.attributeIds),
      attributeOptions: Object.fromEntries(
        [...refs.attributeOptions].map(([code, options]) => [code, Object.fromEntries(options)]),
      ),
      productTypeIds: Object.fromEntries(refs.productTypeIds),
      productIds: Object.fromEntries(refs.productIds),
      variantIds: Object.fromEntries(refs.variantIds),
      attributeTypes: Object.fromEntries(refs.attributeTypes),
    };
    await this.db.db.update(catalogImports).set({
      planSnapshot: plan as any,
      refsSnapshot: refsObj as any,
      updatedAt: new Date(),
    }).where(eq(catalogImports.id, importId));
  }

  private countTotalRows(workbook: ParsedWorkbook): number {
    let total = 0;
    for (const [, sheet] of workbook.sheets) {
      total += sheet.rowCount;
    }
    return total;
  }

  private async loadExistingDataSnapshot(): Promise<ExistingDataSnapshot> {
    const [brandRows, catRows, attrRows, _optRows, ptRows, prodRows, varRows] = await Promise.all([
      this.db.db.select({ slug: brands.slug }).from(brands),
      this.db.db.select({ slug: categories.slug, storeId: categories.storeId }).from(categories),
      this.db.db.select({ code: attributeDefinitions.code, type: attributeDefinitions.type, scope: attributeDefinitions.scope }).from(attributeDefinitions),
      this.db.db.select({ id: attributeOptions.id, attributeId: attributeOptions.attributeId, value: attributeOptions.value }).from(attributeOptions),
      this.db.db.select({ code: productTypes.code }).from(productTypes),
      this.db.db.select({ slug: products.slug, storeId: products.storeId }).from(products),
      this.db.db.select({ sku: productVariants.sku }).from(productVariants),
    ]);

    // Build attribute map with options
    const attributeMap = new Map<string, { type: string; options: Set<string>; scope: string }>();
    for (const r of attrRows) {
      attributeMap.set(r.code, { type: r.type, options: new Set(), scope: r.scope ?? 'PRODUCT' });
    }

    return {
      categorySlugs: catRows.filter(r => !r.storeId).map(r => r.slug),
      brandSlugs: brandRows.map(r => r.slug),
      attributeMap: [...attributeMap.entries()],
      productTypeCodes: ptRows.map(r => r.code),
      productSlugs: prodRows.filter(r => !r.storeId).map(r => r.slug),
      variantSkus: varRows.map(r => r.sku),
    };
  }

  private async loadExistingEntityMap(): Promise<ExistingEntityMap> {
    const [catRows, brandRows, prodRows, srcRows] = await Promise.all([
      this.db.db.select({ slug: categories.slug, name: categories.name, nameAr: categories.nameAr, description: categories.description }).from(categories).where(isNull(categories.storeId)),
      this.db.db.select({ slug: brands.slug, name: brands.name, nameAr: brands.nameAr, description: brands.description }).from(brands),
      this.db.db.select({ slug: products.slug, title: products.title, description: products.description, mpn: products.mpn }).from(products).where(isNull(products.storeId)),
      this.db.db.select({ productSlug: products.slug, sourceType: productSources.sourceType, sourceUrl: productSources.sourceUrl }).from(productSources).innerJoin(products, eq(productSources.productId, products.id)),
    ]);

    // Build source composite keys for idempotent re-import
    const sourceKeys = new Set<string>();
    for (const r of srcRows) {
      sourceKeys.add(`${r.productSlug}:${r.sourceType}:${r.sourceUrl}`);
    }

    return {
      categories: new Map(catRows.map(r => [r.slug, { name: r.name, nameAr: r.nameAr, description: r.description }])),
      brands: new Map(brandRows.map(r => [r.slug, { name: r.name, nameAr: r.nameAr, description: r.description }])),
      products: new Map(prodRows.map(r => [r.slug, { title: r.title, description: r.description, mpn: r.mpn }])),
      sources: sourceKeys,
    };
  }

  /**
   * Catalog Governance §21: after import execution, validate each product type
   * that was created or updated so the admin sees publishability counts and
   * can drill into specific validation failures.
   */
  private async checkPublishability(plan: ImportPlan, refs: ResolvedReferences): Promise<PublishabilityReport> {
    const details: PublishabilityReport['details'] = [];

    // Collect product type IDs that were created or updated in this import.
    // After execution, refs.productTypeIds maps externalKey → real UUID.
    for (const entry of plan.productTypes) {
      if (entry.action === 'UNCHANGED') continue;
      const ptId = refs.productTypeIds.get(entry.externalKey);
      if (!ptId || ptId.startsWith('pending:')) continue;
      try {
        const result = await this.taxonomyService.validateProductTypeForPublish(ptId);
        details.push({
          code: entry.data['code'] as string || entry.externalKey,
          name: entry.data['name'] as string || entry.externalKey,
          canPublish: result.canPublish,
          errors: result.errors.map(e => ({ code: e.code, message: e.message })),
        });
      } catch (err) {
        this.logger.warn(`Publishability check failed for PT ${ptId}: ${err}`);
        details.push({
          code: entry.data['code'] as string || entry.externalKey,
          name: entry.data['name'] as string || entry.externalKey,
          canPublish: false,
          errors: [{ code: 'VALIDATION_ERROR', message: err instanceof Error ? err.message : String(err) }],
        });
      }
    }

    return {
      totalProductTypes: details.length,
      publishable: details.filter(d => d.canPublish).length,
      notPublishable: details.filter(d => !d.canPublish).length,
      details,
    };
  }

  /**
   * Phase 11: Preview-safe publishability check. Derives publishability
   * signals from workbook data and validation errors without touching the
   * database. This is the non-mutating counterpart to checkPublishability().
   */
  private checkPreviewPublishability(
    workbook: ParsedWorkbook,
    errors: ImportError[],
  ): PreviewPublishability {
    const ptSheet = workbook.sheets.get('product_types');
    if (!ptSheet || ptSheet.rows.length === 0) {
      return { totalProductTypes: 0, publishable: 0, notPublishable: 0, warnings: 0, details: [] };
    }

    const details: PreviewPublishability['details'] = [];

    for (const row of ptSheet.rows) {
      const code = row['code'] ?? '';
      const name = row['name'] ?? code;
      const catSlug = row['category_slug'];
      if (!code) continue;

      const ptErrors: string[] = [];

      // Category binding
      if (!catSlug) {
        ptErrors.push('Category not specified');
      }

      // Collect validation errors for this product type
      const varDimErrors = errors.filter(
        e => e.entityType === 'product_types' && e.externalKey === code &&
             (e.errorCode === 'VARIANT_DIMENSION_NOT_FOUND' || e.errorCode === 'VARIANT_DIMENSION_WRONG_SCOPE'),
      );
      for (const e of varDimErrors) ptErrors.push(e.errorMessage);

      const reqAttrErrors = errors.filter(
        e => (e.errorCode === 'PRODUCT_REQUIRED_ATTRIBUTE_MISSING' || e.errorCode === 'VARIANT_REQUIRED_ATTRIBUTE_MISSING') &&
             e.errorMessage.includes(`product type "${code}"`),
      );
      for (const e of reqAttrErrors) ptErrors.push(e.errorMessage);

      details.push({
        code,
        name,
        canPublish: ptErrors.length === 0,
        errors: ptErrors,
      });
    }

    const publishable = details.filter(d => d.canPublish).length;
    const notPublishable = details.filter(d => !d.canPublish).length;
    const warnings = errors.filter(e => e.severity === 'WARNING').length;

    return {
      totalProductTypes: details.length,
      publishable,
      notPublishable,
      warnings,
      details,
    };
  }
}
