'use client';

import { useProductStudioMessages } from '../../../../hooks/useProductStudioMessages';

import { useEffect, useState } from 'react';
import { ProductVariant } from '../../../../lib/buyer-api';
import { type StudioState } from '../../../../hooks/useProductStudio';
import { StepCard } from './StepIdentity';
import { resolveProductStudioAttributeLabel } from '../../../../lib/product-studio-flow';
import VariantMatrix from '../components/VariantMatrix';

interface StepVariantsProps {
  state: StudioState;
  setState: React.Dispatch<React.SetStateAction<StudioState>>;
  existingVariants?: ProductVariant[];
  onLoadExistingVariants?: (productId: string) => Promise<ProductVariant[]>;
  /** PHASE 4 P6 — Edit mode shows existing variants with edit capability. */
  editMode?: boolean;
  productId?: string;
  variantAttributeValues?: Record<string, Record<string, string>>;
  onSaveVariant?: (variantId: string, updates: Partial<{ sku: string; title: string; titleAr: string; barcode: string; unit: string; weightGrams: number; isActive: boolean }>, updatedAt: string, attrs: Record<string, string>) => Promise<boolean>;
  onSaveVariantAttributes?: (variantId: string, attrs: Record<string, string>) => Promise<boolean>;
  onCreateVariant?: (input: { sku: string; title?: string; titleAr?: string; barcode?: string; unit?: string; weightGrams?: number; isActive?: boolean }) => Promise<ProductVariant | null>;
}

