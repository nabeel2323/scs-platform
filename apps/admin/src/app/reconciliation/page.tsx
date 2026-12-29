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

interface Discrepancy {
  id: string;
  discrepancyType: string;
  sourceRef: string;
  expectedMinor: number | null;
  actualMinor: number | null;
  deltaMinor: number | null;
  description: string;
  resolved: boolean;
  resolvedAt: string | null;
  resolvedBy: string | null;
  resolutionNotes: string | null;
}

interface ReconciliationRun {
  id: string;
  periodStart: string;
  periodEnd: string;
  currency: string;
  version: number;
  status: string;
  summary: Record<string, number>;
  discrepancyCount: number;
  executedBy: string | null;
  createdAt: string;
  completedAt: string | null;
  discrepancies?: Discrepancy[];
}

const STATUS_COLORS: Record<string, string> = {
  RUNNING: '#f59e0b',
  COMPLETED: '#22c55e',
  FAILED: '#ef4444',
  PARTIAL: '#f97316',
};

const SEVERITY_COLORS: Record<string, string> = {
  MISSING_REFUND: '#ef4444',
  EXCESSIVE_REFUND: '#ef4444',
  DUPLICATE_REFUND: '#ef4444',
  MISSING_COMMISSION_REVERSAL: '#f59e0b',
  EXCESSIVE_REVERSAL: '#f59e0b',
  DUPLICATE_REVERSAL: '#f59e0b',
  SETTLEMENT_MISMATCH: '#f97316',
  UNAPPROVED_ADJUSTMENT: '#f97316',
  DELIVERY_FEE_OVER_REFUND: '#8b5cf6',
  REFUND_STATUS_MISMATCH: '#f59e0b',
  INCOMPLETE_SOURCE_DATA: '#6b7280',
};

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

function fmtMinor(minor: number | null, locale: string) {
  if (minor == null) return '—';
  return `${(minor / 100).toLocaleString(locale, { minimumFractionDigits: 2 })}`;
}

const RUN_STATUS_KEYS: Record<string, AdminFinancialMessageKey> = {
  RUNNING: 'runStatusRunning',
  COMPLETED: 'runStatusCompleted',
  FAILED: 'runStatusFailed',
  PARTIAL: 'runStatusPartial',
};
const DISCREPANCY_KEYS: Record<string, AdminFinancialMessageKey> = {
  MISSING_REFUND: 'discrepancyMissingRefund',
  EXCESSIVE_REFUND: 'discrepancyExcessiveRefund',
  DUPLICATE_REFUND: 'discrepancyDuplicateRefund',
  MISSING_COMMISSION_REVERSAL: 'discrepancyMissingCommissionReversal',
  EXCESSIVE_REVERSAL: 'discrepancyExcessiveReversal',
  DUPLICATE_REVERSAL: 'discrepancyDuplicateReversal',
  SETTLEMENT_MISMATCH: 'discrepancySettlementMismatch',
  UNAPPROVED_ADJUSTMENT: 'discrepancyUnapprovedAdjustment',
  DELIVERY_FEE_OVER_REFUND: 'discrepancyDeliveryFeeOverRefund',
  REFUND_STATUS_MISMATCH: 'discrepancyRefundStatusMismatch',
  INCOMPLETE_SOURCE_DATA: 'discrepancyIncompleteSourceData',
};

