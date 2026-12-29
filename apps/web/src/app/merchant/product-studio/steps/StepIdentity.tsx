'use client';

import { useProductStudioMessages } from '../../../../hooks/useProductStudioMessages';

import React, { useState } from 'react';
import {
  Category,
  Brand,
  ProductTypeSummary,
  Product,
  CanonicalProductSummary,
} from '../../../../lib/buyer-api';
import { type StudioState } from '../../../../hooks/useProductStudio';

interface StepIdentityProps {
  state: StudioState;
  setState: React.Dispatch<React.SetStateAction<StudioState>>;
  stores: Array<{ id: string; displayName: string; currency?: string }>;
  categories: Category[];
  brands: Brand[];
  productTypes: ProductTypeSummary[];
  productTypesLoading?: boolean;
  productTypesError?: string;
  canonicalMatches: Product[];
  onSearchCanonical: (query: {
    gtin?: string;
    ean?: string;
    mpn?: string;
    title?: string;
  }) => Promise<Product[]>;
  canonicalSearchResults?: CanonicalProductSummary[];
  onSearchCanonicalFreeText?: (params: {
    search?: string;
    brandId?: string;
    categoryId?: string;
  }) => Promise<CanonicalProductSummary[]>;
  /** PHASE 4 P6 — Edit mode disables immutable fields and hides canonical search. */
  editMode?: boolean;
}

