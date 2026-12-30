'use client';

import { useMemo } from 'react';
import { AttributeDefinition } from '../../lib/api';
import { getAdminProductTypeBuilderMessage as message, type AdminProductTypeBuilderMessageKey, type Locale } from '@scs/i18n';

export default function VariantDimensionSelector({
  allAttributes, assignedIds, variantDimensionIds, locale, onToggle,
}: {
  allAttributes: AttributeDefinition[];
  assignedIds: Set<string>;
  variantDimensionIds: Set<string>;
  locale: Locale;
  onToggle: (attributeId: string) => void;
}) {
  const t = (key: AdminProductTypeBuilderMessageKey, values?: Record<string, string | number>) => message(locale, key, values);
  const variantCandidates = useMemo(() => allAttributes.filter(a => a.scope === 'VARIANT' && assignedIds.has(a.id)), [allAttributes, assignedIds]);
  const nonVariantAssigned = useMemo(() => allAttributes.filter(a => a.scope !== 'VARIANT' && assignedIds.has(a.id)), [allAttributes, assignedIds]);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }} lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <div style={{ padding: '12px 16px', borderBottom: '1px solid #d9e2e6', background: '#f7f9fa' }}>
        <h4 style={{ margin: 0, fontSize: 13, fontWeight: 700, color: '#16232b' }}>{t('variantPanelTitle')}</h4>
        <p style={{ margin: '4px 0 0', fontSize: 11, color: '#5b6b74' }}>{t('variantPanelHelp')}</p>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
        {variantCandidates.length > 0 ? variantCandidates.map(attr => {
          const selected = variantDimensionIds.has(attr.id);
          return (
            <label key={attr.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 16px', cursor: 'pointer', background: selected ? '#fef3c7' : 'transparent', borderInlineStart: selected ? '3px solid #f59e0b' : '3px solid transparent', transition: 'all 0.1s ease' }}>
              <input type="checkbox" checked={selected} onChange={() => onToggle(attr.id)} style={{ marginTop: 2, width: 'auto' }} />
              <div>
                <div style={{ fontSize: 13, fontWeight: selected ? 600 : 400, color: '#16232b' }}>
                  {attr.name}{attr.unit && <small style={{ color: '#5b6b74', marginInlineStart: 4 }}>({attr.unit})</small>}
                </div>
                <div style={{ fontSize: 11, color: '#5b6b74', marginTop: 2 }}><code>{attr.code}</code> · {attr.type}</div>
              </div>
            </label>
          );
        }) : <div style={{ padding: 16 }}><p style={{ fontSize: 12, color: '#5b6b74', margin: 0 }}>{t('noVariantAttributes')}</p></div>}
        {nonVariantAssigned.length > 0 && (
          <div style={{ padding: '12px 16px', borderTop: '1px solid #e5ecf0', marginTop: 8 }}>
            <h5 style={{ fontSize: 11, fontWeight: 600, color: '#5b6b74', textTransform: 'uppercase', letterSpacing: '0.5px', margin: '0 0 8px' }}>{t('cannotVariant')}</h5>
            {nonVariantAssigned.map(attr => <div key={attr.id} style={{ fontSize: 11, color: '#5b6b74', padding: '2px 0' }}>{attr.name} <small>({attr.scope} {t('scopeSuffix')})</small></div>)}
          </div>
        )}
      </div>
      <div style={{ padding: '12px 16px', borderTop: '1px solid #d9e2e6', background: '#f7f9fa' }}>
        <div style={{ fontSize: 12, color: '#16232b' }}><strong>{variantDimensionIds.size}</strong> {variantDimensionIds.size === 1 ? t('dimensionSelected') : t('dimensionsSelected', { count: variantDimensionIds.size })}</div>
        {variantDimensionIds.size > 0 && <div style={{ fontSize: 11, color: '#5b6b74', marginTop: 4 }}>{t('variantsUnique')}</div>}
      </div>
    </div>
  );
}
