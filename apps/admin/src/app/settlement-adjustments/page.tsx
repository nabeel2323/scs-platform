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

interface Approval {
  id: string;
  approverId: string;
  approverRole: string;
  approvalHash: string;
  approvedAt: string;
  notes: string | null;
}

interface Adjustment {
  id: string;
  subOrderId: string;
  returnRequestId: string | null;
  adjustmentType: string;
  amountMinor: number;
  currency: string;
  fxStatus: string;
  fxEvidence: any;
  status: string;
  reason: string;
  requiresDualApproval: boolean;
  approvalHash: string;
  createdBy: string | null;
  notes: string | null;
  createdAt: string;
  approvals: Approval[];
}

const STATUS_COLORS: Record<string, string> = {
  DRAFT: '#6b7280',
  PENDING_APPROVAL: '#f59e0b',
  APPROVED: '#3b82f6',
  POSTED: '#22c55e',
  REJECTED: '#ef4444',
  FAILED: '#ef4444',
  BLOCKED_FX: '#dc2626',
};

const FX_COLORS: Record<string, string> = {
  NOT_REQUIRED: '#22c55e',
  RESOLVED: '#3b82f6',
  BLOCKED: '#ef4444',
  BLOCKED_FX: '#dc2626',
  PENDING_REVIEW: '#f59e0b',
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

/**
 * Posting is allow-listed on the FX position, mirroring the API guard: only an
 * explicitly resolved FX — or one the schema marked NOT_REQUIRED — may post.
 *
 * `fx_status` is constrained (migration 0061) to NOT_REQUIRED | RESOLVED |
 * BLOCKED | PENDING_REVIEW, while BLOCKED_FX is a *status* value. The previous
 * `fxStatus !== 'BLOCKED_FX'` test therefore matched every real row: it offered
 * the Post button exactly on adjustments the server refuses (409) and hid the
 * blocked-explanation banner on the rows that are blocked.
 */
function canPostFx(fxStatus: string) {
  return fxStatus === 'RESOLVED' || fxStatus === 'NOT_REQUIRED';
}

const ADJUSTMENT_STATUS_KEYS: Record<string, AdminFinancialMessageKey> = {
  DRAFT: 'draft',
  PENDING_APPROVAL: 'pendingApproval',
  APPROVED: 'approved',
  POSTED: 'posted',
  REJECTED: 'rejected',
  FAILED: 'failed',
  BLOCKED_FX: 'blockedFx',
};
const FX_STATUS_KEYS: Record<string, AdminFinancialMessageKey> = {
  NOT_REQUIRED: 'fxNotRequired',
  RESOLVED: 'fxResolved',
  BLOCKED: 'fxBlocked',
  BLOCKED_FX: 'fxBlocked',
  PENDING_REVIEW: 'fxPendingReview',
};

export default function SettlementAdjustmentsPage() {
  const pathname = usePathname() || '';
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  const direction = locale === 'ar' ? 'rtl' : 'ltr';
  const t = useCallback(
    (key: AdminFinancialMessageKey) => getAdminFinancialMessage(locale, key),
    [locale],
  );
  const { hasAccess, missingPerms } = useRequirePerms(['admin:adjustments:read']);
  const { hasAccess: canWrite } = useRequirePerms(['admin:adjustments:write']);
  const { hasAccess: canApprove } = useRequirePerms(['admin:adjustments:approve']);
  const [adjustments, setAdjustments] = useState<Adjustment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const requestVersion = useRef(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [loadedFilter, setLoadedFilter] = useState<string | null>(null);
  const hasCurrentResults = loadedFilter === statusFilter;
  const [acting, setActing] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const load = useCallback(async () => {
    if (!hasAccess) return;
    const requestId = ++requestVersion.current;
    setLoading(true);
    setLoadError('');
    setActionError('');
    const sp = new URLSearchParams();
    if (statusFilter) sp.set('status', statusFilter);
    const qs = sp.toString();
    try {
      const data = await adminRequest<Adjustment[]>(
        `admin/settlement-adjustments${qs ? `?${qs}` : ''}`,
      );
      if (requestId === requestVersion.current) {
        setAdjustments(data);
        setLoadedFilter(statusFilter);
      }
    } catch (e: any) {
      if (requestId === requestVersion.current)
        setLoadError(e.message || t('adjustmentsLoadFailed'));
    } finally {
      if (requestId === requestVersion.current) setLoading(false);
    }
  }, [statusFilter, hasAccess, t]);

  useEffect(() => {
    if (hasAccess) void load();
    return () => {
      requestVersion.current += 1;
    };
  }, [load, hasAccess]);

  const handleAction = async (
    id: string,
    action: 'submit' | 'approve' | 'reject' | 'post',
    reason?: string,
  ) => {
    if (acting === id) return;
    if (action === 'submit' && !canWrite) return;
    if (['approve', 'reject', 'post'].includes(action) && !canApprove) return;
    if (action === 'reject' && !reason?.trim()) {
      setActionError(t('rejectionReasonRequired'));
      return;
    }
    setActing(id);
    setActionError('');
    try {
      if (action === 'submit') {
        await adminRequest(`admin/settlement-adjustments/${id}/submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        });
      } else if (action === 'approve') {
        await adminRequest(`admin/settlement-adjustments/${id}/approve`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notes: 'Approved via admin UI' }),
        });
      } else if (action === 'reject') {
        await adminRequest(`admin/settlement-adjustments/${id}/reject`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: reason!.trim() }),
        });
        setRejectingId(null);
        setRejectReason('');
      } else if (action === 'post') {
        await adminRequest(`admin/settlement-adjustments/${id}/post`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        });
      }
      await load();
    } catch (e: any) {
      setActionError(e.message || t('adjustmentActionFailed'));
    } finally {
      setActing(null);
    }
  };

  if (!hasAccess)
    return (
      <main lang={locale} dir={direction}>
        <AccessDenied
          requiredPerms={['admin:adjustments:read']}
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
      <PageHeader title={t('adjustmentsTitle')} subtitle={t('adjustmentsSubtitle')} />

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
          <option value="">{t('allStatusesAdjustments')}</option>
          <option value="DRAFT">{t('draft')}</option>
          <option value="PENDING_APPROVAL">{t('pendingApproval')}</option>
          <option value="APPROVED">{t('approved')}</option>
          <option value="POSTED">{t('posted')}</option>
          <option value="REJECTED">{t('rejected')}</option>
          <option value="FAILED">{t('failed')}</option>
          <option value="BLOCKED_FX">{t('blockedFx')}</option>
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
          <span>
            {loadError}
            {hasCurrentResults ? t('lastSuccessfulResults') : ''}
          </span>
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
            {t('retryAdjustments')}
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
      {loading && hasCurrentResults && (
        <div role="status" style={{ color: 'rgba(255,255,255,0.5)', fontSize: 12 }}>
          {t('refreshingAdjustments')}
        </div>
      )}
      {loading && !hasCurrentResults && (
        <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 13 }}>{t('loading')}</div>
      )}

      {!loading && hasCurrentResults && adjustments.length === 0 && (
        <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: 13 }}>
          {t('noAdjustments')}
        </div>
      )}

      {hasCurrentResults && adjustments.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {adjustments.map((adj) => (
            <div
              key={adj.id}
              style={{
                background: '#1a1d24',
                borderRadius: 12,
                border: '1px solid #2a2d34',
                padding: 16,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 12,
                }}
              >
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '2px 8px',
                      borderRadius: 12,
                      fontSize: 11,
                      fontWeight: 600,
                      color: '#fff',
                      background: STATUS_COLORS[adj.status] || '#6b7280',
                    }}
                  >
                    {ADJUSTMENT_STATUS_KEYS[adj.status] ? t(ADJUSTMENT_STATUS_KEYS[adj.status]!) : adj.status}
                  </span>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '2px 8px',
                      borderRadius: 12,
                      fontSize: 11,
                      fontWeight: 600,
                      color: '#fff',
                      background: FX_COLORS[adj.fxStatus] || '#6b7280',
                    }}
                  >
                    {t('fxStatus')}:{' '}
                    {FX_STATUS_KEYS[adj.fxStatus] ? t(FX_STATUS_KEYS[adj.fxStatus]!) : adj.fxStatus}
                  </span>
                  <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.5)' }}>
                    {adj.adjustmentType}
                  </span>
                </div>
                <span style={{ fontFamily: 'monospace', fontSize: 14, fontWeight: 600 }}>
                  {fmtMinor(adj.amountMinor, adj.currency, locale)}
                </span>
              </div>

              <div style={{ fontSize: 13, marginBottom: 8, color: 'rgba(255,255,255,0.7)' }}>
                {adj.reason}
              </div>

              <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)', marginBottom: 8 }}>
                {t('order')}: {adj.subOrderId.slice(0, 8)}... | {t('created')}:{' '}
                {fmtDate(adj.createdAt, locale)} | {t('dualApproval')}:{' '}
                {adj.requiresDualApproval ? t('required') : t('single')}
              </div>

              {adj.approvals.length > 0 && (
                <div style={{ marginBottom: 8 }}>
                  <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)', marginBottom: 4 }}>
                    {t('approvals')} ({adj.approvals.length}):
                  </div>
                  {adj.approvals.map((a) => (
                    <div
                      key={a.id}
                      style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)', paddingLeft: 8 }}
                    >
                      {a.approverRole} — {fmtDate(a.approvedAt, locale)}
                      {a.notes ? ` — ${a.notes}` : ''}
                    </div>
                  ))}
                </div>
              )}

              {!canPostFx(adj.fxStatus) && (
                <div
                  style={{
                    background: '#7f1d1d33',
                    border: '1px solid #7f1d1d',
                    borderRadius: 8,
                    padding: 8,
                    fontSize: 11,
                    color: '#fca5a5',
                    marginBottom: 8,
                  }}
                >
                  {t('postingBlocked').replace(
                    '{status}',
                    FX_STATUS_KEYS[adj.fxStatus] ? t(FX_STATUS_KEYS[adj.fxStatus]!) : adj.fxStatus,
                  )}
                </div>
              )}

              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                {adj.status === 'DRAFT' && canWrite && (
                  <button
                    onClick={() => handleAction(adj.id, 'submit')}
                    disabled={acting === adj.id}
                    style={{
                      background: '#f59e0b',
                      color: '#000',
                      border: 0,
                      borderRadius: 6,
                      padding: '4px 12px',
                      cursor: 'pointer',
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    {t('submit')}
                  </button>
                )}
                {adj.status === 'PENDING_APPROVAL' && canApprove && (
                  <>
                    <button
                      onClick={() => handleAction(adj.id, 'approve')}
                      disabled={acting === adj.id}
                      style={{
                        background: '#3b82f6',
                        color: '#fff',
                        border: 0,
                        borderRadius: 6,
                        padding: '4px 12px',
                        cursor: 'pointer',
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      {t('approve')}
                    </button>
                    <button
                      onClick={() => {
                        if (!canApprove || acting === adj.id) return;
                        setRejectingId(adj.id);
                        setRejectReason('');
                        setActionError('');
                      }}
                      disabled={acting === adj.id}
                      style={{
                        background: '#7f1d1d',
                        color: '#fff',
                        border: 0,
                        borderRadius: 6,
                        padding: '4px 12px',
                        cursor: 'pointer',
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      {t('reject')}
                    </button>
                  </>
                )}
                {rejectingId === adj.id && canApprove && (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      void handleAction(adj.id, 'reject', rejectReason);
                    }}
                    style={{
                      display: 'flex',
                      gap: 8,
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      marginTop: 8,
                    }}
                  >
                    <label
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                        fontSize: 12,
                        flex: '1 1 260px',
                      }}
                    >
                      {t('rejectionReason')}
                      <textarea
                        required
                        maxLength={2000}
                        value={rejectReason}
                        onChange={(event) => setRejectReason(event.target.value)}
                        rows={2}
                      />
                    </label>
                    <button type="submit" disabled={acting === adj.id || !rejectReason.trim()}>
                      {t('confirmRejection')}
                    </button>
                    <button
                      type="button"
                      disabled={acting === adj.id}
                      onClick={() => {
                        setRejectingId(null);
                        setRejectReason('');
                      }}
                    >
                      {t('cancel')}
                    </button>
                  </form>
                )}
                {adj.status === 'APPROVED' && canApprove && canPostFx(adj.fxStatus) && (
                  <button
                    onClick={() => handleAction(adj.id, 'post')}
                    disabled={acting === adj.id}
                    style={{
                      background: '#22c55e',
                      color: '#000',
                      border: 0,
                      borderRadius: 6,
                      padding: '4px 12px',
                      cursor: 'pointer',
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    {t('post')}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
