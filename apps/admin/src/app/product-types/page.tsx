'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { DEFAULT_LOCALE, normalizeLocale, getAdminProductTypesMessage, type AdminProductTypesMessageKey, type Locale } from '@scs/i18n';
import Link from 'next/link';
import {
  ProductType,
  ProductTypeSchema,
  AdminCategory,
  fetchProductTypes,
  fetchProductTypeSchema,
  createProductType,
  publishProductType,
  fetchAdminCategories,
  updateProductTypeCategory,
} from '../../lib/api';
import { useRequirePerms, AccessDenied } from '../../hooks/useRequirePerms';
import { SkeletonTable } from '@scs/ui-kit';
import DetailDialog from '../../components/DetailDialog';
import styles from '../../components/management.module.css';

/* ── Page ──────────────────────────────────────────────────── */

export default function ProductTypesPage() {
  const pathname = usePathname() || '';
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  const direction = locale === 'ar' ? 'rtl' : 'ltr';
  const t = useCallback((key: AdminProductTypesMessageKey, values?: Record<string, string | number>) => getAdminProductTypesMessage(locale, key, values), [locale]);
  const { hasAccess, missingPerms } = useRequirePerms(['catalog:product-types:manage']);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const [types, setTypes] = useState<ProductType[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Dialogs
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<ProductType | null>(null);
  const [schema, setSchema] = useState<ProductTypeSchema | null>(null);
  const [schemaLoading, setSchemaLoading] = useState(false);
  const requestVersion = useRef(0);
  const schemaRequestVersion = useRef(0);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const publishingIds = useRef(new Set<string>());

  const load = useCallback(async () => {
    if (!ready || !hasAccess) return;
    const requestId = ++requestVersion.current;
    setLoading(true);
    setError(null);
    try {
      const [typeData, catData] = await Promise.all([
        fetchProductTypes({
          categoryId: categoryFilter || undefined,
          status: statusFilter || undefined,
        }),
        fetchAdminCategories(),
      ]);
      if (requestId === requestVersion.current) {
        setTypes(typeData);
        setCategories(catData);
      }
    } catch (e: unknown) {
      if (requestId === requestVersion.current) {
        setError(e instanceof Error ? e.message : t('loadFailed'));
      }
    } finally {
      if (requestId === requestVersion.current) setLoading(false);
    }
  }, [ready, hasAccess, categoryFilter, statusFilter, t]);

  useEffect(() => {
    if (!ready || !hasAccess) return;
    void load();
    return () => {
      requestVersion.current += 1;
    };
  }, [ready, hasAccess, load]);

  // Load schema when a product type is selected; ignore stale selection responses.
  useEffect(() => {
    const requestId = ++schemaRequestVersion.current;
    if (!selected) {
      setSchema(null);
      setSchemaLoading(false);
      return () => {
        schemaRequestVersion.current += 1;
      };
    }
    setSchemaLoading(true);
    fetchProductTypeSchema(selected.id)
      .then((data) => {
        if (requestId === schemaRequestVersion.current) setSchema(data);
      })
      .catch(() => {
        if (requestId === schemaRequestVersion.current) setSchema(null);
      })
      .finally(() => {
        if (requestId === schemaRequestVersion.current) setSchemaLoading(false);
      });
    return () => {
      schemaRequestVersion.current += 1;
    };
  }, [selected]);

  const handlePublish = async (id: string) => {
    if (!hasAccess || publishingIds.current.size > 0) return;
    if (!window.confirm(t('confirmPublish')))
      return;
    if (!hasAccess || publishingIds.current.size > 0) return;
    publishingIds.current.add(id);
    setPublishingId(id);
    try {
      await publishProductType(id);
      await load();
      if (selected?.id === id) setSelected(null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t('publishFailed'));
    } finally {
      publishingIds.current.delete(id);
      setPublishingId(null);
    }
  };

  const categoryById = new Map(categories.map((c) => [c.id, c]));

  if (!ready) return <p style={{ padding: 32 }} lang={locale} dir={direction}>{t('loading')}</p>;
  if (!hasAccess)
    return (
      <AccessDenied requiredPerms={['catalog:product-types:manage']} missingPerms={missingPerms} />
    );

  return (
    <div className={styles['shell']} lang={locale} dir={direction}>
      <header className={styles['header']}>
        <h1>{t('title')}</h1>
        <p>
          {t(types.length === 1 ? 'summaryOne' : 'summaryMany', { count: types.length })}
        </p>
      </header>

      <div className={styles['content']}>
        {/* Toolbar */}
        <div className={styles['toolbar']}>
          <label>
            {t('category')}
            <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="">{t('allCategories')}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('status')}
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">{t('allStatuses')}</option>
              <option value="DRAFT">{t('draft')}</option>
              <option value="PUBLISHED">{t('published')}</option>
              <option value="DEPRECATED">{t('deprecated')}</option>
            </select>
          </label>
          <button type="button" onClick={load}>
            {t('refresh')}
          </button>
          <button type="button" onClick={() => setCreating(true)}>
            {t('create')}
          </button>
        </div>

        {error && (
          <div className={styles['error']}>
            {error}{' '}
            <button type="button" onClick={load} style={{ marginLeft: 8 }}>
              {t('retry')}
            </button>
          </div>
        )}
        {loading ? (
          <SkeletonTable rows={4} cols={7} />
        ) : (
          <div className={styles['tableWrap']}>
            <table>
              <caption style={{ textAlign: 'left', padding: 12 }}>
                {t('tableCaption', { count: types.length })}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{t('code')}</th>
                  <th scope="col">{t('name')}</th>
                  <th scope="col">{t('category')}</th>
                  <th scope="col">{t('version')}</th>
                  <th scope="col">{t('status')}</th>
                  <th scope="col">{t('variantDims')}</th>
                  <th scope="col">{t('updated')}</th>
                  <th scope="col">{t('actions')}</th>
                </tr>
              </thead>
              <tbody>
                {types.map((pt) => (
                  <tr
                    key={pt.id}
                    onClick={(e) => {
                      if (
                        e.target instanceof Element &&
                        !e.target.closest('button,a,input,select')
                      ) {
                        setSelected(pt);
                      }
                    }}
                  >
                    <td>
                      <code
                        style={{
                          fontSize: 12,
                          background: '#f0f4f6',
                          padding: '2px 6px',
                          borderRadius: 4,
                        }}
                      >
                        {pt.code}
                      </code>
                    </td>
                    <td>
                      {pt.name}
                      {pt.nameAr && (
                        <small className={styles['muted']} dir="rtl">
                          {pt.nameAr}
                        </small>
                      )}
                    </td>
                    <td>
                      {pt.categoryId
                        ? (categoryById.get(pt.categoryId)?.name ?? pt.categoryId)
                        : '—'}
                    </td>
                    <td>v{pt.version}</td>
                    <td>
                      <TypeStatusBadge status={pt.status} locale={locale} />
                    </td>
                    <td>{pt.variantDimensions?.length ?? 0}</td>
                    <td>
                      <time dateTime={pt.updatedAt}>
                        {new Date(pt.updatedAt).toLocaleDateString(locale)}
                      </time>
                    </td>
                    <td>
                      <div className={styles['actions']}>
                        <Link href={`/${locale}/product-types/${pt.id}`} className={styles['viewLink']}>
                          {t('view')}
                        </Link>
                        {pt.status === 'DRAFT' && (
                          <button
                            type="button"
                            disabled={publishingId !== null}
                            onClick={() => void handlePublish(pt.id)}
                          >
                            {publishingId === pt.id ? t('publishing') : t('publish')}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {!types.length && (
                  <tr>
                    <td colSpan={8}>{t('noTypes')}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Create dialog */}
        {creating && (
          <DetailDialog title={t('newType')} onClose={() => setCreating(false)}>
            <ProductTypeForm
              categories={categories}
              locale={locale}
              canManage={hasAccess}
              onDone={() => {
                setCreating(false);
                load();
              }}
              onCancel={() => setCreating(false)}
            />
          </DetailDialog>
        )}

        {/* Detail / schema dialog */}
        {selected && (
          <DetailDialog title={t('detailTitle', { name: selected.name })} onClose={() => setSelected(null)}>
            {schemaLoading ? (
              <p role="status">{t('schemaLoading')}</p>
            ) : (
              <ProductTypeDetail
                productType={selected}
                schema={schema}
                categories={categories}
                locale={locale}
                canManage={hasAccess}
                publishing={publishingId === selected.id}
                onPublish={() => handlePublish(selected.id)}
                onUpdate={() => {
                  load();
                  setSelected(null);
                }}
              />
            )}
          </DetailDialog>
        )}
      </div>
    </div>
  );
}

/* ── Badges ────────────────────────────────────────────────── */

function TypeStatusBadge({ status, locale }: { status: string; locale: Locale }) {
  const label = getAdminProductTypesMessage(locale, status === 'PUBLISHED' ? 'published' : status === 'DEPRECATED' ? 'deprecated' : 'draft');
  const colors: Record<string, { bg: string; fg: string }> = {
    DRAFT: { bg: '#fef3c7', fg: '#92400e' },
    PUBLISHED: { bg: '#dcfce7', fg: '#166534' },
    DEPRECATED: { bg: '#fee2e2', fg: '#991b1b' },
  };
  const c = colors[status] ?? colors['DRAFT']!;
  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 600,
        padding: '2px 8px',
        borderRadius: 10,
        background: c.bg,
        color: c.fg,
      }}
    >
      {label}
    </span>
  );
}

/* ── Scope badges for attribute display ────────────────────── */

function ScopeTag({ scope, locale }: { scope: string; locale: Locale }) {
  const colors: Record<string, { bg: string; fg: string }> = {
    PRODUCT: { bg: '#e0f2fe', fg: '#0369a1' },
    VARIANT: { bg: '#fef3c7', fg: '#92400e' },
    OFFER: { bg: '#ede9fe', fg: '#5b21b6' },
  };
  const c = colors[scope] ?? { bg: '#f0f4f6', fg: '#16232b' };
  return (
    <span
      style={{
        fontSize: 10,
        fontWeight: 600,
        padding: '1px 6px',
        borderRadius: 8,
        background: c.bg,
        color: c.fg,
      }}
    >
      {scope === 'PRODUCT' ? (locale === 'ar' ? 'منتج' : 'Product') : scope === 'VARIANT' ? (locale === 'ar' ? 'متغير' : 'Variant') : (locale === 'ar' ? 'عرض' : 'Offer')}
    </span>
  );
}

/* ── Create Form ───────────────────────────────────────────── */

function ProductTypeForm({
  categories,
  locale, 
  canManage,
  onDone,
  onCancel,
}: {
  categories: AdminCategory[];
  locale: Locale;
  canManage: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  const t = (key: AdminProductTypesMessageKey) => getAdminProductTypesMessage(locale, key);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSave = async () => {
    if (!canManage || busy) return;
    if (!code.trim()) {
      setFormError(t('codeRequired'));
      return;
    }
    if (!name.trim()) {
      setFormError(t('nameRequired'));
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      await createProductType({
        code: code.trim(),
        name: name.trim(),
        nameAr: nameAr || undefined,
        description: description || undefined,
        categoryId: categoryId || null,
      });
      onDone();
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : t('createFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      {formError && <div className={styles['error']}>{formError}</div>}
      <div className={styles['fields']}>
        <div>
          <dt>{t('code')} *</dt>
          <dd>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={t('codePlaceholder')}
              maxLength={100}
            />
            <small className={styles['muted']}>{t('codeHint')}</small>
          </dd>
        </div>
        <div>
          <dt>{t('name')} *</dt>
          <dd>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('namePlaceholder')}
              maxLength={200}
            />
          </dd>
        </div>
        <div>
          <dt>{t('nameArabic')}</dt>
          <dd>
            <input
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              dir="rtl"
              placeholder="مثال: حاسوب محمول"
              maxLength={200}
            />
          </dd>
        </div>
        <div>
          <dt>{t('category')}</dt>
          <dd>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">{t('none')}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </dd>
        </div>
        <div>
          <dt>{t('description')}</dt>
          <dd>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              maxLength={1000}
            />
          </dd>
        </div>
      </div>
      <div className={styles['actions']} style={{ marginTop: 20 }}>
        <button type="button" disabled={!canManage || busy} onClick={handleSave}>
          {busy ? t('creating') : t('createDraft')}
        </button>
        <button type="button" onClick={onCancel}>
          {t('cancel')}
        </button>
      </div>
    </div>
  );
}

/* ── Detail View ───────────────────────────────────────────── */

function ProductTypeDetail({
  productType,
  locale, 
  schema,
  categories,
  canManage,
  publishing,
  onPublish,
  onUpdate,
}: {
  productType: ProductType;
  locale: Locale;
  schema: ProductTypeSchema | null;
  categories: AdminCategory[];
  canManage: boolean;
  publishing: boolean;
  onPublish: () => void;
  onUpdate: () => void;
}) {
  const t = (key: AdminProductTypesMessageKey, values?: Record<string, string | number>) => getAdminProductTypesMessage(locale, key, values);
  const pt = productType;
  const [editCatId, setEditCatId] = useState(pt.categoryId ?? '');
  const [catBusy, setCatBusy] = useState(false);
  const [catError, setCatError] = useState<string | null>(null);
  const catChanged = editCatId !== (pt.categoryId ?? '');

  // Reset editor state when the selected product type changes
  useEffect(() => {
    setEditCatId(pt.categoryId ?? '');
    setCatBusy(false);
    setCatError(null);
  }, [pt.id, pt.categoryId]);

  const handleSaveCategory = async () => {
    if (!canManage || catBusy) return;
    setCatBusy(true);
    setCatError(null);
    try {
      await updateProductTypeCategory(pt.id, editCatId || null);
      onUpdate();
    } catch (e: unknown) {
      setCatError(e instanceof Error ? e.message : t('updateCategoryFailed'));
    } finally {
      setCatBusy(false);
    }
  };

  return (
    <div lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      {/* Metadata */}
      <div className={styles['fields']}>
        <div>
          <dt>{t('id')}</dt>
          <dd>
            <code style={{ fontSize: 12 }}>{pt.id}</code>
          </dd>
        </div>
        <div>
          <dt>{t('code')}</dt>
          <dd>
            <code style={{ fontSize: 12 }}>{pt.code}</code>
          </dd>
        </div>
        <div>
          <dt>{t('name')}</dt>
          <dd>{pt.name}</dd>
        </div>
        <div>
          <dt>{t('nameArabic')}</dt>
          <dd dir="rtl">{pt.nameAr ?? '—'}</dd>
        </div>
        <div>
          <dt>{t('category')}</dt>
          <dd>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <select
                value={editCatId}
                onChange={(e) => setEditCatId(e.target.value)}
                disabled={catBusy}
                style={{ minWidth: 160 }}
              >
                <option value="">{t('none')}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!canManage || !catChanged || catBusy}
                onClick={handleSaveCategory}
                style={{ fontSize: 12, padding: '4px 12px' }}
              >
                {catBusy ? t('saving') : t('save')}
              </button>
            </div>
            {catError && (
              <small className={styles['error']} style={{ display: 'block', marginTop: 4 }}>
                {catError}
              </small>
            )}
          </dd>
        </div>
        <div>
          <dt>{t('version')}</dt>
          <dd>v{pt.version}</dd>
        </div>
        <div>
          <dt>{t('status')}</dt>
          <dd>
            <TypeStatusBadge status={pt.status} locale={locale} />
          </dd>
        </div>
        <div>
          <dt>{t('published')}</dt>
          <dd>
            {pt.publishedAt ? (
              <time dateTime={pt.publishedAt}>{new Date(pt.publishedAt).toLocaleString(locale)}</time>
            ) : (
              '—'
            )}
          </dd>
        </div>
        <div>
          <dt>{locale === 'ar' ? 'تاريخ الإنشاء' : 'Created'}</dt>
          <dd>
            <time dateTime={pt.createdAt}>{new Date(pt.createdAt).toLocaleString(locale)}</time>
          </dd>
        </div>
        <div>
          <dt>{t('description')}</dt>
          <dd>{pt.description ?? '—'}</dd>
        </div>
      </div>

      {/* Variant Dimensions */}
      {pt.variantDimensions && pt.variantDimensions.length > 0 && (
        <div style={{ margin: '16px 0' }}>
          <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>{t('variantDimensions')}</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {pt.variantDimensions.map((dim) => (
              <span
                key={dim}
                style={{
                  fontSize: 12,
                  padding: '3px 10px',
                  borderRadius: 6,
                  background: '#fef3c7',
                  color: '#92400e',
                  fontWeight: 500,
                }}
              >
                {dim}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className={styles['actions']} style={{ margin: '16px 0' }}>
        {pt.status === 'DRAFT' && (
          <button type="button" disabled={!canManage || publishing} onClick={onPublish}>
            {publishing ? t('publishing') : t('publish')}
          </button>
        )}
      </div>

      {/* Schema — attributes assigned to this type */}
      {schema && schema.attributes.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>
            {t('assignedAttributes', { count: schema.attributes.length })}
          </h3>
          <div className={styles['tableWrap']}>
            <table>
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">{t('attribute')}</th>
                  <th scope="col">{t('type')}</th>
                  <th scope="col">{t('scope')}</th>
                  <th scope="col">{t('required')}</th>
                  <th scope="col">{t('filterable')}</th>
                  <th scope="col">{t('comparable')}</th>
                </tr>
              </thead>
              <tbody>
                {schema.attributes.map((attr, i) => (
                  <tr key={attr.attributeDefinitionId}>
                    <td>{attr.displayOrder ?? i + 1}</td>
                    <td>
                      {attr.definition?.name ?? attr.attributeDefinitionId}
                      {attr.definition?.unit && (
                        <small className={styles['muted']}>({attr.definition.unit})</small>
                      )}
                    </td>
                    <td>{attr.definition?.type ?? '—'}</td>
                    <td>
                      {attr.definition?.scope ? <ScopeTag scope={attr.definition.scope} locale={locale} /> : '—'}
                    </td>
                    <td>{attr.isRequired ? t('yes') : t('no')}</td>
                    <td>{attr.isFilterable ? t('yes') : t('no')}</td>
                    <td>{attr.isComparable ? t('yes') : t('no')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {schema && schema.groups.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
            {t('attributeGroups', { count: schema.groups.length })}
          </h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {schema.groups.map((g) => (
              <span
                key={g.id}
                style={{
                  fontSize: 12,
                  padding: '3px 10px',
                  borderRadius: 6,
                  background: '#e0f2fe',
                  color: '#0369a1',
                  fontWeight: 500,
                }}
              >
                {g.name}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
