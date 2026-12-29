'use client';

/**
 * ProductForm — shared admin product create/edit form (PHASE 4 P3).
 *
 * Supports:
 * - Create mode: initializes clean defaults, always creates DRAFT
 * - Edit mode: loads existing product + attributes + variants + media
 * - Typed attribute editor from product type schema
 * - Read-only variant display
 * - Media management (add/remove/reorder)
 * - Optimistic locking conflict UX (409)
 * - Unsaved changes protection (beforeunload)
 * - Arabic RTL fields
 */
import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  adminCreateProduct,
  adminUpdateProduct,
  adminGetProductAttributeValues,
  adminSetProductAttributeValues,
  adminRequest,
  AdminApiError,
  AdminProduct,
  fetchAdminCategories,
  fetchAdminBrands,
  fetchProductTypes,
  fetchProductTypeSchema,
  type ProductTypeSchema,
  type AdminCategory,
  type AdminBrand,
  type ProductType,
} from '../../lib/api';
import styles from './product-form.module.css';
import { loadAdminProductEditData } from '../../lib/product-editor-hydration';
import { DEFAULT_LOCALE, getDirection, getAdminProductFormMessage, normalizeLocale } from '@scs/i18n';

// ── Types ──────────────────────────────────────────────────────

interface ProductFormData {
  title: string;
  titleAr: string;
  description: string;
  descriptionAr: string;
  slug: string;
  condition: string;
  categoryId: string;
  brandId: string;
  productTypeId: string;
  gtin: string;
  ean: string;
  mpn: string;
}

interface ProductFormProps {
  mode: 'create' | 'edit';
  canWrite: boolean;
  productId?: string;
}

interface AttrValue {
  attributeDefinitionId: string;
  value: string;
}

const EMPTY_FORM: ProductFormData = {
  title: '',
  titleAr: '',
  description: '',
  descriptionAr: '',
  slug: '',
  condition: 'NEW',
  categoryId: '',
  brandId: '',
  productTypeId: '',
  gtin: '',
  ean: '',
  mpn: '',
};

// CSS class helper — avoids noPropertyAccessFromIndexSignature errors
const s = (name: string) => styles[name] ?? name;

// ── Component ──────────────────────────────────────────────────

