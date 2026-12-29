'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  DEFAULT_LOCALE,
  getAdminFinancialMessage,
  normalizeLocale,
  type AdminFinancialMessageKey,
} from '@scs/i18n';
import {
  fetchAdminPayments,
  fetchPaymentVerificationQueue,
  verifyPayment,
  fetchStalePayments,
  fetchRequestedRefunds,
  fetchApprovedRefunds,
  approveRefund,
  completeManualRefund,
  type AdminPayment,
  type AdminRefund,
} from '../../lib/api';
import { AccessDenied, useRequirePerms } from '../../hooks/useRequirePerms';
import { getUser } from '../../lib/auth';
import { PageHeader, Card, Button, colors, radii } from '@scs/ui-kit';

type Tab = 'queue' | 'all' | 'stale' | 'refunds' | 'approved';

const STATUS_COLORS: Record<string, string> = {
  AWAITING_VERIFICATION: '#f59e0b',
  AWAITING_PAYMENT: '#6366f1',
  CONFIRMED: '#10b981',
  REJECTED: '#ef4444',
  CANCELLED: '#6b7280',
  EXPIRED: '#9ca3af',
  PARTIALLY_REFUNDED: '#f97316',
  REFUNDED: '#8b5cf6',
};

const PAYMENT_STATUS_KEYS: Partial<Record<string, AdminFinancialMessageKey>> = {
  AWAITING_VERIFICATION: 'paymentStatusAwaitingVerification',
  AWAITING_PAYMENT: 'paymentStatusAwaitingPayment',
  CONFIRMED: 'paymentStatusConfirmed',
  REJECTED: 'paymentStatusRejected',
  CANCELLED: 'paymentStatusCancelled',
  EXPIRED: 'paymentStatusExpired',
  PARTIALLY_REFUNDED: 'paymentStatusPartiallyRefunded',
  REFUNDED: 'paymentStatusRefunded',
};

function PaymentStatusBadge({ status, locale }: { status: string; locale: 'ar' | 'en' }) {
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 8px',
        borderRadius: 12,
        fontSize: 11,
        fontWeight: 600,
        color: '#fff',
        background: STATUS_COLORS[status] || '#6b7280',
      }}
    >
      {PAYMENT_STATUS_KEYS[status]
        ? getAdminFinancialMessage(locale, PAYMENT_STATUS_KEYS[status]!)
        : status.replace(/_/g, ' ')}
    </span>
  );
}

function formatMinor(minor: number | null, currency: string | undefined, locale: string) {
  if (minor == null) return '—';
  return `${(minor / 100).toLocaleString(locale)} ${currency || 'SYP'}`;
}

