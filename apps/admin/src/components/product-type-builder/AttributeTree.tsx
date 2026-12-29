'use client';

import { useMemo, useState } from 'react';
import { AttributeDefinition, AttributeGroup } from '../../lib/api';
import { getAdminProductTypeBuilderMessage as message, type AdminProductTypeBuilderMessageKey, type Locale } from '@scs/i18n';

export default function AttributeTree({
  allAttributes, groups, assignedIds, selectedId, locale, onSelect, onAdd, onRemove,
}: {
  allAttributes: AttributeDefinition[];
  groups: AttributeGroup[];
  assignedIds: Set<string>;
  selectedId: string | null;
  locale: Locale;
  onSelect: (id: string) => void;
  onAdd: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [scopeFilter, setScopeFilter] = useState('');
  const t = (key: AdminProductTypeBuilderMessageKey, values?: Record<string, string | number>) => message(locale, key, values);
  const filtered = useMemo(() => {
    let attrs = allAttributes;
    if (search.trim()) {
      const q = search.toLowerCase();
      attrs = attrs.filter(a => a.code.toLowerCase().includes(q) || a.name.toLowerCase().includes(q));
    }
    if (scopeFilter) attrs = attrs.filter(a => a.scope === scopeFilter);
    return attrs;
  }, [allAttributes, search, scopeFilter]);
  const assigned = useMemo(() => filtered.filter(a => assignedIds.has(a.id)), [filtered, assignedIds]);
  const unassigned = useMemo(() => filtered.filter(a => !assignedIds.has(a.id)), [filtered, assignedIds]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }} lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <div style={{ padding: '12px 16px', borderBottom: '1px solid #d9e2e6', background: '#f7f9fa' }}>
        <input aria-label={t('searchAttributes')} value={search} onChange={e => setSearch(e.target.value)}
          placeholder={t('searchAttributes')} style={{ width: '100%', padding: '8px 10px', fontSize: 13, border: '1px solid #d9e2e6', borderRadius: 6 }} />
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <select aria-label={t('allScopes')} value={scopeFilter} onChange={e => setScopeFilter(e.target.value)}
            style={{ flex: 1, padding: '6px 8px', fontSize: 12, border: '1px solid #d9e2e6', borderRadius: 6 }}>
            <option value="">{t('allScopes')}</option>
            <option value="PRODUCT">PRODUCT</option><option value="VARIANT">VARIANT</option><option value="OFFER">OFFER</option>
          </select>
        </div>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
        <div style={{ padding: '4px 16px' }}>
          <h4 style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: '#5b6b74', letterSpacing: '0.5px', margin: '8px 0 4px' }}>{t('assigned', { count: assignedIds.size })}</h4>
        </div>
        {assigned.map(attr => <AttributeRow key={attr.id} attr={attr} isAssigned isSelected={selectedId === attr.id} locale={locale} onSelect={() => onSelect(attr.id)} onToggle={() => onRemove(attr.id)} />)}
        {assignedIds.size === 0 && <p style={{ padding: '8px 16px', fontSize: 12, color: '#5b6b74' }}>{t('noAssigned')}</p>}
        <div style={{ padding: '4px 16px', borderTop: '1px solid #e5ecf0', marginTop: 8 }}>
          <h4 style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: '#5b6b74', letterSpacing: '0.5px', margin: '8px 0 4px' }}>{t('availableToAdd', { count: unassigned.length })}</h4>
        </div>
        {unassigned.map(attr => <AttributeRow key={attr.id} attr={attr} isAssigned={false} isSelected={selectedId === attr.id} locale={locale} onSelect={() => onSelect(attr.id)} onToggle={() => onAdd(attr.id)} />)}
        {unassigned.length === 0 && <p style={{ padding: '8px 16px', fontSize: 12, color: '#5b6b74' }}>{t('allAssigned')}</p>}
      </div>
    </div>
  );
}

function AttributeRow({ attr, isAssigned, isSelected, locale, onSelect, onToggle }: {
  attr: AttributeDefinition; isAssigned: boolean; isSelected: boolean; locale: Locale; onSelect: () => void; onToggle: () => void;
}) {
  const t = (key: AdminProductTypeBuilderMessageKey) => message(locale, key);
  const scopeColors: Record<string, { bg: string; fg: string }> = {
    PRODUCT: { bg: '#e0f2fe', fg: '#0369a1' }, VARIANT: { bg: '#fef3c7', fg: '#92400e' }, OFFER: { bg: '#ede9fe', fg: '#5b21b6' },
  };
  const sc = scopeColors[attr.scope] ?? { bg: '#f0f4f6', fg: '#16232b' };
  return (
    <div onClick={onSelect} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 16px', cursor: 'pointer', background: isSelected ? '#e5f2f8' : 'transparent', borderInlineStart: isSelected ? '3px solid #1e6178' : '3px solid transparent', transition: 'background 0.1s ease' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{attr.name}</div>
        <div style={{ display: 'flex', gap: 6, marginTop: 2, alignItems: 'center' }}>
          <code style={{ fontSize: 10, color: '#5b6b74' }}>{attr.code}</code>
          <span style={{ fontSize: 10, fontWeight: 600, padding: '1px 5px', borderRadius: 6, background: sc.bg, color: sc.fg }}>{attr.scope}</span>
          <span style={{ fontSize: 10, color: '#5b6b74' }}>{attr.type}</span>
        </div>
      </div>
      <button type="button" onClick={e => { e.stopPropagation(); onToggle(); }}
        style={{ padding: '3px 8px', fontSize: 11, borderRadius: 4, cursor: 'pointer', border: '1px solid', borderColor: isAssigned ? '#fca5a5' : '#86efac', color: isAssigned ? '#991b1b' : '#166534', background: isAssigned ? '#fee2e2' : '#dcfce7' }}
        title={isAssigned ? t('removeFromType') : t('addToType')}>
        {isAssigned ? t('remove') : t('add')}
      </button>
    </div>
  );
}