export default function ProductForm({ mode, productId, canWrite }: ProductFormProps) {
  const router = useRouter();
  const pathname = usePathname() || '';
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  const direction = getDirection(locale);
  const t = useCallback((key: Parameters<typeof getAdminProductFormMessage>[1], values?: Record<string, string | number>) => getAdminProductFormMessage(locale, key, values), [locale]);

  // Core state
  const [form, setForm] = useState<ProductFormData>(EMPTY_FORM);
  const [initialForm, setInitialForm] = useState<ProductFormData>(EMPTY_FORM);
  const [product, setProduct] = useState<AdminProduct | null>(null);
  const [loading, setLoading] = useState(mode === 'edit');
  const [editLoadRevision, setEditLoadRevision] = useState(0);
  const [editLoadComplete, setEditLoadComplete] = useState(mode !== 'edit');
  const [saving, setSaving] = useState(false);
  const savePending = useRef(false);
  // Reuse the same key if the Admin create request is retried after an ambiguous response.
  const productCreateIdempotencyKeyRef = useRef<string | null>(null);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Conflict state (P3.10)
  const [conflict, setConflict] = useState<{ currentUpdatedAt: string } | null>(null);

  // Typed attributes
  const [typeSchema, setTypeSchema] = useState<ProductTypeSchema | null>(null);
  const [attrValues, setAttrValues] = useState<AttrValue[]>([]);
  const [initialAttrValues, setInitialAttrValues] = useState<AttrValue[]>([]);

  // Variants (read-only)
  const [variants, setVariants] = useState<Array<Record<string, unknown>>>([]);

  // Media
  const [media, setMedia] = useState<Array<{
    id: string; mediaType: string; url: string; displayUrl?: string | null;
    sortOrder: number; altText?: string | null; altTextAr?: string | null;
  }>>([]);
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaBusy, setMediaBusy] = useState(false);
  const [mediaError, setMediaError] = useState('');
  const [pendingMediaUpload, setPendingMediaUpload] = useState<{ storageKey: string; fileName: string } | null>(null);
  const persistedMediaAlt = useRef(new Map<string, string>());
  const hydratedSchemaProductTypeId = useRef<string | null>(null);

  // Reference data
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [brands, setBrands] = useState<AdminBrand[]>([]);
  const [productTypes, setProductTypes] = useState<ProductType[]>([]);

  // Dirty tracking
  const isDirty = useMemo(() => {
    const formChanged = JSON.stringify(form) !== JSON.stringify(initialForm);
    const attrsChanged = JSON.stringify(attrValues) !== JSON.stringify(initialAttrValues);
    return formChanged || attrsChanged;
  }, [form, initialForm, attrValues, initialAttrValues]);

  // beforeunload protection (P3.9)
  const dirtyRef = useRef(isDirty);
  dirtyRef.current = isDirty;
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, []);

  // ── Load data for edit mode ──────────────────────────────────
  useEffect(() => {
    if (mode !== 'edit' || !productId) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    setEditLoadComplete(false);

    (async () => {
      try {
        // Treat every authoritative edit dependency as required. A failed
        // variants/attributes/media read must never become an empty collection.
        const loaded = await loadAdminProductEditData({
          loadProduct: () => adminRequest<AdminProduct>(`products/${encodeURIComponent(productId)}`),
          loadCategories: fetchAdminCategories,
          loadBrands: fetchAdminBrands,
          loadProductTypes: fetchProductTypes,
          loadVariants: () =>
            adminRequest<Array<Record<string, unknown>>>(
              `products/${encodeURIComponent(productId)}/variants`,
            ),
          loadMedia: () =>
            adminRequest<Array<{
              id: string; mediaType: string; url: string; displayUrl?: string | null;
              sortOrder: number; altText?: string | null; altTextAr?: string | null;
            }>>(`admin/products/${encodeURIComponent(productId)}/media`),
          loadAttributeValues: () => adminGetProductAttributeValues(productId),
          loadProductTypeSchema: fetchProductTypeSchema,
        });
        if (cancelled) return;

        const { product: prod, categories: cats, brands: brs, productTypes: types,
          variants: vars, media: med, attributeValues: attrs, productTypeSchema: schema } = loaded;

        const formData: ProductFormData = {
          title: (prod.title as string) || '',
          titleAr: (prod['titleAr'] as string) || (prod['title_ar'] as string) || '',
          description: (prod['description'] as string) || '',
          descriptionAr:
            (prod['descriptionAr'] as string) || (prod['description_ar'] as string) || '',
          slug: (prod.slug as string) || '',
          condition: (prod['condition'] as string) || 'NEW',
          categoryId: (prod['categoryId'] as string) || (prod['category_id'] as string) || '',
          brandId: (prod['brandId'] as string) || (prod['brand_id'] as string) || '',
          productTypeId:
            (prod['productTypeId'] as string) || (prod['product_type_id'] as string) || '',
          gtin: (prod['gtin'] as string) || '',
          ean: (prod['ean'] as string) || '',
          mpn: (prod['mpn'] as string) || '',
        };
        const mapped: AttrValue[] = attrs.map((a) => ({
          attributeDefinitionId: a.attributeDefinitionId,
          value: a.valueText ?? a.optionValue ?? a.valueNumber ?? String(a.valueBoolean ?? ''),
        }));

        setProduct(prod);
        setCategories(cats);
        setBrands(brs);
        setProductTypes(types);
        setVariants(vars || []);
        setMedia(med || []);
        persistedMediaAlt.current = new Map<string, string>((med || []).flatMap((item): Array<[string, string]> => [[`${item.id}:en`, item.altText || ''], [`${item.id}:ar`, item.altTextAr || '']]));
        setMediaError('');
        setAttrValues(mapped);
        setInitialAttrValues(mapped);
        setTypeSchema(schema);
        hydratedSchemaProductTypeId.current = formData.productTypeId || null;
        setForm(formData);
        setInitialForm(formData);
        setEditLoadComplete(true);
      } catch (err) {
        if (!cancelled) {
          setEditLoadComplete(false);
          setError(err instanceof Error ? err.message : t('failedLoad'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [mode, productId, editLoadRevision]);

  // ── Load reference data for create mode ──────────────────────
  useEffect(() => {
    if (mode !== 'create') return;
    Promise.all([fetchAdminCategories(), fetchAdminBrands(), fetchProductTypes()])
      .then(([cats, brs, types]) => {
        setCategories(cats);
        setBrands(brs);
        setProductTypes(types);
      })
      .catch(() => {});
  }, [mode]);

  // ── Load product type schema when type changes ──────────────
  useEffect(() => {
    if (!form.productTypeId) {
      hydratedSchemaProductTypeId.current = null;
      setTypeSchema(null);
      if (mode === 'edit') setEditLoadComplete(true);
      return;
    }
    // The edit snapshot already fetched this exact schema. Avoid a second
    // request that could fail after the complete snapshot has been accepted.
    if (hydratedSchemaProductTypeId.current === form.productTypeId) return;

    let cancelled = false;
    if (mode === 'edit') setEditLoadComplete(false);
    fetchProductTypeSchema(form.productTypeId)
      .then((schema) => {
        if (cancelled) return;
        setTypeSchema(schema);
        hydratedSchemaProductTypeId.current = form.productTypeId;
        if (mode === 'edit') setEditLoadComplete(true);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof AdminApiError && err.status === 404) {
          setTypeSchema(null);
          hydratedSchemaProductTypeId.current = form.productTypeId;
          if (mode === 'edit') setEditLoadComplete(true);
          return;
        }
        setTypeSchema(null);
        setError(err instanceof Error ? err.message : t('failedSchema'));
        if (mode === 'edit') setEditLoadComplete(false);
      });

    return () => {
      cancelled = true;
    };
  }, [form.productTypeId, mode]);

  // ── Field update helper ──────────────────────────────────────
  const updateField = useCallback(
    <K extends keyof ProductFormData>(key: K, value: ProductFormData[K]) => {
      setForm((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  const handleUploadMedia = useCallback(async (file: File) => {
    if (!productId || mediaBusy || pendingMediaUpload) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setMediaError(t('invalidImageType'));
      return;
    }
    if (file.size < 1 || file.size > 5 * 1024 * 1024) {
      setMediaError(t('invalidImageSize'));
      return;
    }

    setMediaBusy(true);
    setMediaError('');
    let storageKey: string | null = null;
    let uploadedSuccessfully = false;
    try {
      const signed = await adminRequest<{ uploadUrl: string; storageKey: string }>(
        `admin/products/${encodeURIComponent(productId)}/media/presign`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileName: file.name, mimeType: file.type, fileSize: file.size }),
        },
      );
      storageKey = signed.storageKey;
      const uploaded = await fetch(signed.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!uploaded.ok) throw new Error(`Image upload failed (${uploaded.status})`);
      uploadedSuccessfully = true;

      const created = await adminRequest<{
        id: string; mediaType: string; url: string; displayUrl?: string | null;
        sortOrder: number; altText?: string | null; altTextAr?: string | null;
      }>(`admin/products/${encodeURIComponent(productId)}/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: storageKey }),
      });
      setMedia((prev) => [...prev, created].sort((a, b) => a.sortOrder - b.sortOrder));
    } catch (err) {
      if (storageKey && uploadedSuccessfully) setPendingMediaUpload({ storageKey, fileName: file.name });
      setMediaError(err instanceof Error ? err.message : t('failedUpload'));
    } finally {
      setMediaBusy(false);
    }
  }, [productId, mediaBusy, pendingMediaUpload, t]);

  const handleRetryMediaAttach = useCallback(async () => {
    if (!productId || !pendingMediaUpload || mediaBusy) return;
    setMediaBusy(true);
    setMediaError('');
    try {
      const created = await adminRequest<{
        id: string; mediaType: string; url: string; displayUrl?: string | null;
        sortOrder: number; altText?: string | null; altTextAr?: string | null;
      }>(`admin/products/${encodeURIComponent(productId)}/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: pendingMediaUpload.storageKey }),
      });
      setMedia((prev) => [...prev, created].sort((a, b) => a.sortOrder - b.sortOrder));
      setPendingMediaUpload(null);
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : t('failedAttach'));
    } finally {
      setMediaBusy(false);
    }
  }, [productId, pendingMediaUpload, mediaBusy, t]);

  // ── Persisted Admin product-media operations ─────────────────
  const handleAddMedia = useCallback(async () => {
    if (!productId || !mediaUrl.trim() || mediaBusy) return;
    setMediaBusy(true);
    setMediaError('');
    try {
      const created = await adminRequest<{
        id: string; mediaType: string; url: string; displayUrl?: string | null;
        sortOrder: number; altText?: string | null; altTextAr?: string | null;
      }>(`admin/products/${encodeURIComponent(productId)}/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: mediaUrl.trim() }),
      });
      setMedia((prev) => [...prev, created].sort((a, b) => a.sortOrder - b.sortOrder));
      setMediaUrl('');
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : t('failedAddMedia'));
    } finally {
      setMediaBusy(false);
    }
  }, [productId, mediaUrl, mediaBusy, t]);

  const handleRemoveMedia = useCallback(async (mediaId: string) => {
    if (!productId || mediaBusy) return;
    setMediaBusy(true);
    setMediaError('');
    try {
      await adminRequest<void>(`admin/products/${encodeURIComponent(productId)}/media/${encodeURIComponent(mediaId)}`, {
        method: 'DELETE',
      });
      setMedia((prev) => prev
        .filter((item) => item.id !== mediaId)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((item, index) => ({ ...item, sortOrder: index })));
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : t('failedRemoveMedia'));
    } finally {
      setMediaBusy(false);
    }
  }, [productId, mediaBusy, t]);

  const handleReorderMedia = useCallback(async (mediaId: string, direction: -1 | 1) => {
    if (!productId || mediaBusy) return;
    const ordered = [...media].sort((a, b) => a.sortOrder - b.sortOrder);
    const from = ordered.findIndex((item) => item.id === mediaId);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= ordered.length) return;
    [ordered[from], ordered[to]] = [ordered[to]!, ordered[from]!];
    setMediaBusy(true);
    setMediaError('');
    try {
      await adminRequest<{ success: boolean }>(`admin/products/${encodeURIComponent(productId)}/media/reorder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order: ordered.map((item) => item.id) }),
      });
      setMedia(ordered.map((item, index) => ({ ...item, sortOrder: index })));
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : t('failedReorderMedia'));
    } finally {
      setMediaBusy(false);
    }
  }, [productId, media, mediaBusy, t]);

  const handleUpdateMediaAlt = useCallback(async (
    item: { id: string; altText?: string | null; altTextAr?: string | null },
    nextValue: string,
    language: 'en' | 'ar',
  ) => {
    if (!productId) return;
    const field = language === 'ar' ? 'altTextAr' : 'altText';
    const mapKey = `${item.id}:${language}`;
    const previous = persistedMediaAlt.current.get(mapKey) ?? item[field] ?? '';
    try {
      const updated = await adminRequest<{ altText?: string | null; altTextAr?: string | null }>(
        `admin/products/${encodeURIComponent(productId)}/media/${encodeURIComponent(item.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(language === 'ar' ? { altTextAr: nextValue } : { altText: nextValue }),
        },
      );
      const savedAltText = (language === 'ar' ? updated.altTextAr : updated.altText) ?? '';
      persistedMediaAlt.current.set(mapKey, savedAltText);
      setMedia((prev) => prev.map((mediaItem) => mediaItem.id === item.id
        ? { ...mediaItem, [field]: savedAltText }
        : mediaItem));
    } catch (err) {
      setMedia((prev) => prev.map((mediaItem) => mediaItem.id === item.id
        ? { ...mediaItem, [field]: previous }
        : mediaItem));
      setMediaError(err instanceof Error ? err.message : t('failedSaveAlt'));
    }
  }, [productId, t]);

  // ── Save handler ─────────────────────────────────────────────
  const handleSave = useCallback(async () => {
    if (!canWrite || savePending.current || (mode === 'edit' && !editLoadComplete)) return;
    savePending.current = true;
    setSaving(true);
    setError('');
    setSuccessMsg('');
    setConflict(null);

    try {
      if (mode === 'create') {
        if (!productCreateIdempotencyKeyRef.current) {
          productCreateIdempotencyKeyRef.current = globalThis.crypto.randomUUID();
        }
        const result = await adminCreateProduct({
          title: form.title,
          titleAr: form.titleAr || undefined,
          slug: form.slug || undefined,
          description: form.description || undefined,
          descriptionAr: form.descriptionAr || undefined,
          condition: form.condition || undefined,
          categoryId: form.categoryId || undefined,
          brandId: form.brandId || undefined,
          productTypeId: form.productTypeId || undefined,
          gtin: form.gtin || undefined,
          ean: form.ean || undefined,
          mpn: form.mpn || undefined,
        }, productCreateIdempotencyKeyRef.current);
        const newId = (result as { id: string }).id;
        if (newId && form.productTypeId && attrValues.length > 0) {
          await adminSetProductAttributeValues(
            newId,
            attrValues.map((a) => ({
              attributeDefinitionId: a.attributeDefinitionId,
              value: a.value || null,
            })),
          );
        }
        setSuccessMsg(t('created'));
        setInitialForm(form);
        setInitialAttrValues(attrValues);
        if (newId) router.push(`/products/${newId}/edit`);
      } else if (mode === 'edit' && productId && product) {
        const updatedAt = (product['updatedAt'] as string) || (product['updated_at'] as string);
        await adminUpdateProduct(productId, {
          title: form.title,
          titleAr: form.titleAr || undefined,
          description: form.description || undefined,
          descriptionAr: form.descriptionAr || undefined,
          slug: form.slug || undefined,
          condition: form.condition || undefined,
          categoryId: form.categoryId || undefined,
          brandId: form.brandId || undefined,
          productTypeId: form.productTypeId || null,
          gtin: form.gtin || null,
          ean: form.ean || null,
          mpn: form.mpn || null,
          updatedAt,
        });
        if (form.productTypeId && attrValues.length > 0) {
          await adminSetProductAttributeValues(
            productId,
            attrValues.map((a) => ({
              attributeDefinitionId: a.attributeDefinitionId,
              value: a.value || null,
            })),
          );
        }
        const refreshed = await adminRequest<AdminProduct>(
          `products/${encodeURIComponent(productId)}`,
        );
        setProduct(refreshed);
        setInitialForm(form);
        setInitialAttrValues(attrValues);
        setSuccessMsg(t('saved'));
      }
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 409) {
        setConflict({ currentUpdatedAt: (err.body['currentUpdatedAt'] as string) || '' });
      } else {
        setError(err instanceof Error ? err.message : t('saveFailed'));
      }
    } finally {
      savePending.current = false;
      setSaving(false);
    }
  }, [canWrite, mode, editLoadComplete, form, attrValues, productId, product, router, t]);

  // ── Conflict reload ──────────────────────────────────────────
  const handleConflictReload = useCallback(() => {
    if (!productId) return;
    setConflict(null);
    setError('');
    // Rehydrate the entire edit snapshot, not only the product row.
    setEditLoadRevision((revision) => revision + 1);
  }, [productId]);

  const handleConflictDiscard = useCallback(() => {
    setConflict(null);
    router.push(productId ? `/products/${productId}` : '/products');
  }, [router, productId]);

  // ── Attribute value update ───────────────────────────────────
  const updateAttrValue = useCallback((attrId: string, value: string) => {
    setAttrValues((prev) => {
      const existing = prev.find((a) => a.attributeDefinitionId === attrId);
      if (existing) {
        return prev.map((a) => (a.attributeDefinitionId === attrId ? { ...a, value } : a));
      }
      return [...prev, { attributeDefinitionId: attrId, value }];
    });
  }, []);

  // ── Loading / error states ───────────────────────────────────
  if (loading) {
    return (
      <div dir={direction} lang={locale} style={{ padding: 48, textAlign: 'center', color: '#5b6b74' }}>{t('loading')}</div>
    );
  }

  if (mode === 'edit' && error && !product) {
    return (
      <div className={s('content')} dir={direction} lang={locale} style={{ padding: 24 }}>
        <div className={s('errorBanner')}>{error}</div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <button type="button" className={s('btnPrimary')} onClick={() => setEditLoadRevision((revision) => revision + 1)}>
            {t('retryLoad')}
          </button>
          <Link href="/products" style={{ color: '#1e6178' }}>
            ← Back to products
          </Link>
        </div>
      </div>
    );
  }

  const status = product ? (product.status as string) || 'DRAFT' : 'DRAFT';
  const hasVariantsOrOffers = variants.length > 0;

  return (
    <div className={s('shell')} dir={direction} lang={locale}>
      {/* Header */}
      <div className={s('header')}>
        <div style={{ marginBottom: 8 }}>
          <Link
            href="/products"
            style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13, textDecoration: 'none' }}
          >
            {t('backToProducts')}
          </Link>
        </div>
        <h1>
          {mode === 'create' ? t('createTitle') : t('editTitle', { title: product?.title || productId || '' })}
          {isDirty && <span className={s('dirtyIndicator')} title={t("unsaved")} />}
        </h1>
        <p>
          {mode === 'create'
            ? t('newProductSubtitle')
            : t('status', { status })}
        </p>
      </div>

      <div className={s('content')}>
        {/* Conflict banner (P3.10) */}
        {conflict && (
          <div className={s('conflictBanner')} role="alert">
            <h3>{t('conflictTitle')}</h3>
            <p>
              {t('conflictBody')}
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className={s('btnPrimary')} onClick={handleConflictReload}>
                Reload
              </button>
              <button type="button" className={s('btnSecondary')} onClick={handleConflictDiscard}>
                Discard &amp; Leave
              </button>
            </div>
          </div>
        )}

        {error && !conflict && (
          <div className={s('errorBanner')} role="alert">
            {error}
            {mode === 'edit' && !editLoadComplete && (
              <button
                type="button"
                className={s('btnSecondary')}
                onClick={() => setEditLoadRevision((revision) => revision + 1)}
                style={{ marginLeft: 12 }}
              >
                {t('retryLoad')}
              </button>
            )}
          </div>
        )}
        {successMsg && <div className={s('successBanner')}>{successMsg}</div>}

        {/* ── Identity Section ─────────────────────────────────── */}
        <div className={s('section')}>
          <h2 className={s('sectionTitle')}>{t('identity')}</h2>
          <div className={s('fieldGrid')}>
            <div className={s('field')}>
              <label htmlFor="title">
                {t('title')}<span className={s('required')}>*</span>
              </label>
              <input
                id="title"
                value={form.title}
                onChange={(e) => updateField('title', e.target.value)}
                required
                placeholder={t("titlePlaceholder")}
              />
            </div>
            <div className={s('field')}>
              <label htmlFor="titleAr">{t('titleAr')}</label>
              <input
                id="titleAr"
                dir="rtl"
                value={form.titleAr}
                onChange={(e) => updateField('titleAr', e.target.value)}
                placeholder="عنوان المنتج"
              />
            </div>
            <div className={s('field')}>
              <label htmlFor="slug">
                {t('slug')}<span className={s('required')}>*</span>
              </label>
              <input
                id="slug"
                value={form.slug}
                onChange={(e) => updateField('slug', e.target.value)}
                placeholder="product-slug"
              />
            </div>
            <div className={s('field')}>
              <label htmlFor="condition">{t('condition')}</label>
              <select
                id="condition"
                value={form.condition}
                onChange={(e) => updateField('condition', e.target.value)}
              >
                <option value="NEW">{t('newCondition')}</option>
                <option value="USED">{t('usedCondition')}</option>
                <option value="REFURBISHED">{t('refurbishedCondition')}</option>
              </select>
            </div>
          </div>
          <div className={s('fieldGrid')} style={{ marginTop: 14 }}>
            <div className={s('field')}>
              <label htmlFor="description">{t('description')}</label>
              <textarea
                id="description"
                value={form.description}
                onChange={(e) => updateField('description', e.target.value)}
                rows={3}
                placeholder={t("descriptionPlaceholder")}
              />
            </div>
            <div className={s('field')}>
              <label htmlFor="descriptionAr">{t('descriptionAr')}</label>
              <textarea
                id="descriptionAr"
                dir="rtl"
                value={form.descriptionAr}
                onChange={(e) => updateField('descriptionAr', e.target.value)}
                rows={3}
                placeholder="وصف المنتج"
              />
            </div>
          </div>
          <div style={{ marginTop: 18 }}>
            <h3 style={{ fontSize: 14, fontWeight: 600, color: '#0f3340', marginBottom: 12 }}>
              Identifiers
            </h3>
            <div className={s('fieldGrid')}>
              <div className={s('field')}>
                <label htmlFor="gtin">GTIN</label>
                <input
                  id="gtin"
                  value={form.gtin}
                  onChange={(e) => updateField('gtin', e.target.value)}
                  placeholder={t("gtinPlaceholder")}
                />
                <span className={s('help')}>{t('uniqueAcrossProducts')}</span>
              </div>
              <div className={s('field')}>
                <label htmlFor="ean">EAN</label>
                <input
                  id="ean"
                  value={form.ean}
                  onChange={(e) => updateField('ean', e.target.value)}
                  placeholder={t("eanPlaceholder")}
                />
                <span className={s('help')}>{t('uniqueAcrossProducts')}</span>
              </div>
              <div className={s('field')}>
                <label htmlFor="mpn">MPN</label>
                <input
                  id="mpn"
                  value={form.mpn}
                  onChange={(e) => updateField('mpn', e.target.value)}
                  placeholder={t("mpnPlaceholder")}
                />
                <span className={s('help')}>{t('notUnique')}</span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Classification Section ───────────────────────────── */}
        <div className={s('section')}>
          <h2 className={s('sectionTitle')}>{t('classification')}</h2>
          <div className={s('fieldGrid')}>
            <div className={s('field')}>
              <label htmlFor="categoryId">{t('category')}</label>
              <select
                id="categoryId"
                value={form.categoryId}
                onChange={(e) => updateField('categoryId', e.target.value)}
              >
                <option value="">{t('selectCategory')}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className={s('field')}>
              <label htmlFor="brandId">{t('brand')}</label>
              <select
                id="brandId"
                value={form.brandId}
                onChange={(e) => updateField('brandId', e.target.value)}
              >
                <option value="">{t('selectBrand')}</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div className={s('field')}>
              <label htmlFor="productTypeId">{t('productType')}</label>
              <select
                id="productTypeId"
                value={form.productTypeId}
                onChange={(e) => {
                  if (
                    hasVariantsOrOffers &&
                    mode === 'edit' &&
                    form.productTypeId &&
                    e.target.value !== form.productTypeId
                  ) {
                    setError(
                      'Cannot change product type: this product has variants or merchant offers. Remove them first.',
                    );
                    return;
                  }
                  updateField('productTypeId', e.target.value);
                  setAttrValues([]);
                  setInitialAttrValues([]);
                }}
              >
                <option value="">{t('selectProductType')}</option>
                {productTypes
                  .filter((pt) => pt.status === 'PUBLISHED')
                  .map((pt) => (
                    <option key={pt.id} value={pt.id}>
                      {pt.name} ({pt.code})
                    </option>
                  ))}
              </select>
              {hasVariantsOrOffers && mode === 'edit' && (
                <span className={s('help')} style={{ color: '#b3372f' }}>
                  Cannot change: product has variants/offers
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ── Attributes Section (P3.5) ────────────────────────── */}
        {typeSchema && (
          <div className={s('section')}>
            <h2 className={s('sectionTitle')}>
              {t('attributes')}{' '}
              <span className={s('badge') + ' ' + s('badgeOptional')}>
                {t('attributeCount', { count: typeSchema.attributes.length })}
              </span>
            </h2>
            <p className={s('sectionSubtitle')}>{t('fromProductType', { name: typeSchema.name })}</p>
            {typeSchema.groups.map((group) => {
              const groupAttrs = typeSchema.attributes
                .filter((a) => !!a.definition)
                .sort((a, b) => a.displayOrder - b.displayOrder);
              if (groupAttrs.length === 0) return null;
              return (
                <div key={group.id} className={s('attrGroup')}>
                  <div className={s('attrGroupTitle')}>{group.name}</div>
                  <div className={s('fieldGrid')}>
                    {groupAttrs.map((attr) => {
                      const def = attr.definition;
                      if (!def) return null;
                      const currentVal =
                        attrValues.find(
                          (a) => a.attributeDefinitionId === attr.attributeDefinitionId,
                        )?.value || '';
                      return renderAttrField(
                        attr.attributeDefinitionId,
                        def.type,
                        def.name,
                        currentVal,
                        attr.isRequired,
                        attr.options || [],
                        (v) => updateAttrValue(attr.attributeDefinitionId, v),
                        locale,
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {typeSchema.groups.length === 0 &&
              typeSchema.attributes.filter((a) => a.definition).length > 0 && (
                <div className={s('fieldGrid')}>
                  {typeSchema.attributes.map((attr) => {
                    const def = attr.definition;
                    if (!def) return null;
                    const currentVal =
                      attrValues.find((a) => a.attributeDefinitionId === attr.attributeDefinitionId)
                        ?.value || '';
                    return renderAttrField(
                      attr.attributeDefinitionId,
                      def.type,
                      def.name,
                      currentVal,
                      attr.isRequired,
                      attr.options || [],
                      (v) => updateAttrValue(attr.attributeDefinitionId, v),
                      locale,
                    );
                  })}
                </div>
              )}
          </div>
        )}

        {/* ── Variants Section (P3.6, read-only) ───────────────── */}
        <div className={s('section')}>
          <h2 className={s('sectionTitle')}>
            {t('variants')} <span className={s('badge') + ' ' + s('badgeOptional')}>{t('readOnly')}</span>
          </h2>
          {variants.length > 0 ? (
            <table className={s('variantTable')}>
              <thead>
                <tr>
                  <th>{t('sku')}</th>
                  <th>{t('title')}</th>
                  <th>{t('active')}</th>
                </tr>
              </thead>
              <tbody>
                {variants.map((v, i) => (
                  <tr key={String(v['id'] || i)}>
                    <td>{String(v['sku'] || '—')}</td>
                    <td>{String(v['title'] || '—')}</td>
                    <td>{v['isActive'] === false ? t('inactive') : t('active')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p style={{ color: '#5b6b74', fontSize: 13 }}>
              {mode === 'create'
                ? t('variantsAfterCreate')
                : t('noVariants')}
            </p>
          )}
        </div>

        {/* ── Media Section (P3.7) ─────────────────────────────── */}
        <div className={s('section')}>
          <h2 className={s('sectionTitle')}>{t('media')}</h2>
          {mediaError && <div className={s('errorBanner')} role="alert">{mediaError}</div>}
          {mode === 'edit' && productId && (
            <div className={s('fieldGrid')} style={{ marginBottom: 14 }}>
              <div className={s('field')}>
                <label htmlFor="admin-product-media-file">{t('uploadImage')}</label>
                <input
                  id="admin-product-media-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={mediaBusy || media.length >= 20 || !!pendingMediaUpload}
                  onChange={(e) => {
                    const file = e.currentTarget.files?.[0];
                    e.currentTarget.value = '';
                    if (file) void handleUploadMedia(file);
                  }}
                />
                <span className={s('help')}>{t('uploadHelp')}</span>
              </div>
              <div className={s('field')}>
                <label htmlFor="admin-product-media-url">{t('externalImageUrl')}</label>
                <input
                  id="admin-product-media-url"
                  type="url"
                  value={mediaUrl}
                  onChange={(e) => setMediaUrl(e.target.value)}
                  placeholder="https://example.com/product-image.jpg"
                  maxLength={2048}
                />
              </div>
              <div className={s('field')} style={{ alignSelf: 'end' }}>
                <button type="button" className={s('btnPrimary')}
                  disabled={mediaBusy || !mediaUrl.trim() || media.length >= 20 || !!pendingMediaUpload}
                  onClick={() => void handleAddMedia()}>
                  {mediaBusy ? t('saving') : t('addUrl')}
                </button>
              </div>
            </div>
          )}
          {pendingMediaUpload && (
            <div className={s('warningBanner')} role="status" style={{ marginBottom: 12 }}>
              {t('pendingUpload', { fileName: pendingMediaUpload.fileName })}
              <button type="button" className={s('btnSecondary')} disabled={mediaBusy}
                onClick={() => void handleRetryMediaAttach()}>{t('retryAttachment')}</button>
            </div>
          )}
          {media.length > 0 ? (
            <div className={s('mediaGrid')}>
              {[...media]
                .sort((a, b) => a.sortOrder - b.sortOrder)
                .map((item, index, ordered) => (
                  <div key={item.id} className={s('mediaItem')}>
                    {item.mediaType === 'IMAGE' ? (
                      <img src={item.displayUrl || item.url} alt={item.altText || ''} loading="lazy" />
                    ) : (
                      <div style={{ height: 120, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f7f9fa', borderRadius: 4 }}>
                        <span style={{ fontSize: 12, color: '#5b6b74' }}>{item.mediaType}</span>
                      </div>
                    )}
                    <div className={s('field')} style={{ padding: '6px 8px' }}>
                      <label htmlFor={`media-alt-${item.id}`}>{t('altTextEnglish')}</label>
                      <input
                        id={`media-alt-${item.id}`}
                        value={item.altText || ''}
                        maxLength={300}
                        onChange={(e) => setMedia((prev) => prev.map((m) => m.id === item.id ? { ...m, altText: e.target.value } : m))}
                        onBlur={(e) => void handleUpdateMediaAlt(item, e.currentTarget.value, 'en')}
                        disabled={mediaBusy}
                      />
                    </div>
                    <div className={s('field')} style={{ padding: '6px 8px' }}>
                      <label htmlFor={`media-alt-ar-${item.id}`}>{t('altTextArabic')}</label>
                      <input id={`media-alt-ar-${item.id}`} dir="rtl" value={item.altTextAr || ''} maxLength={300}
                        onChange={(e) => setMedia((prev) => prev.map((m) => m.id === item.id ? { ...m, altTextAr: e.target.value } : m))}
                        onBlur={(e) => void handleUpdateMediaAlt(item, e.currentTarget.value, 'ar')} disabled={mediaBusy} />
                    </div>
                    <div className={s('mediaActions')}>
                      <button type="button" disabled={mediaBusy || index === 0}
                        onClick={() => void handleReorderMedia(item.id, -1)}>{t('moveUp')}</button>
                      <button type="button" disabled={mediaBusy || index === ordered.length - 1}
                        onClick={() => void handleReorderMedia(item.id, 1)}>{t('moveDown')}</button>
                      <button type="button" disabled={mediaBusy}
                        onClick={() => void handleRemoveMedia(item.id)}>{t('remove')}</button>
                    </div>
                  </div>
                ))}
            </div>
          ) : (
            <p style={{ color: '#5b6b74', fontSize: 13 }}>
              {mode === 'create' ? t('saveBeforeMedia') : t('noMedia')}
            </p>
          )}
        </div>

        {/* ── Review Section (P3.8) ────────────────────────────── */}
        <div className={s('section')}>
          <h2 className={s('sectionTitle')}>{t('reviewPublish')}</h2>
          <div>
            <div className={s('reviewItem')}>
              <span>Title</span>
              <span>
                {form.title ? (
                  '✓'
                ) : (
                  <span className={s('badge') + ' ' + s('badgeMissing')}>{t('missing')}</span>
                )}
              </span>
            </div>
            <div className={s('reviewItem')}>
              <span>Slug</span>
              <span>
                {form.slug ? (
                  '✓'
                ) : (
                  <span className={s('badge') + ' ' + s('badgeMissing')}>{t('missing')}</span>
                )}
              </span>
            </div>
            <div className={s('reviewItem')}>
              <span>Category</span>
              <span>
                {form.categoryId ? (
                  '✓'
                ) : (
                  <span className={s('badge') + ' ' + s('badgeOptional')}>{t('optional')}</span>
                )}
              </span>
            </div>
            <div className={s('reviewItem')}>
              <span>Product Type</span>
              <span>
                {form.productTypeId ? (
                  '✓'
                ) : (
                  <span className={s('badge') + ' ' + s('badgeOptional')}>{t('optional')}</span>
                )}
              </span>
            </div>
            {typeSchema &&
              typeSchema.attributes
                .filter((a) => a.isRequired)
                .map((attr) => {
                  const hasValue = attrValues.some(
                    (a) => a.attributeDefinitionId === attr.attributeDefinitionId && a.value,
                  );
                  return (
                    <div key={attr.attributeDefinitionId} className={s('reviewItem')}>
                      <span>{attr.definition?.name || t('attributes')} ({t('required')})</span>
                      <span>
                        {hasValue ? (
                          '✓'
                        ) : (
                          <span className={s('badge') + ' ' + s('badgeMissing')}>{t('missing')}</span>
                        )}
                      </span>
                    </div>
                  );
                })}
          </div>
          {mode === 'create' && (
            <div className={s('warningBanner')} style={{ marginTop: 12 }}>
              {t('draftNotice')}.
            </div>
          )}
        </div>

        {/* ── Actions ──────────────────────────────────────────── */}
        <div className={s('actions')}>
          <button
            type="button"
            className={s('btnPrimary')}
            disabled={!canWrite || saving || !form.title || !form.slug || (mode === 'edit' && !editLoadComplete)}
            onClick={handleSave}
          >
            {saving ? t('saving') : mode === 'create' ? t('createProduct') : t('saveChanges')}
          </button>
          <Link
            href={productId ? `/products/${productId}` : '/products'}
            className={s('btnSecondary')}
          >
            {t('cancel')}
          </Link>
          {isDirty && (
            <span style={{ fontSize: 12, color: '#f59e0b', fontWeight: 500 }}>{t('unsaved')}</span>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Attribute field renderer ───────────────────────────────────

function renderAttrField(
  attrId: string,
  type: string,
  label: string,
  value: string,
  isRequired: boolean,
  options: Array<{ id: string; value: string; label: string | null }>,
  onChange: (value: string) => void,
  locale: 'ar' | 'en',
) {
  const t = (key: Parameters<typeof getAdminProductFormMessage>[1]) => getAdminProductFormMessage(locale, key);
  const lbl = (
    <label htmlFor={`attr-${attrId}`}>
      {label}
      {isRequired && <span className={s('required')}>*</span>}
    </label>
  );

  if (options.length > 0) {
    return (
      <div key={attrId} className={s('field')}>
        {lbl}
        <select id={`attr-${attrId}`} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t('select')}</option>
          {options.map((o) => (
            <option key={o.id} value={o.value}>
              {o.label || o.value}
            </option>
          ))}
        </select>
      </div>
    );
  }
  if (type === 'BOOLEAN') {
    return (
      <div key={attrId} className={s('field')}>
        {lbl}
        <select id={`attr-${attrId}`} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t('select')}</option>
          <option value="true">{t('yes')}</option>
          <option value="false">{t('no')}</option>
        </select>
      </div>
    );
  }
  if (type === 'INTEGER' || type === 'DECIMAL') {
    return (
      <div key={attrId} className={s('field')}>
        {lbl}
        <input
          id={`attr-${attrId}`}
          type="number"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          step={type === 'INTEGER' ? '1' : 'any'}
        />
      </div>
    );
  }
  if (type === 'DATE') {
    return (
      <div key={attrId} className={s('field')}>
        {lbl}
        <input
          id={`attr-${attrId}`}
          type="date"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    );
  }
  if (type === 'DATETIME') {
    return (
      <div key={attrId} className={s('field')}>
        {lbl}
        <input
          id={`attr-${attrId}`}
          type="datetime-local"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    );
  }
  if (type === 'LONG_TEXT') {
    return (
      <div key={attrId} className={s('field')}>
        {lbl}
        <textarea
          id={`attr-${attrId}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={3}
        />
      </div>
    );
  }
  const inputType = type === 'COLOR' ? 'color' : type === 'URL' ? 'url' : 'text';
  return (
    <div key={attrId} className={s('field')}>
      {lbl}
      <input
        id={`attr-${attrId}`}
        type={inputType}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
