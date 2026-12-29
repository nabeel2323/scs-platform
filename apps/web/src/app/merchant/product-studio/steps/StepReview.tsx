'use client';

import { useProductStudioMessages } from '../../../../hooks/useProductStudioMessages';

import { Category, Brand, ProductTypeSchemaAttribute } from '../../../../lib/buyer-api';
import { type StudioState } from '../../../../hooks/useProductStudio';
import { StepCard } from './StepIdentity';
import CompletenessScore from '../components/CompletenessScore';

interface StepReviewProps {
  state: StudioState;
  stores: Array<{ id: string; displayName: string }>;
  categories: Category[];
  brands: Brand[];
  completenessScore: number;
  /** PHASE 4 P6 — Edit mode review. */
  editMode?: boolean;
}

export default function StepReview({ state, stores, categories, brands, completenessScore, editMode }: StepReviewProps) {
  const t = useProductStudioMessages();
  const storeName = stores.find(s => s.id === state.storeId)?.displayName ?? '—';
  const categoryName = categories.find(c => c.id === state.categoryId)?.name ?? '—';
  const brandName = brands.find(b => b.id === state.brandId)?.name ?? '—';
  const productTypeName = state.productTypeSchema?.name ?? '—';
  const filledAttrs = Object.keys(state.attributeValues).filter(k => state.attributeValues[k]).length;
  const totalAttrs = state.productTypeSchema?.attributes.filter((a: ProductTypeSchemaAttribute) => a.definition?.scope === 'PRODUCT').length ?? 0;

  return (
    <StepCard title={editMode ? t('Review & Update') : t('Review & Publish')} subtitle={editMode ? t('Verify all information before updating.') : t('Verify all information before saving.')}>
      {/* Completeness score */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 16, background: '#f7f9fa', borderRadius: 8 }}>
        <CompletenessScore score={completenessScore} />
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#16232b' }}>
            {editMode ? t('Updating existing product') : (state.productId ? t('Updating existing product') : t('Creating new product'))}
          </div>
          <div style={{ fontSize: 11, color: '#5b6b74' }}>
            {state.useExistingProductId ? t('Based on existing canonical product') : t('New canonical product')}
          </div>
        </div>
      </div>

      {/* Section: Identity */}
      <ReviewSection title={t('Identity')} status={state.title ? 'complete' : 'incomplete'}>
        <ReviewRow label={t('Store')} value={storeName} />
        <ReviewRow label={t('Title')} value={state.title || '—'} />
        {state.titleAr && <ReviewRow label={t('Title (Arabic)')} value={state.titleAr} />}
        <ReviewRow label={t('Category')} value={categoryName} />
        <ReviewRow label={t('Brand')} value={brandName} />
        <ReviewRow label={t('Product Type')} value={productTypeName} />
        <ReviewRow label={t('Condition')} value={state.condition} />
        {(state.gtin || state.ean || state.mpn) && (
          <>
            {state.gtin && <ReviewRow label={t('GTIN')} value={state.gtin} />}
            {state.ean && <ReviewRow label={t('EAN')} value={state.ean} />}
            {state.mpn && <ReviewRow label={t('MPN')} value={state.mpn} />}
          </>
        )}
      </ReviewSection>

      {/* Section: Specifications */}
      <ReviewSection title={t('Specifications')} status={filledAttrs > 0 ? 'complete' : 'skipped'}>
        <ReviewRow label={t('Attributes Filled')} value={`${filledAttrs} / ${totalAttrs}`} />
        {state.productTypeSchema && filledAttrs > 0 && (
          <div style={{ display: 'grid', gap: 4, marginTop: 8 }}>
            {state.productTypeSchema.attributes
              .filter((a: ProductTypeSchemaAttribute) => a.definition?.scope === 'PRODUCT' && state.attributeValues[a.attributeDefinitionId])
              .slice(0, 10)
              .map((a: ProductTypeSchemaAttribute) => (
                <ReviewRow key={a.attributeDefinitionId}
                  label={a.definition?.name ?? a.attributeDefinitionId}
                  value={state.attributeValues[a.attributeDefinitionId] ?? ''}
                />
              ))}
            {filledAttrs > 10 && <div style={{ fontSize: 11, color: '#5b6b74' }}>…and {filledAttrs - 10} more</div>}
          </div>
        )}
      </ReviewSection>

      {/* Section: Variants */}
      <ReviewSection title={t('Variants')} status={state.enabledCombinations.size > 0 ? 'complete' : 'skipped'}>
        <ReviewRow label={t('Active Combinations')} value={String(state.enabledCombinations.size)} />
      </ReviewSection>

      {/* Section: Offer */}
      <ReviewSection title={t('Offer')} status={state.basePriceMinor > 0 ? 'complete' : 'incomplete'}>
        <ReviewRow label={t('Price')} value={state.basePriceMinor > 0 ? `${(state.basePriceMinor / 100).toFixed(2)} ${state.currency}` : '—'} />
        <ReviewRow label={t('MOQ')} value={String(state.moq)} />
        <ReviewRow label={t('Lead Time')} value={`${state.leadTimeDays} day(s)`} />
      </ReviewSection>

      {/* Section: Media */}
      <ReviewSection title={t('Media')} status={state.mediaItems.length > 0 ? 'complete' : 'incomplete'}>
        <ReviewRow label={t('Images')} value={`${state.mediaItems.length} image(s)`} />
        {state.mediaItems.some(m => m.isPrimary) && <ReviewRow label={t('Primary Image')} value={t('Set')} />}
      </ReviewSection>
    </StepCard>
  );
}

/* ── Review helpers ─────────────────────────────────────────── */

function ReviewSection({ title, status, children }: { title: string; status: 'complete' | 'incomplete' | 'skipped'; children: React.ReactNode }) {
  const icon = status === 'complete' ? '✓' : status === 'skipped' ? '–' : '!';
  const color = status === 'complete' ? '#22c55e' : status === 'skipped' ? '#5b6b74' : '#f59e0b';
  return (
    <div style={{ border: '1px solid #e5ecf0', borderRadius: 8, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: '#f7f9fa', borderBottom: '1px solid #e5ecf0' }}>
        <span style={{ width: 20, height: 20, borderRadius: '50%', background: color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700 }}>{icon}</span>
        <span style={{ fontSize: 13, fontWeight: 700, color: '#16232b' }}>{title}</span>
      </div>
      <div style={{ padding: '8px 14px' }}>{children}</div>
    </div>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #f3f6f9' }}>
      <span style={{ fontSize: 12, color: '#5b6b74' }}>{label}</span>
      <span style={{ fontSize: 12, fontWeight: 500, color: '#16232b', textAlign: 'right', maxWidth: '60%' }}>{value}</span>
    </div>
  );
}
