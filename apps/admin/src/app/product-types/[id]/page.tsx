'use client';

import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { useParams, usePathname } from 'next/navigation';
import { DEFAULT_LOCALE, normalizeLocale, getAdminProductTypeBuilderMessage, type AdminProductTypeBuilderMessageKey } from '@scs/i18n';
import Link from 'next/link';
import {
  ProductTypeSchema,
  AttributeDefinition,
  fetchProductTypeSchema,
  fetchAttributes,
  setProductTypeAttributes,
  setVariantDimensions,
  publishProductType,
  adminRequest,
  fetchAdminCategories,
  type AdminRecord,
} from '../../../lib/api';
import { useRequirePerms, AccessDenied } from '../../../hooks/useRequirePerms';
import {
  AttributeTree,
  AttributeConfigPanel,
  VariantDimensionSelector,
} from '../../../components/product-type-builder';
import {
  AdminDetailHeader,
  AdminDetailTabs,
  AdminDetailSection,
  AdminKeyValueGrid,
  AdminStatusBadge,
  AdminEntityLink,
  AdminCopyButton,
  AdminLoadingSkeleton,
  AdminErrorState,
  AdminEmptyState,
  formatDate,
  type KVItem,
} from '../../../components/detail';
import styles from '../../../components/management.module.css';

/** Structured publish-readiness result from the backend validator. */
interface PublishValidationResult {
  canPublish: boolean;
  errors: Array<{ code: string; field: string; message: string; severity: string }>;
  warnings: Array<{ code: string; field: string; message: string; severity: string }>;
}

/** Fetch publish-readiness for a product type. */
function fetchProductTypePublishReadiness(id: string): Promise<PublishValidationResult> {
  return adminRequest<PublishValidationResult>(
    `admin/product-types/${encodeURIComponent(id)}/publish-readiness`,
  );
}

/** Banner showing publish-readiness errors/warnings for DRAFT product types. */
function PublishReadinessBanner({ readiness, locale }: { readiness: PublishValidationResult | null; locale: 'ar' | 'en' }) {
  const t = useCallback((key: AdminProductTypeBuilderMessageKey, values?: Record<string, string | number>) => getAdminProductTypeBuilderMessage(locale, key, values), [locale]);
  if (!readiness) return null;
  if (readiness.canPublish && readiness.warnings.length === 0) return null;
  return (
    <div
      style={{
        margin: '0 32px',
        padding: '10px 16px',
        borderRadius: 8,
        background: readiness.canPublish ? '#fef3c7' : '#fef2f2',
        border: `1px solid ${readiness.canPublish ? '#fcd34d' : '#fca5a5'}`,
        fontSize: 13,
      }}
    >
      {readiness.canPublish ? (
        <div style={{ fontWeight: 600, color: '#92400e', marginBottom: 4 }}>
          {t('publishableWarnings')}
        </div>
      ) : (
        <div style={{ fontWeight: 600, color: '#991b1b', marginBottom: 4 }}>
          {t('cannotPublish', { count: readiness.errors.length })}
        </div>
      )}
      {readiness.errors.map((e, i) => (
        <div key={`e${i}`} style={{ color: '#991b1b', fontSize: 12 }}>
          [{e.code}] {e.message}
        </div>
      ))}
      {readiness.warnings.map((w, i) => (
        <div key={`w${i}`} style={{ color: '#92400e', fontSize: 12 }}>
          [{w.code}] {w.message}
        </div>
      ))}
    </div>
  );
}

/**
 * Product Type Builder — three-panel layout for configuring a product type's
 * attributes, their display/validation properties, and variant dimensions.
 */