export default function StepIdentity({
  state,
  setState,
  stores,
  categories,
  brands,
  productTypes,
  productTypesLoading = false,
  productTypesError = '',
  canonicalMatches,
  onSearchCanonical,
  canonicalSearchResults = [],
  onSearchCanonicalFreeText,
  editMode,
}: StepIdentityProps) {
  const t = useProductStudioMessages();
  const [searching, setSearching] = useState(false);
  const [freeTextQuery, setFreeTextQuery] = useState('');
  const [freeTextSearching, setFreeTextSearching] = useState(false);
  const usingExistingProduct = Boolean(state.useExistingProductId);

  const handleIdentifierSearch = async () => {
    if (!state.gtin && !state.ean && !state.mpn) return;
    setSearching(true);
    await onSearchCanonical({
      gtin: state.gtin || undefined,
      ean: state.ean || undefined,
      mpn: state.mpn || undefined,
    });
    setSearching(false);
  };

  const handleUseExisting = (product: Product | CanonicalProductSummary) => {
    setState((prev) => ({
      ...prev,
      useExistingProductId: product.id,
      productId: null,
      productUpdatedAt: null,
      title: product.title,
      titleAr: product.titleAr ?? '',
      slug: product.slug ?? '',
      description: 'description' in product ? (product.description ?? '') : '',
      descriptionAr: 'descriptionAr' in product ? (product.descriptionAr ?? '') : '',
      categoryId: product.categoryId ?? '',
      brandId: product.brandId ?? '',
      productTypeId: 'productTypeId' in product ? (product.productTypeId ?? '') : '',
      gtin: product.gtin ?? '',
      ean: product.ean ?? '',
      mpn: product.mpn ?? '',
      attributeValues: {},
      variantDimensions: {},
      enabledCombinations: new Set(),
      mediaItems: [],
      selectedExistingVariantId: null,
    }));
  };

  const handleFreeTextSearch = async () => {
    if (!onSearchCanonicalFreeText) return;
    setFreeTextSearching(true);
    await onSearchCanonicalFreeText({
      search: freeTextQuery || undefined,
      brandId: state.brandId || undefined,
      categoryId: state.categoryId || undefined,
    });
    setFreeTextSearching(false);
  };

  return (
    <StepCard
      title={editMode ? t('Product Identity') : t('Product Identity')}
      subtitle={
        editMode
          ? t('Edit product details. Store and product type cannot be changed.')
          : t('Choose category, brand, product type, and basic info. Search by GTIN/EAN/MPN to find existing products.')
      }
    >
      <Field label={t('Store *')}>
        <select
          value={state.storeId}
          onChange={(e) => {
            const selectedStore = stores.find((store) => store.id === e.target.value);
            setState((prev) => ({
              ...prev,
              storeId: e.target.value,
              currency: selectedStore?.currency || prev.currency,
            }));
          }}
          disabled={editMode}
        >
          <option value="">{t('Select store…')}</option>
          {stores.map((s) => (
            <option key={s.id} value={s.id}>
              {s.displayName}
            </option>
          ))}
        </select>
      </Field>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
        <Field label={t('Category')}>
          <select
            value={state.categoryId}
            onChange={(e) => setState((prev) => ({ ...prev, categoryId: e.target.value }))}
            disabled={usingExistingProduct}
          >
            <option value="">{t('Select category…')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('Brand')}>
          <select
            value={state.brandId}
            onChange={(e) => setState((prev) => ({ ...prev, brandId: e.target.value }))}
            disabled={usingExistingProduct}
          >
            <option value="">{t('Select brand…')}</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('Product Type')}>
          <select
            value={state.productTypeId}
            onChange={(e) => setState((prev) => ({ ...prev, productTypeId: e.target.value }))}
            disabled={editMode || usingExistingProduct}
          >
            <option value="">{t('Select product type…')}</option>
            {productTypes
              .filter((pt) => !state.categoryId || pt.categoryId === state.categoryId)
              .map((pt) => (
                <option key={pt.id} value={pt.id}>
                  {pt.name} (v{pt.version})
                </option>
              ))}
          </select>
          {productTypesLoading ? (
            <p style={{ fontSize: 11, color: '#5b6b74', margin: '6px 0 0' }}>{t('Loading published product types…')}</p>
          ) : productTypesError ? (
            <p role="alert" style={{ fontSize: 11, color: '#991b1b', margin: '6px 0 0' }}>{productTypesError}</p>
          ) : productTypes.filter((pt) => !state.categoryId || pt.categoryId === state.categoryId).length === 0 ? (
            <p style={{ fontSize: 11, color: '#5b6b74', margin: '6px 0 0' }}>
              {productTypes.length === 0
                ? t('No published product types are available yet. A platform administrator must publish a product type before it can be used here.')
                : t('No published product types are available for this category.')}
            </p>
          ) : null}
        </Field>
      </div>

      {/* Identifier search — hidden in edit mode */}
      {!editMode && !usingExistingProduct && (
        <div
          style={{
            padding: 12,
            background: '#f7f9fa',
            borderRadius: 8,
            border: '1px solid #e5ecf0',
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, color: '#16232b', marginBottom: 8 }}>
            {t('Find Existing Product (optional)')}
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr 1fr auto',
              gap: 8,
              alignItems: 'end',
            }}
          >
            <Field label="GTIN">
              <input
                value={state.gtin}
                onChange={(e) => setState((prev) => ({ ...prev, gtin: e.target.value }))}
                placeholder={t('Global Trade Item Number')}
              />
            </Field>
            <Field label="EAN">
              <input
                value={state.ean}
                onChange={(e) => setState((prev) => ({ ...prev, ean: e.target.value }))}
              />
            </Field>
            <Field label="MPN">
              <input
                value={state.mpn}
                onChange={(e) => setState((prev) => ({ ...prev, mpn: e.target.value }))}
                placeholder={t('Manufacturer Part Number')}
              />
            </Field>
            <button
              type="button"
              onClick={handleIdentifierSearch}
              disabled={searching}
              style={{
                padding: '9px 16px',
                fontSize: 13,
                border: '1px solid #d9e2e6',
                borderRadius: 6,
                cursor: searching ? 'wait' : 'pointer',
                background: '#fff',
                fontWeight: 500,
              }}
            >
              {searching ? t('Searching…') : t('Search')}
            </button>
          </div>
          {canonicalMatches.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#16232b', marginBottom: 6 }}>
                Found {canonicalMatches.length} match(es):
              </div>
              {canonicalMatches.map((p) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '8px 12px',
                    background: '#fff',
                    borderRadius: 6,
                    marginBottom: 4,
                    border: '1px solid #e5ecf0',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#16232b' }}>{p.title}</div>
                    <div style={{ fontSize: 11, color: '#5b6b74' }}>{p.id.substring(0, 8)}…</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleUseExisting(p)}
                    style={{
                      padding: '5px 12px',
                      fontSize: 12,
                      background: '#0f3340',
                      color: '#fff',
                      border: 'none',
                      borderRadius: 4,
                      cursor: 'pointer',
                      fontWeight: 600,
                    }}
                  >
                    {t('Use This Product')}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Free-text canonical product search — hidden in edit mode */}
      {!editMode && !usingExistingProduct && (
        <div
          style={{
            padding: 12,
            background: '#f0f4ff',
            borderRadius: 8,
            border: '1px solid #c7d2fe',
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, color: '#1e1b4b', marginBottom: 8 }}>
            {t('Search Existing Canonical Products')}
          </div>
          <div
            style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'end' }}
          >
            <Field label={t('Search by title, brand, or category')}>
              <input
                value={freeTextQuery}
                onChange={(e) => setFreeTextQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleFreeTextSearch();
                  }
                }}
                placeholder={t('Type to search the canonical catalog…')}
              />
            </Field>
            <button
              type="button"
              onClick={handleFreeTextSearch}
              disabled={freeTextSearching}
              style={{
                padding: '9px 16px',
                fontSize: 13,
                border: '1px solid #c7d2fe',
                borderRadius: 6,
                cursor: freeTextSearching ? 'wait' : 'pointer',
                background: '#fff',
                fontWeight: 500,
              }}
            >
              {freeTextSearching ? t('Searching…') : t('Search')}
            </button>
          </div>
          {canonicalSearchResults.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#1e1b4b', marginBottom: 6 }}>
                Found {canonicalSearchResults.length} canonical product(s):
              </div>
              <div style={{ display: 'grid', gap: 4, maxHeight: 240, overflowY: 'auto' }}>
                {canonicalSearchResults.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px 12px',
                      background: '#fff',
                      borderRadius: 6,
                      border: '1px solid #e5ecf0',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#16232b' }}>
                        {p.title}
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: '#5b6b74',
                          display: 'flex',
                          gap: 8,
                          flexWrap: 'wrap',
                        }}
                      >
                        {p.brandName && <span>Brand: {p.brandName}</span>}
                        {p.categoryName && <span>Cat: {p.categoryName}</span>}
                        <span>{p.variantCount} variant(s)</span>
                        <span>{p.activeOfferCount} offer(s)</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUseExisting(p)}
                      style={{
                        padding: '5px 12px',
                        fontSize: 12,
                        background: '#0f3340',
                        color: '#fff',
                        border: 'none',
                        borderRadius: 4,
                        cursor: 'pointer',
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {t('Use This Product')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {state.useExistingProductId && !editMode && (
        <div
          style={{
            padding: 10,
            background: '#eaf5ef',
            color: '#1b7a4b',
            borderRadius: 6,
            fontSize: 12,
          }}
        >
          ✓ Using existing canonical product. Its shared identity, specifications and media are
          read-only here; you will create a store-specific offer for it.
        </div>
      )}

      <Field label={t('Product Title *')}>
        <input
          value={state.title}
          onChange={(e) => setState((prev) => ({ ...prev, title: e.target.value }))}
          placeholder={t('e.g. Dell Latitude 5540 Laptop')}
          disabled={usingExistingProduct}
        />
      </Field>
      <Field label={t('Title (Arabic)')}>
        <input
          value={state.titleAr}
          onChange={(e) => setState((prev) => ({ ...prev, titleAr: e.target.value }))}
          dir="rtl"
          disabled={usingExistingProduct}
        />
      </Field>
      <Field label={t('Slug')}>
        <input
          value={state.slug}
          onChange={(e) => setState((prev) => ({ ...prev, slug: e.target.value }))}
          placeholder={t('auto-generated from title')}
          disabled={usingExistingProduct}
        />
      </Field>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <Field label={t('Description')}>
          <textarea
            value={state.description}
            onChange={(e) => setState((prev) => ({ ...prev, description: e.target.value }))}
            rows={3}
            disabled={usingExistingProduct}
          />
        </Field>
        <Field label={t('Description (Arabic)')}>
          <textarea
            value={state.descriptionAr}
            onChange={(e) => setState((prev) => ({ ...prev, descriptionAr: e.target.value }))}
            rows={3}
            dir="rtl"
            disabled={usingExistingProduct}
          />
        </Field>
      </div>
      <Field label={t('Condition')}>
        <select
          value={state.condition}
          onChange={(e) => setState((prev) => ({ ...prev, condition: e.target.value }))}
          disabled={usingExistingProduct}
        >
          <option value="NEW">{t('New')}</option>
          <option value="REFURBISHED">{t('Refurbished')}</option>
          <option value="USED">{t('Used')}</option>
        </select>
      </Field>
    </StepCard>
  );
}

/* ── Shared card/field helpers (used by all steps) ──────────── */

export function StepCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 12,
        border: '1px solid #d9e2e6',
        padding: 24,
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
      }}
    >
      <h2 style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 700, color: '#16232b' }}>
        {title}
      </h2>
      <p style={{ margin: '0 0 20px', fontSize: 13, color: '#5b6b74' }}>{subtitle}</p>
      <div style={{ display: 'grid', gap: 16 }}>{children}</div>
    </div>
  );
}

export function Field({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <label
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        fontSize: 12,
        fontWeight: 600,
        color: '#16232b',
      }}
    >
      {label}
      <div style={{ fontWeight: 400 }}>
        {React.Children.map(children, (child) => {
          if (typeof child === 'object' && child !== null && 'props' in child) {
            return React.cloneElement(child as React.ReactElement<any>, {
              style: {
                width: '100%',
                padding: '9px 11px',
                fontSize: 13,
                border: '1px solid #d9e2e6',
                borderRadius: 6,
                ...(child as any).props?.style,
              },
            });
          }
          return child;
        })}
      </div>
    </label>
  );
}
