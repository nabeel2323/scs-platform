'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  DEFAULT_LOCALE,
  getAdminFinancialMessage,
  normalizeLocale,
  type AdminFinancialMessageKey,
} from '@scs/i18n';
import { adminRequest } from '../../lib/api';
import { AccessDenied, useRequirePerms } from '../../hooks/useRequirePerms';
import { PageHeader } from '@scs/ui-kit';

interface CommissionReversal {
  id: string;
  returnRequestId: string;
  refundId: string | null;
  settlementId: string | null;
  originalCommissionMinor: number;
  reversalMinor: number;
  responsibilityCategory: string;
  idempotencyKey: string;
  status: string;
  currency: string;
  notes: string | null;
  createdBy: string | null;
  createdAt: string;
}

const STATUS_COLORS: Record<string, string> = {
  POSTED: '#22c55e',
  REVERSED: '#f59e0b',
  FAILED: '#ef4444',
};

const CATEGORY_COLORS: Record<string, string> = {
  MERCHANT: '#ef4444',
  PLATFORM: '#f59e0b',
  CARRIER_DAMAGE: '#8b5cf6',
  BUYER_REMORSE: '#6b7280',
};

function fmtMinor(minor: number, currency: string, locale: string) {
  return `${(minor / 100).toLocaleString(locale, { minimumFractionDigits: 2 })} ${currency}`;
}

function fmtDate(s: string, locale: string) {
  try {
    return new Date(s).toLocaleDateString(locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return s;
  }
}

export default function CommissionOversightPage() {
  const pathname = usePathname() || '';
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  const direction = locale === 'ar' ? 'rtl' : 'ltr';
  const t = useCallback(
    (key: AdminFinancialMessageKey) => getAdminFinancialMessage(locale, key),
    [locale],
  );
  const { hasAccess, missingPerms } = useRequirePerms(['admin:commission:read']);
  const [reversals, setReversals] = useState<CommissionReversal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const requestVersion = useRef(0);

  const load = useCallback(async () => {
    if (!hasAccess) return;
    const requestId = ++requestVersion.current;
    setLoading(true);
    setError('');
    const sp = new URLSearchParams();
    if (statusFilter) sp.set('status', statusFilter);
    const qs = sp.toString();
    try {
      const data = await adminRequest<CommissionReversal[]>(
        `admin/commission-reversals${qs ? `?${qs}` : ''}`,
      );
      if (requestId === requestVersion.current) setReversals(data);
    } catch (err) {
      if (requestId === requestVersion.current) {
        setError(err instanceof Error ? err.message : t('commissionLoadFailed'));
      }
    } finally {
      if (requestId === requestVersion.current) setLoading(false);
    }
  }, [hasAccess, statusFilter, t]);

  useEffect(() => {
    if (hasAccess) void load();
    return () => {
      requestVersion.current += 1;
    };
  }, [hasAccess, load]);

  if (!hasAccess) {
    return (
      <main
        lang={locale}
        dir={direction}
        style={{
          padding: '24px 28px',
          minHeight: '100vh',
          background: '#0f1115',
          color: '#e5e7eb',
        }}
      >
        <PageHeader
          title={t('commissionTitle')}
          subtitle={t('commissionSubtitle')}
        />
        <AccessDenied requiredPerms={['admin:commission:read']} missingPerms={missingPerms} />
      </main>
    );
  }

  return (
    <main lang={locale} dir={direction} style={{ padding: '24px 28px', minHeight: '100vh', background: '#0f1115', color: '#e5e7eb' }}>
      <PageHeader
        title={t('commissionTitle')}
        subtitle={t('commissionSubtitle')}
      />

      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{
            background: '#1e2028',
            color: '#e5e7eb',
            border: '1px solid #333',
            borderRadius: 8,
            padding: '6px 12px',
            fontSize: 13,
          }}
        >
          <option value="">{t('allStatuses')}</option>
          <option value="POSTED">{t('posted')}</option>
          <option value="REVERSED">{t('reversed')}</option>
          <option value="FAILED">{t('failed')}</option>
        </select>
        <button
          onClick={load}
          style={{
            background: '#3b82f6',
            color: '#fff',
            border: 0,
            borderRadius: 8,
            padding: '6px 16px',
            cursor: 'pointer',
            fontSize: 13,
          }}
        >
          {t('refresh')}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            background: '#7f1d1d',
            padding: 12,
            borderRadius: 8,
            marginBottom: 16,
            fontSize: 13,
          }}
        >
          {error}{' '}
          <button type="button" onClick={() => void load()}>
            {t('retryCommission')}
          </button>
        </div>
      )}
      {loading && (
        <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 13 }}>{t('loading')}</div>
      )}

      {!loading && !error && reversals.length === 0 && (
        <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: 13 }}>
          {t('noCommission')}
        </div>
      )}

      {reversals.length > 0 && (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #333' }}>
                {[
                  t('status'),
                  t('return'),
                  t('category'),
                  t('originalCommission'),
                  t('reversal'),
                  t('currency'),
                  t('idempotencyKey'),
                  t('created'),
                ].map((h) => (
                  <th
                    key={h}
                    style={{
                      textAlign: 'left',
                      padding: '8px 10px',
                      color: 'rgba(255,255,255,0.5)',
                      fontWeight: 500,
                      fontSize: 11,
                      textTransform: 'uppercase',
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {reversals.map((r) => (
                <tr key={r.id} style={{ borderBottom: '1px solid #1e2028' }}>
                  <td style={{ padding: '8px 10px' }}>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '2px 8px',
                        borderRadius: 12,
                        fontSize: 11,
                        fontWeight: 600,
                        color: '#fff',
                        background: STATUS_COLORS[r.status] || '#6b7280',
                      }}
                    >
                      {r.status === 'POSTED' ? t('posted') : r.status === 'REVERSED' ? t('reversed') : r.status === 'FAILED' ? t('failed') : r.status}
                    </span>
                  </td>
                  <td style={{ padding: '8px 10px', fontFamily: 'monospace', fontSize: 11 }}>
                    {r.returnRequestId.slice(0, 8)}...
                  </td>
                  <td style={{ padding: '8px 10px' }}>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '2px 8px',
                        borderRadius: 12,
                        fontSize: 11,
                        fontWeight: 600,
                        color: '#fff',
                        background: CATEGORY_COLORS[r.responsibilityCategory] || '#6b7280',
                      }}
                    >
                      {r.responsibilityCategory === 'MERCHANT' ? t('merchant') : r.responsibilityCategory === 'PLATFORM' ? t('platform') : r.responsibilityCategory === 'CARRIER_DAMAGE' ? t('carrierDamage') : r.responsibilityCategory === 'BUYER_REMORSE' ? t('buyerRemorse') : r.responsibilityCategory}
                    </span>
                  </td>
                  <td style={{ padding: '8px 10px', fontFamily: 'monospace' }}>
                    {fmtMinor(r.originalCommissionMinor, r.currency, locale)}
                  </td>
                  <td style={{ padding: '8px 10px', fontFamily: 'monospace', color: '#22c55e' }}>
                    {fmtMinor(r.reversalMinor, r.currency, locale)}
                  </td>
                  <td style={{ padding: '8px 10px' }}>{r.currency}</td>
                  <td
                    style={{
                      padding: '8px 10px',
                      fontFamily: 'monospace',
                      fontSize: 10,
                      maxWidth: 200,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {r.idempotencyKey}
                  </td>
                  <td style={{ padding: '8px 10px', color: 'rgba(255,255,255,0.6)', fontSize: 12 }}>
                    {fmtDate(r.createdAt, locale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