export default function ProductTypeBuilderPage() {
  const { hasAccess, missingPerms } = useRequirePerms(['catalog:product-types:manage']);
  const pathname = usePathname() || '';
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  const direction = locale === 'ar' ? 'rtl' : 'ltr';
  const t = useCallback((key: AdminProductTypeBuilderMessageKey, values?: Record<string, string | number>) => getAdminProductTypeBuilderMessage(locale, key, values), [locale]);
  const params = useParams();
  const id = params?.['id'] as string;

  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  // Schema state
  const [schema, setSchema] = useState<ProductTypeSchema | null>(null);
  const [allAttributes, setAllAttributes] = useState<AttributeDefinition[]>([]);
  const [readiness, setReadiness] = useState<PublishValidationResult | null>(null);
  const [categoryName, setCategoryName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [savingAttributes, setSavingAttributes] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const savePending = useRef(false);
  const publishPending = useRef(false);

  // Builder working state
  const [assignedIds, setAssignedIds] = useState<Set<string>>(new Set());
  const [attrConfigs, setAttrConfigs] = useState<Map<string, ProductTypeSchema['attributes'][0]>>(
    new Map(),
  );
  const [variantDimIds, setVariantDimIds] = useState<Set<string>>(new Set());
  const [selectedAttrId, setSelectedAttrId] = useState<string | null>(null);

  // Tab state
  const [activeTab, setActiveTab] = useState('overview');

  // Products tab state
  const [ptProducts, setPtProducts] = useState<{
    products: AdminRecord[];
    totalCount: number;
    totalVariantCount: number;
  }>({ products: [], totalCount: 0, totalVariantCount: 0 });
  const [ptProdLoading, setPtProdLoading] = useState(false);
  const [ptProdError, setPtProdError] = useState('');
  const ptProductsRequestVersion = useRef(0);
  const schemaRequestVersion = useRef(0);

  // Dirty tracking
  const [dirty, setDirty] = useState(false);

  // Load schema + all available attributes
  const load = useCallback(async () => {
    if (!hasAccess || !id) return;
    const requestId = ++schemaRequestVersion.current;
    setLoading(true);
    setError(null);
    try {
      const [schemaData, allAttrs] = await Promise.all([
        fetchProductTypeSchema(id),
        fetchAttributes(),
      ]);
      if (requestId !== schemaRequestVersion.current) return;
      setSchema(schemaData);
      setAllAttributes(allAttrs);
      setCategoryName(null);
      if (schemaData.categoryId) {
        // Category metadata is best-effort and must not delay the builder.
        void fetchAdminCategories({ all: true, includeInactive: true })
          .then((categories) => {
            if (requestId === schemaRequestVersion.current) {
              setCategoryName(
                categories.find((category) => category.id === schemaData.categoryId)?.name ?? null,
              );
            }
          })
          .catch(() => {
            if (requestId === schemaRequestVersion.current) setCategoryName(null);
          });
      }

      // Initialize working state from schema
      const aIds = new Set(schemaData.attributes.map((a) => a.attributeDefinitionId));
      const configs = new Map(schemaData.attributes.map((a) => [a.attributeDefinitionId, a]));
      const vDims = new Set(schemaData.variantDimensions ?? []);

      setAssignedIds(aIds);
      setAttrConfigs(configs);
      setVariantDimIds(vDims);
      setDirty(false);
      setSaveSuccess(null);

      // Task §8/§22: structured publish-readiness. Best-effort — a failure
      // to fetch readiness must not block the builder from loading. Only
      // meaningful for DRAFT types; skip otherwise to avoid noise.
      if (schemaData.status === 'DRAFT') {
        try {
          const r = await fetchProductTypePublishReadiness(id);
          if (requestId === schemaRequestVersion.current) setReadiness(r);
        } catch {
          if (requestId === schemaRequestVersion.current) setReadiness(null);
        }
      } else {
        setReadiness(null);
      }
    } catch (e: unknown) {
      if (requestId === schemaRequestVersion.current) {
        setError(e instanceof Error ? e.message : t('productTypeLoadFailed'));
      }
    } finally {
      if (requestId === schemaRequestVersion.current) setLoading(false);
    }
  }, [hasAccess, id, t]);

  useEffect(() => {
    if (!ready || !hasAccess || !id) return;
    void load();
    return () => {
      schemaRequestVersion.current += 1;
    };
  }, [ready, hasAccess, id, load]);

  // Load products when the Products tab is activated.
  const loadProducts = useCallback(async () => {
    if (!hasAccess || !id) return;
    const requestId = ++ptProductsRequestVersion.current;
    setPtProdLoading(true);
    setPtProdError('');
    try {
      const result = await adminRequest<{
        products: AdminRecord[];
        totalCount: number;
        totalVariantCount: number;
      }>(`product-types/products/${encodeURIComponent(id)}`);
      if (requestId === ptProductsRequestVersion.current) {
        setPtProducts({
          products: result?.products ?? [],
          totalCount: result?.totalCount ?? 0,
          totalVariantCount: result?.totalVariantCount ?? 0,
        });
      }
    } catch (err) {
      if (requestId === ptProductsRequestVersion.current) {
        setPtProdError(err instanceof Error ? err.message : t('productsLoadFailed'));
      }
    } finally {
      if (requestId === ptProductsRequestVersion.current) setPtProdLoading(false);
    }
  }, [hasAccess, id, t]);

  useEffect(() => {
    if (activeTab !== 'products' || !hasAccess) return;
    void loadProducts();
    return () => {
      ptProductsRequestVersion.current += 1;
    };
  }, [activeTab, hasAccess, loadProducts]);

  // Handlers
  const handleAddAttribute = useCallback(
    (attrId: string) => {
      setAssignedIds((prev) => {
        const next = new Set(prev);
        next.add(attrId);
        return next;
      });
      // Initialize config with defaults
      const attr = allAttributes.find((a) => a.id === attrId);
      if (attr) {
        setAttrConfigs((prev) => {
          const next = new Map(prev);
          next.set(attrId, {
            attributeDefinitionId: attrId,
            displayOrder: prev.size,
            isRequired: false,
            isFilterable: false,
            isSearchable: false,
            isComparable: false,
            visibleInListing: true,
            visibleInDetail: true,
            conditionalRules: null,
            validationOverride: null,
            definition: attr,
            options: [],
          });
          return next;
        });
      }
      setDirty(true);
    },
    [allAttributes],
  );

  const handleRemoveAttribute = useCallback(
    (attrId: string) => {
      setAssignedIds((prev) => {
        const next = new Set(prev);
        next.delete(attrId);
        return next;
      });
      setAttrConfigs((prev) => {
        const next = new Map(prev);
        next.delete(attrId);
        return next;
      });
      // Also remove from variant dimensions if present
      setVariantDimIds((prev) => {
        if (!prev.has(attrId)) return prev;
        const next = new Set(prev);
        next.delete(attrId);
        return next;
      });
      if (selectedAttrId === attrId) setSelectedAttrId(null);
      setDirty(true);
    },
    [selectedAttrId],
  );

  const handleConfigChange = useCallback(
    (attrId: string, updates: Partial<ProductTypeSchema['attributes'][0]>) => {
      setAttrConfigs((prev) => {
        const next = new Map(prev);
        const existing = next.get(attrId);
        if (existing) {
          next.set(attrId, { ...existing, ...updates });
        }
        return next;
      });
      setDirty(true);
    },
    [],
  );

  const handleToggleVariantDimension = useCallback((attrId: string) => {
    setVariantDimIds((prev) => {
      const next = new Set(prev);
      if (next.has(attrId)) {
        next.delete(attrId);
      } else {
        next.add(attrId);
      }
      return next;
    });
    setDirty(true);
  }, []);

  // Save attributes configuration. Return an explicit result so Publish
  // cannot proceed after a failed save. The ref prevents same-tick duplicate
  // dispatches; the permission is checked at the action boundary.
  const saveAttributes = async (allowDuringPublish = false): Promise<boolean> => {
    if (!hasAccess || savePending.current || (publishPending.current && !allowDuringPublish))
      return false;
    savePending.current = true;
    setSavingAttributes(true);
    setError(null);
    setSaveSuccess(null);
    try {
      const attrs = Array.from(attrConfigs.entries())
        .filter(([attrId]) => assignedIds.has(attrId))
        .map(([attrId, config], index) => ({
          attributeDefinitionId: attrId,
          displayOrder: config.displayOrder ?? index,
          isRequired: config.isRequired ?? false,
          isFilterable: config.isFilterable ?? false,
          isSearchable: config.isSearchable ?? false,
          isComparable: config.isComparable ?? false,
          visibleInListing: config.visibleInListing ?? true,
          visibleInDetail: config.visibleInDetail ?? true,
        }));
      await setProductTypeAttributes(id, attrs);
      await setVariantDimensions(id, Array.from(variantDimIds));
      // Saving taxonomy configuration can change publish eligibility. Refresh
      // the server-owned readiness result so the banner never remains stale.
      if (schema?.status === 'DRAFT') {
        try {
          const updatedReadiness = await fetchProductTypePublishReadiness(id);
          setReadiness(updatedReadiness);
        } catch {
          setReadiness(null);
        }
      }
      setDirty(false);
      setSaveSuccess(t('saved'));
      setTimeout(() => setSaveSuccess(null), 3000);
      return true;
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t('saveFailed'));
      return false;
    } finally {
      savePending.current = false;
      setSavingAttributes(false);
    }
  };

  const handleSaveAttributes = async () => {
    await saveAttributes();
  };

  // Publish
  const handlePublish = async () => {
    if (!hasAccess || publishPending.current || savePending.current) return;
    if (!window.confirm(t('publishConfirm')))
      return;
    if (!hasAccess || publishPending.current || savePending.current) return;

    publishPending.current = true;
    setPublishing(true);
    setError(null);
    try {
      // Do not publish unless the dirty configuration has been fully saved.
      if (dirty && !(await saveAttributes(true))) return;
      if (!hasAccess) return;
      await publishProductType(id);
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t('publishFailed'));
    } finally {
      publishPending.current = false;
      setPublishing(false);
    }
  };

  // Derived state
  const selectedAttr = useMemo(() => {
    if (!selectedAttrId) return null;
    return allAttributes.find((a) => a.id === selectedAttrId) ?? null;
  }, [allAttributes, selectedAttrId]);

  const selectedConfig = useMemo(() => {
    if (!selectedAttrId) return null;
    return attrConfigs.get(selectedAttrId) ?? null;
  }, [attrConfigs, selectedAttrId]);

  if (!ready) return <AdminLoadingSkeleton kvRows={6} />;
  if (!hasAccess)
    return (
      <AccessDenied requiredPerms={['catalog:product-types:manage']} missingPerms={missingPerms} />
    );
  if (loading) return <AdminLoadingSkeleton kvRows={8} />;
  if (!schema)
    return (
      <AdminErrorState
        title={t('productTypeNotFound')}
        message={error || t('productTypeLoadFailed')}
        onRetry={load}
      />
    );

  const tabs = [
    { key: 'overview', label: t('overview') },
    { key: 'builder', label: t('builder') },
    { key: 'products', label: t('products'), count: ptProducts.totalCount },
  ];

  const overviewItems: KVItem[] = [
    { key: 'name', label: t('name'), value: schema.name || t('notSet') },
    { key: 'nameAr', label: t('nameArabic'), value: schema.nameAr || t('notSet') },
    {
      key: 'code',
      label: t('code'),
      value: <span style={{ fontFamily: 'monospace', fontSize: 13 }}>{schema.code}</span>,
    },
    { key: 'description', label: t('description'), value: schema.description || '—' },
    { key: 'status', label: t('status'), value: <AdminStatusBadge status={schema.status} /> },
    { key: 'version', label: t('version'), value: `v${schema.version}` },
    {
      key: 'categoryId',
      label: t('category'),
      value: schema.categoryId ? (
        <AdminEntityLink
          type="category"
          id={schema.categoryId}
          name={categoryName ?? t('viewCategory')}
          showIcon
        />
      ) : (
        t('notAssigned')
      ),
    },
    { key: 'attributeCount', label: t('attributes'), value: String(schema.attributes.length) },
    {
      key: 'variantDimensions',
      label: t('variantDimensions'),
      value:
        schema.variantDimensions.length > 0
          ? t('dimensionCount', { count: schema.variantDimensions.length })
          : t('none'),
    },
    { key: 'publishedAt', label: t('published'), value: formatDate(schema.publishedAt) },
    { key: 'createdAt', label: t('created'), value: formatDate(schema.createdAt) },
    { key: 'updatedAt', label: t('updated'), value: formatDate(schema.updatedAt) },
    {
      key: 'id',
      label: t('id'),
      value: (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{id}</span>
          <AdminCopyButton value={id} label="" />
        </span>
      ),
    },
  ];

  return (
    <div lang={locale} dir={direction} style={{ display: 'flex', flexDirection: 'column', height: '100vh', color: '#16232b' }}>
      {/* Detail Header with breadcrumbs */}
      <AdminDetailHeader
        breadcrumbs={[
          { label: t('catalog'), href: `/${locale}/product-types` },
          { label: t('productTypes'), href: `/${locale}/product-types` },
        ]}
        backLabel={t('backToTypes')}
        backHref={`/${locale}/product-types`}
        title={schema.name || schema.code}
        subtitle={
          <>
            <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{schema.code}</span>
            <span style={{ color: '#d9e2e6' }}> · </span>
            <span>v{schema.version}</span>
          </>
        }
        status={schema.status}
        entityId={id}
        actions={
          <>
            <button
              type="button"
              onClick={() => void handleSaveAttributes()}
              disabled={!dirty || savingAttributes || publishing}
              style={{
                padding: '8px 16px',
                fontSize: 13,
                fontWeight: 600,
                borderRadius: 6,
                border: '1px solid rgba(255,255,255,0.3)',
                cursor: dirty ? 'pointer' : 'not-allowed',
                background: dirty ? 'rgba(255,255,255,0.15)' : 'transparent',
                color: '#fff',
                opacity: dirty ? 1 : 0.5,
              }}
            >
              {savingAttributes ? t('saving') : t('save')}
            </button>
            {schema.status === 'DRAFT' && (
              <button
                type="button"
                onClick={() => void handlePublish()}
                disabled={savingAttributes || publishing}
                style={{
                  padding: '8px 16px',
                  fontSize: 13,
                  fontWeight: 600,
                  borderRadius: 6,
                  border: 'none',
                  cursor: 'pointer',
                  background: '#22c55e',
                  color: '#fff',
                  opacity: publishing ? 0.65 : 1,
                }}
              >
                {publishing ? t('publishing') : t('publish')}
              </button>
            )}
          </>
        }
      />

      {/* Tabs */}
      <AdminDetailTabs tabs={tabs} activeKey={activeTab} onChange={setActiveTab} />

      {/* Task §8/§22: Publish-readiness banner. Renders only when the
          backend reports at least one error or warning. Sits above the
          tab content so admins see why Publish will fail before clicking. */}
      {readiness && (readiness.errors.length > 0 || readiness.warnings.length > 0) && (
        <PublishReadinessBanner readiness={readiness} locale={locale} />
      )}

      {/* Overview Tab */}
      {activeTab === 'overview' && (
        <div style={{ padding: '0 32px 48px', display: 'flex', flexDirection: 'column', gap: 24 }}>
          {error && <div className={styles['error']}>{error}</div>}
          {saveSuccess && <div className={styles['notice']}>{saveSuccess}</div>}
          <AdminDetailSection title={t('identity')}>
            <AdminKeyValueGrid items={overviewItems} />
          </AdminDetailSection>
        </div>
      )}

      {/* Builder Tab — existing three-panel layout */}
      {activeTab === 'builder' && (
        <>
          {/* Status messages */}
          {error && (
            <div className={styles['error']} style={{ margin: '0 24px' }}>
              {error}
            </div>
          )}
          {saveSuccess && (
            <div className={styles['notice']} style={{ margin: '0 24px' }}>
              {saveSuccess}
            </div>
          )}

          {/* Three-panel layout */}
          <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
            {/* Left: Attribute Tree */}
            <div
              style={{
                width: 300,
                flexShrink: 0,
                borderRight: '1px solid #d9e2e6',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <AttributeTree
                allAttributes={allAttributes}
                locale={locale}
                assignedIds={assignedIds}
                selectedId={selectedAttrId}
                onSelect={setSelectedAttrId}
                onAdd={handleAddAttribute}
                onRemove={handleRemoveAttribute}
              />
            </div>

            {/* Center: Config Panel */}
            <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              {selectedAttr ? (
                <AttributeConfigPanel
                  attribute={selectedAttr}
                  config={selectedConfig}
                  locale={locale}
                  onChange={(updates) => handleConfigChange(selectedAttr.id, updates)}
                />
              ) : (
                <div
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 32,
                  }}
                >
                  <div style={{ textAlign: 'center', color: '#5b6b74' }}>
                    <p style={{ fontSize: 14, fontWeight: 500, marginBottom: 8 }}>
                      {t('selectAttribute')}
                    </p>
                    <p style={{ fontSize: 12 }}>
                      {t('selectAttributeHelp')}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Right: Variant Dimensions */}
            <div
              style={{
                width: 280,
                flexShrink: 0,
                borderLeft: '1px solid #d9e2e6',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <VariantDimensionSelector
                allAttributes={allAttributes}
                assignedIds={assignedIds}
                variantDimensionIds={variantDimIds}
                locale={locale}
                onToggle={handleToggleVariantDimension}
              />
            </div>
          </div>
        </>
      )}

      {/* Products Tab */}
      {activeTab === 'products' && (
        <div style={{ padding: '0 32px 48px', display: 'flex', flexDirection: 'column', gap: 24 }}>
          <AdminDetailSection
            title={t('productsCount', { count: ptProducts.totalCount, variants: ptProducts.totalVariantCount })}
          >
            {ptProdLoading && (
              <div role="status" style={{ padding: 16, color: '#6b7280', fontSize: 13 }}>
                {t('loadingProducts')}
              </div>
            )}
            {!ptProdLoading && ptProdError && (
              <AdminErrorState
                title={t('productsLoadFailed')}
                message={ptProdError}
                onRetry={loadProducts}
              />
            )}
            {!ptProdLoading && !ptProdError && ptProducts.products.length === 0 && (
              <AdminEmptyState
                title={t('noProducts')}
                description={t('noCanonicalProducts')}
              />
            )}
            {!ptProdLoading && !ptProdError && ptProducts.products.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {ptProducts.products.map((p) => (
                  <Link
                    key={p.id}
                    href={`/${locale}/products/${p.id}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 14px',
                      border: '1px solid #d9e2e6',
                      borderRadius: 8,
                      textDecoration: 'none',
                      color: '#16232b',
                      transition: 'background 0.12s',
                    }}
                  >
                    <div>
                      <span style={{ fontWeight: 500 }}>{String(p['title'] || p['slug'])}</span>
                      {p['brandName'] != null && String(p['brandName']) && (
                        <span style={{ marginLeft: 8, fontSize: 12, color: '#5b6b74' }}>
                          {String(p['brandName'])}
                        </span>
                      )}
                      {p['categoryName'] != null && String(p['categoryName']) && (
                        <span style={{ marginLeft: 8, fontSize: 11, color: '#9ca3af' }}>
                          {String(p['categoryName'])}
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 12, color: '#5b6b74' }}>
                        {String(p['variantCount'] ?? 0)} {t('variants')}
                      </span>
                      <AdminStatusBadge status={String(p['status'] || 'DRAFT')} />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </AdminDetailSection>
        </div>
      )}
    </div>
  );
}