export default function StepVariants({ state, setState, existingVariants = [], onLoadExistingVariants, editMode, variantAttributeValues = {}, onSaveVariant, onSaveVariantAttributes, onCreateVariant }: StepVariantsProps) {
  const t = useProductStudioMessages();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<{ sku: string; title: string; titleAr: string; barcode: string; unit: string; weightGrams: string; isActive: boolean } | null>(null);
  const [attributeDraft, setAttributeDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState('');

  const beginEdit = (variant: ProductVariant) => {
    setEditingId(variant.id);
    setDraft({
      sku: variant.sku,
      title: variant.title || '',
      titleAr: variant.titleAr || '',
      barcode: variant.barcode || '',
      unit: variant.unit || 'PCS',
      weightGrams: variant.weightGrams == null ? '' : String(variant.weightGrams),
      isActive: variant.isActive,
    });
    const currentValues = variantAttributeValues[variant.id] || {};
    const schemaAttrs = state.productTypeSchema?.attributes || [];
    setAttributeDraft(Object.fromEntries(
      schemaAttrs
        .filter((attr) => attr.definition?.scope === 'VARIANT')
        .map((attr) => [attr.attributeDefinitionId, currentValues[attr.attributeDefinitionId] || '']),
    ));
    setEditError('');
  };

  const beginCreate = () => {
    setCreating(true);
    setEditingId(null);
    setDraft({ sku: '', title: '', titleAr: '', barcode: '', unit: 'PCS', weightGrams: '', isActive: true });
    const schemaAttrs = state.productTypeSchema?.attributes || [];
    setAttributeDraft(Object.fromEntries(
      schemaAttrs
        .filter((attr) => attr.definition?.scope === 'VARIANT')
        .map((attr) => [attr.attributeDefinitionId, '']),
    ));
    setEditError('');
  };

  const saveCreate = async () => {
    if (!draft || !onCreateVariant || !onSaveVariantAttributes) return;
    if (!draft.sku.trim()) {
      setEditError(t('SKU is required.'));
      return;
    }
    const weight = draft.weightGrams.trim() === '' ? undefined : Number(draft.weightGrams);
    if (weight !== undefined && (!Number.isFinite(weight) || weight <= 0)) {
      setEditError(t('Weight must be a positive number.'));
      return;
    }
    setSaving(true);
    setEditError('');
    try {
      const created = await onCreateVariant({
        sku: draft.sku.trim(),
        title: draft.title.trim() || undefined,
        titleAr: draft.titleAr.trim() || undefined,
        barcode: draft.barcode.trim() || undefined,
        unit: draft.unit.trim() || 'PCS',
        ...(weight !== undefined ? { weightGrams: weight } : {}),
        isActive: draft.isActive,
      });
      if (!created) return;
      const attrsSaved = await onSaveVariantAttributes(created.id, attributeDraft);
      if (!attrsSaved) {
        setEditError(t('Variant was created, but its typed attributes were not saved. Edit the new variant to retry.'));
        setCreating(false);
        setDraft(null);
        return;
      }
      setCreating(false);
      setDraft(null);
    } finally {
      setSaving(false);
    }
  };

  const saveEdit = async (variant: ProductVariant) => {
    if (!draft || !onSaveVariant) return;
    if (!variant.updatedAt) {
      setEditError(t('This variant is missing its version timestamp. Reload the product before editing.'));
      return;
    }
    const weight = draft.weightGrams.trim() === '' ? undefined : Number(draft.weightGrams);
    if (weight !== undefined && (!Number.isFinite(weight) || weight <= 0)) {
      setEditError(t('Weight must be a positive number.'));
      return;
    }
    setSaving(true);
    setEditError('');
    try {
      const updates: Partial<{ sku: string; title: string; titleAr: string; barcode: string; unit: string; weightGrams: number; isActive: boolean }> = {
        sku: draft.sku.trim(),
        title: draft.title.trim(),
        titleAr: draft.titleAr.trim(),
        barcode: draft.barcode.trim(),
        unit: draft.unit.trim(),
        isActive: draft.isActive,
      };
      if (weight !== undefined) updates.weightGrams = weight;
      const saved = await onSaveVariant(variant.id, updates, variant.updatedAt, attributeDraft);
      if (!saved) {
        setEditError(t('Variant details and typed attributes were not saved. Your changes remain here; retry after resolving the error.'));
        return;
      }
      setEditingId(null);
      setDraft(null);
    } finally {
      setSaving(false);
    }
  };
  // When an existing canonical product is selected, load its variants
  useEffect(() => {
    if (state.useExistingProductId && onLoadExistingVariants) {
      onLoadExistingVariants(state.useExistingProductId);
    }
  }, [state.useExistingProductId, onLoadExistingVariants]);

  // ── Edit mode: show existing variants with details ─────────────
  if (editMode) {
    return (
      <StepCard title={t('Product Variants')} subtitle={`This product has ${existingVariants.length} variant(s). Create, edit and deactivate variants here.`}>
        {onCreateVariant && <button type="button" onClick={beginCreate} disabled={creating || editingId !== null}>Add variant</button>}
        {editError && <div role="alert" style={{ padding: 10, background: '#fef2f2', color: '#991b1b', borderRadius: 6 }}>{editError}</div>}
        {creating && draft && (
          <div style={{ display: 'grid', gap: 8, padding: 12, border: '1px solid #e5ecf0', borderRadius: 8, background: '#fff' }}>
            <strong>New variant</strong>
            <label>SKU<input value={draft.sku} onChange={e => setDraft({ ...draft, sku: e.target.value })} /></label>
            <label>{t('Title')}<input value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} /></label>
            <label>Arabic title<input value={draft.titleAr} onChange={e => setDraft({ ...draft, titleAr: e.target.value })} /></label>
            <label>Barcode<input value={draft.barcode} onChange={e => setDraft({ ...draft, barcode: e.target.value })} /></label>
            <label>Unit<input value={draft.unit} onChange={e => setDraft({ ...draft, unit: e.target.value })} /></label>
            <label>Weight (grams)<input type="number" min="0.01" step="any" value={draft.weightGrams} onChange={e => setDraft({ ...draft, weightGrams: e.target.value })} /></label>
            {Object.entries(attributeDraft).map(([attributeId, value]) => {
              const definition = state.productTypeSchema?.attributes.find((attr) => attr.attributeDefinitionId === attributeId)?.definition;
              return (
                <label key={attributeId}>{resolveProductStudioAttributeLabel(definition, t('Unnamed attribute'))}
                  <input value={value} onChange={e => setAttributeDraft(prev => ({ ...prev, [attributeId]: e.target.value }))} />
                </label>
              );
            })}
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" disabled={saving} onClick={saveCreate}>{saving ? t('Saving…') : t('Create variant')}</button>
              <button type="button" disabled={saving} onClick={() => { setCreating(false); setDraft(null); setEditError(''); }}>Cancel</button>
            </div>
          </div>
        )}
        {existingVariants.length === 0 ? (
          <div style={{ padding: 16, background: '#f7f9fa', borderRadius: 6, textAlign: 'center', color: '#5b6b74' }}>
            This product has no variants yet.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {existingVariants.map(v => (
              <div key={v.id} style={{ padding: 12, borderRadius: 8, border: '1px solid #e5ecf0', background: '#fff' }}>
                {editingId === v.id && draft ? (
                  <div style={{ display: 'grid', gap: 8 }}>
                    <label>SKU<input value={draft.sku} onChange={e => setDraft({ ...draft, sku: e.target.value })} /></label>
                    <label>{t('Title')}<input value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} /></label>
                    <label>Arabic title<input value={draft.titleAr} onChange={e => setDraft({ ...draft, titleAr: e.target.value })} /></label>
                    <label>Barcode<input value={draft.barcode} onChange={e => setDraft({ ...draft, barcode: e.target.value })} /></label>
                    <label>Unit<input value={draft.unit} onChange={e => setDraft({ ...draft, unit: e.target.value })} /></label>
                    <label>Weight (grams)<input type="number" min="0.01" step="any" value={draft.weightGrams} onChange={e => setDraft({ ...draft, weightGrams: e.target.value })} /></label>
                    <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <input type="checkbox" checked={draft.isActive} onChange={e => setDraft({ ...draft, isActive: e.target.checked })} />
                      {t('Active')}
                    </label>
                    {Object.entries(attributeDraft).map(([attributeId, value]) => {
                      const definition = state.productTypeSchema?.attributes.find((attr) => attr.attributeDefinitionId === attributeId)?.definition;
                      return (
                        <label key={attributeId}>{resolveProductStudioAttributeLabel(definition, t('Unnamed attribute'))}
                          <input value={value} onChange={e => setAttributeDraft(prev => ({ ...prev, [attributeId]: e.target.value }))} />
                        </label>
                      );
                    })}
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="button" disabled={saving} onClick={() => saveEdit(v)}>{saving ? t('Saving…') : t('Save variant')}</button>
                      <button type="button" disabled={saving} onClick={() => { setEditingId(null); setDraft(null); setEditError(''); }}>Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#16232b', fontFamily: 'monospace' }}>{v.sku}</div>
                      <div style={{ fontSize: 12, color: '#5b6b74' }}>{v.title || t('Untitled variant')}</div>
                      {v.barcode && <div style={{ fontSize: 11, color: '#5b6b74' }}>Barcode: {v.barcode}</div>}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 4, background: v.isActive ? '#dcfce7' : '#fef2f2', color: v.isActive ? '#166534' : '#991b1b' }}>
                        {v.isActive ? t('Active') : t('Inactive')}
                      </span>
                      <button type="button" onClick={() => beginEdit(v)} disabled={!onSaveVariant || !onSaveVariantAttributes}>Edit</button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </StepCard>
    );
  }

  // ── Existing product: show variant selector ─────────────────────
  if (state.useExistingProductId) {
    const selectedVariant = existingVariants.find(v => v.id === state.selectedExistingVariantId);

    return (
      <StepCard title={t('Existing Variants')} subtitle={`This product has ${existingVariants.length} existing variant(s). Select one to attach your offer, or skip to create an offer at the product level.`}>
        {existingVariants.length === 0 ? (
          <div style={{ padding: 16, background: '#f7f9fa', borderRadius: 6, textAlign: 'center', color: '#5b6b74' }}>
            <p style={{ margin: '0 0 8px' }}>This product has no variants yet.</p>
            <p style={{ margin: 0, fontSize: 12 }}>You can create an offer at the product level, or go back and create variants first.</p>
          </div>
        ) : (
          <>
            <div style={{ display: 'grid', gap: 4, maxHeight: 320, overflowY: 'auto' }}>
              {existingVariants.map(v => (
                <div
                  key={v.id}
                  onClick={() => setState(prev => ({ ...prev, selectedExistingVariantId: v.id }))}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '10px 14px', borderRadius: 6, cursor: 'pointer',
                    border: state.selectedExistingVariantId === v.id ? '2px solid #0f3340' : '1px solid #e5ecf0',
                    background: state.selectedExistingVariantId === v.id ? '#f0fdf4' : '#fff',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#16232b', fontFamily: 'monospace' }}>{v.sku}</div>
                    <div style={{ fontSize: 12, color: '#5b6b74' }}>{v.title || 'Untitled variant'}</div>
                  </div>
                  <div style={{ fontSize: 11, color: v.isActive ? '#166534' : '#991b1b' }}>
                    {v.isActive ? t('Active') : t('Inactive')}
                  </div>
                </div>
              ))}
            </div>
            {selectedVariant && (
              <div style={{ padding: 10, background: '#eaf5ef', color: '#1b7a4b', borderRadius: 6, fontSize: 12 }}>
                ✓ Selected variant: <strong>{selectedVariant.sku}</strong> — {selectedVariant.title || t('Untitled')}
              </div>
            )}
            <button
              type="button"
              onClick={() => setState(prev => ({ ...prev, selectedExistingVariantId: null }))}
              style={{ padding: '8px 14px', fontSize: 12, border: '1px solid #d9e2e6', borderRadius: 6, cursor: 'pointer', background: '#fff', color: '#5b6b74' }}
            >
              Clear selection (create offer at product level)
            </button>
          </>
        )}
      </StepCard>
    );
  }

  // ── New product: show variant matrix builder ────────────────────
  const schema = state.productTypeSchema;

  if (!schema || schema.variantDimensions.length === 0) {
    return (
      <StepCard title={t('Variant Matrix')} subtitle={t('Select variant dimensions and combinations')}>
        <p style={{ color: '#5b6b74' }}>
          This product type has no variant dimensions. Skip to the next step.
        </p>
        {schema && (
          <div style={{ padding: 10, background: '#f7f9fa', borderRadius: 6, fontSize: 12, color: '#5b6b74' }}>
            Variant dimensions are configured by admins in the Product Type Builder.
            The current product type &quot;{schema.name}&quot; does not define any VARIANT-scope attributes.
          </div>
        )}
      </StepCard>
    );
  }

  const toggleCombination = (comboKey: string) => {
    setState(prev => {
      const next = new Set(prev.enabledCombinations);
      if (next.has(comboKey)) {
        next.delete(comboKey);
      } else {
        next.add(comboKey);
      }
      return { ...prev, enabledCombinations: next };
    });
  };

  const toggleAll = (enable: boolean) => {
    if (!schema) return;
    // Generate all combinations to enable/disable
    const variantAttrs = schema.attributes.filter((a: { definition?: { scope: string } | null; options: unknown[] }) => a.definition?.scope === 'VARIANT' && a.options.length > 0);
    if (variantAttrs.length === 0) return;

    let combos: Array<Array<{ attrId: string; value: string }>> = [[]];
    for (const attr of variantAttrs) {
      const next: typeof combos = [];
      for (const existing of combos) {
        for (const opt of attr.options) {
          next.push([...existing, { attrId: attr.attributeDefinitionId, value: (opt as { value: string }).value }]);
        }
      }
      combos = next;
    }

    if (enable) {
      setState(prev => ({
        ...prev,
        enabledCombinations: new Set(combos.map(c => JSON.stringify(c))),
      }));
    } else {
      setState(prev => ({ ...prev, enabledCombinations: new Set() }));
    }
  };

  return (
    <StepCard title={t('Variant Matrix')} subtitle={`Select variant combinations. ${state.enabledCombinations.size} active.`}>
      <p style={{ fontSize: 13, color: '#5b6b74', marginBottom: 8 }}>
        Variant dimensions: <strong>{schema.variantDimensions.join(', ')}</strong>
      </p>
      <VariantMatrix
        schema={schema}
        enabledCombinations={state.enabledCombinations}
        onToggleCombination={toggleCombination}
        onToggleAll={toggleAll}
      />
    </StepCard>
  );
}