export default function ReconciliationPage() {
  const pathname = usePathname() || '';
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  const direction = locale === 'ar' ? 'rtl' : 'ltr';
  const t = useCallback(
    (key: AdminFinancialMessageKey) => getAdminFinancialMessage(locale, key),
    [locale],
  );
  const { hasAccess, missingPerms } = useRequirePerms(['admin:reconciliation:read']);
  const { hasAccess: canWrite } = useRequirePerms(['admin:reconciliation:write']);
  const [runs, setRuns] = useState<ReconciliationRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [actionError, setActionError] = useState('');
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const requestVersion = useRef(0);
  const detailRequestVersion = useRef(0);
  const [selectedRun, setSelectedRun] = useState<ReconciliationRun | null>(null);
  const [running, setRunning] = useState(false);
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');

  const load = useCallback(async () => {
    if (!hasAccess) return;
    const requestId = ++requestVersion.current;
    setLoading(true);
    setLoadError('');
    setActionError('');
    try {
      const data = await adminRequest<ReconciliationRun[]>('admin/reconciliation');
      if (requestId === requestVersion.current) setRuns(data);
    } catch (e: any) {
      if (requestId === requestVersion.current)
        setLoadError(e.message || t('reconciliationLoadFailed'));
    } finally {
      if (requestId === requestVersion.current) setLoading(false);
    }
  }, [hasAccess, t]);

  useEffect(() => {
    if (hasAccess) void load();
    return () => {
      requestVersion.current += 1;
    };
  }, [load, hasAccess]);

  const loadRunDetail = useCallback(
    async (id: string) => {
      if (!hasAccess) return;
      const requestId = ++detailRequestVersion.current;
      setSelectedRunId(id);
      if (selectedRunId !== id) setSelectedRun(null);
      setDetailLoading(true);
      setDetailError('');
      try {
        const run = await adminRequest<ReconciliationRun>(`admin/reconciliation/${id}`);
        if (requestId === detailRequestVersion.current) setSelectedRun(run);
      } catch (e: any) {
        if (requestId === detailRequestVersion.current)
          setDetailError(e.message || t('reconciliationDetailLoadFailed'));
      } finally {
        if (requestId === detailRequestVersion.current) setDetailLoading(false);
      }
    },
    [hasAccess, selectedRunId, t],
  );

  useEffect(
    () => () => {
      detailRequestVersion.current += 1;
    },
    [],
  );

  const handleRun = async () => {
    if (!canWrite) return;
    if (!periodStart || !periodEnd) {
      setActionError(t('periodRequired'));
      return;
    }
    setRunning(true);
    setActionError('');
    try {
      await adminRequest('admin/reconciliation/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ periodStart, periodEnd, currency: 'SYP' }),
      });
      await load();
    } catch (e: any) {
      setActionError(e.message || t('reconciliationRunFailed'));
    } finally {
      setRunning(false);
    }
  };

  const handleResolve = async (discrepancyId: string) => {
    if (!canWrite) return;
    const notes = prompt(t('resolutionNotesPrompt'));
    if (!notes) return;
    try {
      await adminRequest(`admin/reconciliation/discrepancies/${discrepancyId}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes }),
      });
      if (selectedRunId) await loadRunDetail(selectedRunId);
    } catch (e: any) {
      setActionError(e.message || t('adjustmentActionFailed'));
    }
  };

  if (!hasAccess)
    return (
      <main lang={locale} dir={direction}>
        <AccessDenied
          requiredPerms={['admin:reconciliation:read']}
          missingPerms={missingPerms}
        />
      </main>
    );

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
      <PageHeader title={t('reconciliationTitle')} subtitle={t('reconciliationSubtitle')} />

      {/* Run new reconciliation */}
      {canWrite && (
        <div
          style={{
            background: '#1a1d24',
            borderRadius: 12,
            border: '1px solid #2a2d34',
            padding: 16,
            marginBottom: 20,
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
            {t('executeReconciliation')}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              type="date"
              value={periodStart}
              onChange={(e) => setPeriodStart(e.target.value)}
              style={{
                background: '#1e2028',
                color: '#e5e7eb',
                border: '1px solid #333',
                borderRadius: 6,
                padding: '4px 8px',
                fontSize: 13,
              }}
            />
            <span style={{ color: 'rgba(255,255,255,0.4)' }}>{t('to')}</span>
            <input
              type="date"
              value={periodEnd}
              onChange={(e) => setPeriodEnd(e.target.value)}
              style={{
                background: '#1e2028',
                color: '#e5e7eb',
                border: '1px solid #333',
                borderRadius: 6,
                padding: '4px 8px',
                fontSize: 13,
              }}
            />
            <button
              onClick={handleRun}
              disabled={running}
              style={{
                background: running ? '#6b7280' : '#3b82f6',
                color: '#fff',
                border: 0,
                borderRadius: 6,
                padding: '4px 16px',
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {running ? t('running') : t('run')}
            </button>
          </div>
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          style={{
            background: '#7f1d1d',
            padding: 12,
            borderRadius: 8,
            marginBottom: 16,
            fontSize: 13,
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <span>{loadError}</span>
          <button
            onClick={() => void load()}
            style={{
              background: '#374151',
              color: '#fff',
              border: 0,
              borderRadius: 6,
              padding: '4px 12px',
              cursor: 'pointer',
            }}
          >
            {t('retry')}
          </button>
        </div>
      )}
      {actionError && (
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
          {actionError}
        </div>
      )}
      {loading && <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 13 }}>{t('loading')}</div>}

      {/* Run history */}
      <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>{t('executionHistory')}</div>
      {loadError
        ? null
        : runs.length === 0 &&
          !loading && (
            <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: 13 }}>
              {t('noReconciliationRuns')}
            </div>
          )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 24 }}>
        {runs.map((run) => (
          <div
            key={run.id}
            onClick={() => loadRunDetail(run.id)}
            style={{
              background: selectedRunId === run.id ? '#1e293b' : '#1a1d24',
              borderRadius: 8,
              border: `1px solid ${selectedRunId === run.id ? '#3b82f6' : '#2a2d34'}`,
              padding: '10px 14px',
              cursor: 'pointer',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span
                  style={{
                    display: 'inline-block',
                    padding: '2px 8px',
                    borderRadius: 12,
                    fontSize: 11,
                    fontWeight: 600,
                    color: '#fff',
                    background: STATUS_COLORS[run.status] || '#6b7280',
                  }}
                >
                  {RUN_STATUS_KEYS[run.status] ? t(RUN_STATUS_KEYS[run.status]!) : run.status}
                </span>
                <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.5)' }}>v{run.version}</span>
                <span style={{ fontSize: 12 }}>
                  {run.periodStart} {t('to')} {run.periodEnd}
                </span>
                <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>
                  ({run.currency})
                </span>
              </div>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <span
                  style={{ fontSize: 12, color: run.discrepancyCount > 0 ? '#ef4444' : '#22c55e' }}
                >
                  {run.discrepancyCount} {run.discrepancyCount === 1 ? t('discrepancy') : t('discrepancies')}
                </span>
                <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>
                  {fmtDate(run.createdAt, locale)}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Discrepancy detail */}
      {detailLoading && (
        <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 13, marginBottom: 12 }}>
          {t('loadingRunDetails')}
        </div>
      )}
      {detailError && (
        <div
          role="alert"
          style={{
            background: '#7f1d1d',
            padding: 12,
            borderRadius: 8,
            marginBottom: 16,
            fontSize: 13,
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <span>{detailError}</span>
          <button
            onClick={() => selectedRunId && void loadRunDetail(selectedRunId)}
            style={{
              background: '#374151',
              color: '#fff',
              border: 0,
              borderRadius: 6,
              padding: '4px 12px',
              cursor: 'pointer',
            }}
          >
            {t('retry')}
          </button>
        </div>
      )}
      {selectedRun && selectedRun.discrepancies && (
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              marginBottom: 12,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 600 }}>
              {t('discrepancyForRun')} {selectedRun.id.slice(0, 8)}... (v{selectedRun.version})
            </div>
            <button
              type="button"
              onClick={() => selectedRunId && void loadRunDetail(selectedRunId)}
              disabled={detailLoading}
              style={{
                background: '#374151',
                color: '#fff',
                border: 0,
                borderRadius: 6,
                padding: '5px 12px',
                cursor: detailLoading ? 'wait' : 'pointer',
                fontSize: 12,
              }}
            >
              {detailLoading ? t('refreshingRunDetails') : t('refreshRunDetails')}
            </button>
          </div>
          <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)', marginBottom: 12 }}>
            {t('reconciliationNoFinancialChange')}
          </div>

          {selectedRun.discrepancies.length === 0 && (
            <div style={{ color: '#22c55e', fontSize: 13 }}>
              {t('noDiscrepancies')}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {selectedRun.discrepancies.map((d) => (
              <div
                key={d.id}
                style={{
                  background: '#1a1d24',
                  borderRadius: 8,
                  border: `1px solid ${d.resolved ? '#22c55e44' : '#2a2d34'}`,
                  padding: 12,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 6,
                  }}
                >
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '2px 8px',
                      borderRadius: 12,
                      fontSize: 11,
                      fontWeight: 600,
                      color: '#fff',
                      background: SEVERITY_COLORS[d.discrepancyType] || '#6b7280',
                    }}
                  >
                    {DISCREPANCY_KEYS[d.discrepancyType]
                      ? t(DISCREPANCY_KEYS[d.discrepancyType]!)
                      : d.discrepancyType}
                  </span>
                  {d.resolved || !canWrite ? (
                    <span
                      style={{
                        fontSize: 11,
                        color: d.resolved ? '#22c55e' : 'rgba(255,255,255,0.5)',
                      }}
                    >
                      {d.resolved ? t('resolved') : t('unresolved')}
                    </span>
                  ) : (
                    <button
                      onClick={() => handleResolve(d.id)}
                      style={{
                        background: '#f59e0b',
                        color: '#000',
                        border: 0,
                        borderRadius: 6,
                        padding: '2px 8px',
                        cursor: 'pointer',
                        fontSize: 11,
                        fontWeight: 600,
                      }}
                    >
                      {t('resolve')}
                    </button>
                  )}
                </div>
                <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)', marginBottom: 4 }}>
                  {d.description}
                </div>
                <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>
                  {t('source')}: {d.sourceRef} | {t('expected')}: {fmtMinor(d.expectedMinor, locale)} |{' '}
                  {t('actual')}: {fmtMinor(d.actualMinor, locale)} | {t('delta')}:{' '}
                  {fmtMinor(d.deltaMinor, locale)}
                </div>
                {d.resolutionNotes && (
                  <div style={{ fontSize: 11, color: '#22c55e', marginTop: 4 }}>
                    {t('resolution')}: {d.resolutionNotes}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
