'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  DEFAULT_LOCALE,
  getAdminFinancialMessage,
  normalizeLocale,
  type AdminFinancialMessageKey,
} from '@scs/i18n';
import { fetchAdminSettlements, markSettlementPaid, type AdminSettlement } from '../../lib/api';
import { AccessDenied, useRequirePerms } from '../../hooks/useRequirePerms';
import { PageHeader, Card, Button, colors, typeScale, radii } from '@scs/ui-kit';

const SETTLEMENT_COLORS: Record<string, string> = {
  PENDING: '#6b7280',
  CALCULATED: '#6366f1',
  DUE: '#f59e0b',
  ADJUSTMENT: '#8b5cf6',
  'ADJUSTMENT · PAID': '#8b5cf6',
  PAID: '#10b981',
};

function SettlementBadge({ status, locale }: { status: string; locale: 'ar' | 'en' }) {
  const bg = SETTLEMENT_COLORS[status] || '#6b7280';
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 8px',
        borderRadius: 12,
        fontSize: 11,
        fontWeight: 600,
        color: '#fff',
        background: bg,
      }}
    >
      {getAdminFinancialMessage(locale, status === 'PENDING' ? 'pending' : status === 'CALCULATED' ? 'calculated' : status === 'DUE' ? 'due' : status === 'ADJUSTMENT' ? 'adjustment' : status === 'ADJUSTMENT · PAID' ? 'adjustmentPaid' : status === 'PAID' ? 'paid' : 'pending')}
    </span>
  );
}

function fmt(minor: number, currency: string, locale: string) {
  return `${(minor / 100).toLocaleString(locale)} ${currency}`;
}

const SETTLEMENT_PAGE_SIZE = 25;