export default function AdminPaymentsPage() {
  const pathname = usePathname() || '';
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  const direction = locale === 'ar' ? 'rtl' : 'ltr';
  const t = useCallback((key: AdminFinancialMessageKey) => getAdminFinancialMessage(locale, key), [locale]);
  const { hasAccess } = useRequirePerms(['admin:payments:read']);
  const { hasAccess: canVerifyPayments } = useRequirePerms(['admin:payments:verify']);
  const { hasAccess: canReadRefunds } = useRequirePerms(['admin:refunds:read']);
  const { hasAccess: canApproveRefunds } = useRequirePerms(['admin:refunds:approve']);
  const actorRole = getUser()?.role ?? '';
  const canCompleteManualRefunds =
    canApproveRefunds && ['SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'SYSTEM'].includes(actorRole);
  const hasAnyPaymentAccess = hasAccess || canVerifyPayments || canReadRefunds;
  const missingPaymentPermissions = [
    ...(!hasAccess ? ['admin:payments:read'] : []),
    ...(!canVerifyPayments ? ['admin:payments:verify'] : []),
    ...(!canReadRefunds ? ['admin:refunds:read'] : []),
  ];
  const [tab, setTab] = useState<Tab>(
    canVerifyPayments ? 'queue' : hasAccess ? 'all' : canReadRefunds ? 'refunds' : 'all',
  );
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [refunds, setRefunds] = useState<AdminRefund[]>([]);
  const [approvedRefunds, setApprovedRefunds] = useState<AdminRefund[]>([]);
  const [completionEvidence, setCompletionEvidence] = useState<Record<string, string>>({});
  const [loadedTab, setLoadedTab] = useState<Tab | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const requestVersion = useRef(0);
  const [acting, setActing] = useState<string | null>(null);

  const load = useCallback(async () => {
    const canReadCurrentTab =
      tab === 'queue'
        ? canVerifyPayments
        : tab === 'refunds' || tab === 'approved'
          ? canReadRefunds
          : hasAccess;
    if (!canReadCurrentTab) {
      const fallbackTab: Tab | null = canVerifyPayments
        ? 'queue'
        : hasAccess
          ? 'all'
          : canReadRefunds
            ? 'refunds'
            : null;
      if (fallbackTab && fallbackTab !== tab) setTab(fallbackTab);
      return;
    }

    const requestId = ++requestVersion.current;
    setLoading(true);
    setLoadError('');
    setActionError('');
    try {
      if (tab === 'refunds') {
        const data = await fetchRequestedRefunds();
        if (requestId === requestVersion.current) {
          setRefunds(data);
          setLoadedTab(tab);
        }
      } else if (tab === 'approved') {
        const data = await fetchApprovedRefunds();
        if (requestId === requestVersion.current) {
          setApprovedRefunds(data);
          setLoadedTab(tab);
        }
      } else {
        let data: AdminPayment[];
        if (tab === 'queue') data = await fetchPaymentVerificationQueue();
        else if (tab === 'stale') data = await fetchStalePayments();
        else data = await fetchAdminPayments();
        if (requestId === requestVersion.current) {
          setPayments(data);
          setLoadedTab(tab);
        }
      }
    } catch (err: any) {
      if (requestId === requestVersion.current) {
        setLoadError(err.message || t('paymentsLoadFailed'));
      }
    } finally {
      if (requestId === requestVersion.current) setLoading(false);
    }
  }, [tab, hasAccess, canVerifyPayments, canReadRefunds, t]);

  useEffect(() => {
    if (hasAnyPaymentAccess) void load();
    return () => {
      requestVersion.current += 1;
    };
  }, [load, hasAnyPaymentAccess, tab]);

  const handleVerify = async (paymentId: string, decision: 'CONFIRMED' | 'REJECTED') => {
    if (!canVerifyPayments) return;
    setActing(paymentId);
    setActionError('');
    try {
      await verifyPayment(paymentId, decision);
      await load();
    } catch (err: any) {
      setActionError(err.message || t('paymentVerificationFailed'));
    } finally {
      setActing(null);
    }
  };

  const handleApproveRefund = async (refund: AdminRefund) => {
    const amount = formatMinor(refund.amountMinor, refund.currency, locale);
    if (
      !canCompleteManualRefunds ||
      !window.confirm(
        t('approveRefundConfirm')
          .replace('{amount}', amount)
          .replace('{order}', refund.orderId.slice(0, 8)),
      )
    ) {
      return;
    }

    setActing(refund.id);
    setActionError('');
    try {
      await approveRefund(refund.id);
      await load();
    } catch (err: any) {
      setActionError(err.message || t('refundApprovalFailed'));
    } finally {
      setActing(null);
    }
  };

  const handleCompleteManualRefund = async (refund: AdminRefund) => {
    const evidence = (completionEvidence[refund.id] || '').trim();
    if (!canCompleteManualRefunds || evidence.length < 10 || evidence.length > 1000) {
      setActionError(t('completionEvidenceLength'));
      return;
    }
    const amount = formatMinor(refund.amountMinor, refund.currency, locale);
    if (!window.confirm(
      t('manualRefundConfirm').replace('{amount}', amount).replace('{order}', refund.orderId.slice(0, 8)),
    )) return;

    setActing(refund.id);
    setActionError('');
    setActionSuccess('');
    try {
      await completeManualRefund(refund.id, evidence);
      setCompletionEvidence((current) => {
        const next = { ...current };
        delete next[refund.id];
        return next;
      });
      await load();
      setActionSuccess(t('manualRefundRecorded'));
    } catch (err: any) {
      setActionError(err.message || t('manualRefundFailed'));
    } finally {
      setActing(null);
    }
  };

  const tabs: { key: Tab; label: string }[] = [
    ...(canVerifyPayments ? [{ key: 'queue' as const, label: t('verificationQueue') }] : []),
    ...(hasAccess
      ? [
          { key: 'all' as const, label: t('allPayments') },
          { key: 'stale' as const, label: t('staleExpiring') },
        ]
      : []),
    ...(canReadRefunds
      ? [
          { key: 'refunds' as const, label: t('refundRequests') },
          { key: 'approved' as const, label: t('approvedManualCompletion') },
        ]
      : []),
  ];

  const hasLoadedCurrentTab = loadedTab === tab;

  if (!hasAnyPaymentAccess) {
    return (
      <main lang={locale} dir={direction}>
        <AccessDenied
          requiredPerms={['admin:payments:read', 'admin:payments:verify', 'admin:refunds:read']}
          missingPerms={missingPaymentPermissions}
        />
      </main>
    );
  }

  return (
    <main lang={locale} dir={direction} style={{ padding: '24px 28px' }}>
      <PageHeader title={t('paymentsTitle')} subtitle={t('paymentsSubtitle')} />

      <div style={{ display: 'flex', gap: 4, marginBottom: 16, flexWrap: 'wrap' }}>
        {tabs.map((item) => (
          <button
            key={item.key}
            onClick={() => setTab(item.key)}
            style={{
              padding: '8px 16px',
              borderRadius: radii.sm,
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: 13,
              background: tab === item.key ? colors.brand[700] : colors.bgSubtle,
              color: tab === item.key ? '#fff' : colors.brand[700],
            }}
          >
            {item.label}
          </button>
        ))}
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
            {hasLoadedCurrentTab ? t('lastSuccessfulResults') : ''}
          </span>
          <Button size="sm" variant="secondary" onClick={() => void load()}>
            {t('retryPayments')}
          </Button>
        </div>
      )}
      {actionSuccess && (
        <div
          role="status"
          style={{
            padding: '10px 14px',
            background: '#ecfdf5',
            border: '1px solid #a7f3d0',
            borderRadius: radii.sm,
            color: '#065f46',
            marginBottom: 12,
            fontSize: 13,
          }}
        >
          {actionSuccess}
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

      {loading && hasLoadedCurrentTab && (
        <div role="status" style={{ padding: '6px 0', color: colors.muted, fontSize: 12 }}>
          {t('refreshingPayments')}
        </div>
      )}
      {loading && !hasLoadedCurrentTab ? (
        <div style={{ padding: 40, textAlign: 'center', color: colors.muted }}>{t('loading')}</div>
      ) : !hasLoadedCurrentTab ? null : tab === 'refunds' ? (
        refunds.length === 0 ? (
          <Card style={{ padding: 32, textAlign: 'center', color: colors.muted }}>
            {t('noRefundRequests')}
          </Card>
        ) : (
          <Card style={{ overflow: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: `2px solid ${colors.border}` }}>
                  <th style={{ textAlign: 'start', padding: '10px 8px' }}>{t('order')}</th>
                  <th style={{ textAlign: 'start', padding: '10px 8px' }}>{t('payment')}</th>
                  <th style={{ textAlign: 'end', padding: '10px 8px' }}>{t('refundAmount')}</th>
                  <th style={{ textAlign: 'start', padding: '10px 8px' }}>{t('reason')}</th>
                  <th style={{ textAlign: 'start', padding: '10px 8px' }}>{t('requested')}</th>
                  <th style={{ textAlign: 'center', padding: '10px 8px' }}>{t('action')}</th>
                </tr>
              </thead>
              <tbody>
                {refunds.map((refund) => (
                  <tr key={refund.id} style={{ borderBottom: `1px solid ${colors.borderLight}` }}>
                    <td style={{ padding: '10px 8px', fontFamily: 'monospace', fontSize: 11 }}>
                      {refund.orderId.slice(0, 8)}
                    </td>
                    <td style={{ padding: '10px 8px', fontFamily: 'monospace', fontSize: 11 }}>
                      {refund.paymentRecordId.slice(0, 8)}
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'end', fontWeight: 600 }}>
                      {formatMinor(refund.amountMinor, refund.currency, locale)}
                    </td>
                    <td style={{ padding: '10px 8px' }}>{refund.reason.replace(/_/g, ' ')}</td>
                    <td style={{ padding: '10px 8px', fontSize: 11 }}>
                      {new Date(refund.createdAt).toLocaleString(locale)}
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'center' }}>
                      {canCompleteManualRefunds ? (
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={acting === refund.id}
                          onClick={() => handleApproveRefund(refund)}
                        >
                          {t('approveRefund')}
                        </Button>
                      ) : (
                        <span style={{ fontSize: 12, color: colors.muted }}>{t('platformStaffOnly')}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )
      ) : tab === 'approved' ? (
        approvedRefunds.length === 0 ? (
          <Card style={{ padding: 32, textAlign: 'center', color: colors.muted }}>
            {t('noApprovedRefunds')}
          </Card>
        ) : (
          <Card style={{ overflow: 'auto' }}>
            <div
              style={{
                padding: '14px 16px',
                borderBottom: `1px solid ${colors.borderLight}`,
                fontSize: 13,
                color: colors.muted,
              }}
            >
              {t('manualCompletionWarning')}
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: `2px solid ${colors.border}` }}>
                  <th style={{ textAlign: 'start', padding: '10px 8px' }}>{t('order')}</th>
                  <th style={{ textAlign: 'end', padding: '10px 8px' }}>{t('refundAmount')}</th>
                  <th style={{ textAlign: 'start', padding: '10px 8px' }}>{t('reason')}</th>
                  <th style={{ textAlign: 'start', padding: '10px 8px', minWidth: 280 }}>
                    {t('completionEvidence')}
                  </th>
                  <th style={{ textAlign: 'center', padding: '10px 8px' }}>{t('action')}</th>
                </tr>
              </thead>
              <tbody>
                {approvedRefunds.map((refund) => {
                  const evidence = completionEvidence[refund.id] || '';
                  return (
                    <tr key={refund.id} style={{ borderBottom: `1px solid ${colors.borderLight}` }}>
                      <td style={{ padding: '10px 8px', fontFamily: 'monospace', fontSize: 11 }}>
                        {refund.orderId.slice(0, 8)}
                      </td>
                      <td style={{ padding: '10px 8px', textAlign: 'end', fontWeight: 600 }}>
                        {formatMinor(refund.amountMinor, refund.currency, locale)}
                      </td>
                      <td style={{ padding: '10px 8px' }}>{refund.reason.replace(/_/g, ' ')}</td>
                      <td style={{ padding: '10px 8px' }}>
                        {canCompleteManualRefunds ? (
                          <>
                            <textarea
                              aria-label={`${t('completionEvidence')} for refund ${refund.id}`}
                              value={evidence}
                              maxLength={1000}
                              rows={3}
                              onChange={(event) =>
                                setCompletionEvidence((current) => ({
                                  ...current,
                                  [refund.id]: event.target.value,
                                }))
                              }
                              placeholder={t('referenceDateProof')}
                              style={{
                                width: '100%',
                                minWidth: 260,
                                padding: 8,
                                border: `1px solid ${colors.border}`,
                                borderRadius: radii.sm,
                                font: 'inherit',
                              }}
                            />
                            <div style={{ fontSize: 11, color: colors.muted }}>
                              {evidence.trim().length}/1000 {t('minimumTenCharacters')}
                            </div>
                          </>
                        ) : (
                          <span style={{ fontSize: 12, color: colors.muted }}>{t('platformStaffOnly')}</span>
                        )}
                      </td>
                      <td style={{ padding: '10px 8px', textAlign: 'center' }}>
                        {canCompleteManualRefunds && (
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={
                              acting === refund.id ||
                              evidence.trim().length < 10 ||
                              evidence.trim().length > 1000
                            }
                            onClick={() => void handleCompleteManualRefund(refund)}
                          >
                            {t('recordCompletion')}
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        )
      ) : payments.length === 0 ? (
        <Card style={{ padding: 32, textAlign: 'center', color: colors.muted }}>
          {t('noPayments')}
        </Card>
      ) : (
        <Card style={{ overflow: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: `2px solid ${colors.border}` }}>
                <th style={{ textAlign: 'start', padding: '10px 8px' }}>{t('order')}</th>
                <th style={{ textAlign: 'start', padding: '10px 8px' }}>{t('method')}</th>
                <th style={{ textAlign: 'start', padding: '10px 8px' }}>{t('status')}</th>
                <th style={{ textAlign: 'end', padding: '10px 8px' }}>{t('amount')}</th>
                <th style={{ textAlign: 'start', padding: '10px 8px' }}>{t('reference')}</th>
                <th style={{ textAlign: 'start', padding: '10px 8px' }}>{t('created')}</th>
                {tab === 'queue' && canVerifyPayments && (
                  <th style={{ textAlign: 'center', padding: '10px 8px' }}>{t('actions')}</th>
                )}
              </tr>
            </thead>
            <tbody>
              {payments.map((payment) => (
                <tr key={payment.id} style={{ borderBottom: `1px solid ${colors.borderLight}` }}>
                  <td style={{ padding: '10px 8px', fontFamily: 'monospace', fontSize: 11 }}>
                    {(payment.orderId || '').slice(0, 8)}
                  </td>
                  <td style={{ padding: '10px 8px' }}>
                    {payment.paymentMethod?.replace(/_/g, ' ')}
                  </td>
                  <td style={{ padding: '10px 8px' }}>
                    <PaymentStatusBadge status={payment.status} locale={locale} />
                  </td>
                  <td style={{ padding: '10px 8px', textAlign: 'end' }}>
                    {formatMinor(payment.amountMinor, payment.currency, locale)}
                  </td>
                  <td style={{ padding: '10px 8px', fontSize: 11, color: colors.muted }}>
                    {payment.receiptReference || '—'}
                  </td>
                  <td style={{ padding: '10px 8px', fontSize: 11 }}>
                    {new Date(payment.createdAt).toLocaleDateString(locale)}
                  </td>
                  {tab === 'queue' && canVerifyPayments && (
                    <td style={{ padding: '10px 8px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={acting === payment.id}
                        onClick={() => handleVerify(payment.id, 'CONFIRMED')}
                      >
                        {t('confirm')}
                      </Button>{' '}
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={acting === payment.id}
                        onClick={() => handleVerify(payment.id, 'REJECTED')}
                      >
                        {t('reject')}
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </main>
  );
}