export default function AdminSettlementsPage() {
  const pathname = usePathname() || '';
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  const direction = locale === 'ar' ? 'rtl' : 'ltr';
  const t = useCallback(
    (key: AdminFinancialMessageKey) => getAdminFinancialMessage(locale, key),
    [locale],
  );
  const { hasAccess, missingPerms } = useRequirePerms(['admin:settlements:read']);
  const { hasAccess: canWrite } = useRequirePerms(['admin:settlements:write']);
  const [settlements, setSettlements] = useState<AdminSettlement[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const requestVersion = useRef(0);
  const [acting, setActing] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>('');
  const queryKey = filter + ':' + page;
  const [loadedQueryKey, setLoadedQueryKey] = useState<string | null>(null);
  const hasCurrentResults = loadedQueryKey === queryKey;

  const load = useCallback(async () => {
    if (!hasAccess) return;
    const requestId = ++requestVersion.current;
    setLoading(true);
    setLoadError('');
    setActionError('');
    try {
      const data = await fetchAdminSettlements({
        ...(filter ? { status: filter } : {}),
        limit: SETTLEMENT_PAGE_SIZE,
        offset: page * SETTLEMENT_PAGE_SIZE,
      });
      if (requestId === requestVersion.current) {
        setSettlements(data.data);
        setTotal(data.total);
        setLoadedQueryKey(queryKey);
      }
    } catch (err: any) {
      if (requestId === requestVersion.current) {
        setLoadError(err.message || t('settlementsLoadFailed'));
      }
    } finally {
      if (requestId === requestVersion.current) setLoading(false);
    }
  }, [filter, hasAccess, page, queryKey, t]);

  useEffect(() => {
    if (hasAccess) void load();
    return () => {
      requestVersion.current += 1;
    };
  }, [load, hasAccess]);

  const handleMarkPaid = async (id: string) => {
    if (!canWrite) return;
    setActing(id);
    setActionError('');
    try {
      await markSettlementPaid(id);
      if (settlements.length === 1 && page > 0) {
        setPage((current) => Math.max(0, current - 1));
      } else {
        await load();
      }
    } catch (err: any) {
      setActionError(err.message || t('markSettlementPaidFailed'));
    } finally {
      setActing(null);
    }
  };

  if (!hasAccess)
    return (
      <main lang={locale} dir={direction}>
        <AccessDenied requiredPerms={['admin:settlements:read']} missingPerms={missingPerms} />
      </main>
    );

  return (
    <div style={{ padding: '24px 28px' }}>
      <main lang={locale} dir={direction}>
      <PageHeader title={t('settlementsTitle')} subtitle={t('settlementsSubtitle')} />

      {/* Filter */}
      <div style={{ marginBottom: 16, display: 'flex', gap: 8, alignItems: 'center' }}>
        <label style={{ ...typeScale.label, fontSize: 12 }}>{t('status')}:</label>
        <select
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setPage(0);
          }}
          style={{
            padding: '6px 10px',
            borderRadius: radii.sm,
            border: `1px solid ${colors.border}`,
            fontSize: 13,
          }}
        >
          <option value="">{t('allStatuses')}</option>
          <option value="PENDING">{t('pending')}</option>
          <option value="CALCULATED">{t('calculated')}</option>
          <option value="DUE">{t('due')}</option>
          <option value="ADJUSTMENT">{t('adjustment')}</option>
          <option value="PAID">{t('paid')}</option>
        </select>
        <Button size="sm" variant="secondary" onClick={() => void load()}>
          {t('refresh')}
        </Button>
      </div>

      {loadError && (
        <div
          role="alert"
          style={{
            padding: '10px 14px',
            background: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: radii.sm,
            color: '#dc2626',
            marginBottom: 12,
            fontSize: 13,
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <span>
            {loadError}
            {hasCurrentResults ? t('lastSuccessfulResults') : ''}
          </span>
          <Button size="sm" variant="secondary" onClick={() => void load()}>
            {t('retrySettlements')}
          </Button>
        </div>
      )}
      {actionError && (
        <div
          role="alert"
          style={{
            padding: '10px 14px',
            background: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: radii.sm,
            color: '#dc2626',
            marginBottom: 12,
            fontSize: 13,
          }}
        >
          {actionError}
        </div>
      )}

      {loading && hasCurrentResults && (
        <div role="status" style={{ padding: '6px 0', color: colors.muted, fontSize: 12 }}>
          {t('refreshingSettlements')}
        </div>
      )}
      {loading && !hasCurrentResults ? (
        <div style={{ padding: 40, textAlign: 'center', color: colors.muted }}>{t('loading')}</div>
      ) : !hasCurrentResults ? null : settlements.length === 0 ? (
        <Card style={{ padding: 32, textAlign: 'center', color: colors.muted }}>
          {t('noSettlements')}
        </Card>
      ) : (
        <Card style={{ overflow: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: `2px solid ${colors.border}` }}>
                <th style={{ textAlign: 'left', padding: '10px 8px' }}>{t('subOrder')}</th>
                <th style={{ textAlign: 'left', padding: '10px 8px' }}>{t('store')}</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>{t('gross')}</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>{t('refunds')}</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>{t('commission')}</th>
                <th style={{ textAlign: 'right', padding: '10px 8px' }}>{t('net')}</th>
                <th style={{ textAlign: 'left', padding: '10px 8px' }}>{t('status')}</th>
                {canWrite && <th style={{ textAlign: 'center', padding: '10px 8px' }}>{t('actions')}</th>}
              </tr>
            </thead>
            <tbody>
              {settlements.map((s) => (
                <tr key={s.id} style={{ borderBottom: `1px solid ${colors.borderLight}` }}>
                  <td style={{ padding: '10px 8px', fontFamily: 'monospace', fontSize: 11 }}>
                    {(s.subOrderId || '').slice(0, 8)}
                  </td>
                  <td style={{ padding: '10px 8px', fontFamily: 'monospace', fontSize: 11 }}>
                    {(s.merchantStoreId || '').slice(0, 8)}
                  </td>
                  <td style={{ padding: '10px 8px', textAlign: 'right' }}>
                    {fmt(s.grossMinor, s.currency, locale)}
                  </td>
                  <td style={{ padding: '10px 8px', textAlign: 'right', color: '#dc2626' }}>
                    {s.refundMinor > 0 ? `−${fmt(s.refundMinor, s.currency, locale)}` : '—'}
                  </td>
                  <td style={{ padding: '10px 8px', textAlign: 'right', color: colors.muted }}>
                    {fmt(s.commissionMinor, s.currency, locale)}
                  </td>
                  <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 600 }}>
                    {fmt(s.netMinor, s.currency, locale)}
                  </td>
                  <td style={{ padding: '10px 8px' }}>
                    <SettlementBadge
                      status={
                        s.status === 'PAID' &&
                        (s.metadata?.['adjustmentId'] || s.notes?.startsWith('Posted adjustment '))
                          ? 'ADJUSTMENT · PAID'
                          : s.status
                      }
                      locale={locale}
                    />
                  </td>
                  {canWrite && (
                    <td style={{ padding: '10px 8px', textAlign: 'center' }}>
                      {['CALCULATED', 'DUE', 'ADJUSTMENT'].includes(s.status) && (
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={acting === s.id}
                          onClick={() => handleMarkPaid(s.id)}
                        >
                          {t('markPaid')}
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {hasCurrentResults && total > 0 && (total > SETTLEMENT_PAGE_SIZE || page > 0) && (
        <nav
          aria-label={t('settlementPages')}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginTop: 12,
            fontSize: 12,
            color: colors.muted,
          }}
        >
          <span>
            {t('showing')} {new Intl.NumberFormat(locale).format(page * SETTLEMENT_PAGE_SIZE + 1)}–
            {new Intl.NumberFormat(locale).format(Math.min((page + 1) * SETTLEMENT_PAGE_SIZE, total))} {t('of')} {new Intl.NumberFormat(locale).format(total)} {t('settlementsNoun')}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Button
              size="sm"
              variant="secondary"
              disabled={loading || page === 0}
              onClick={() => setPage((current) => Math.max(0, current - 1))}
            >
              {t('previous')}
            </Button>
            <span>
              {t('page')} {new Intl.NumberFormat(locale).format(page + 1)} {t('of')} {new Intl.NumberFormat(locale).format(Math.max(1, Math.ceil(total / SETTLEMENT_PAGE_SIZE)))}
            </span>
            <Button
              size="sm"
              variant="secondary"
              disabled={loading || (page + 1) * SETTLEMENT_PAGE_SIZE >= total}
              onClick={() => setPage((current) => current + 1)}
            >
              {t('next')}
            </Button>
          </div>
        </nav>
      )}
      </main>
    </div>
  );
}
