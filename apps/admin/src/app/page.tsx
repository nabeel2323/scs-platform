'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DEFAULT_LOCALE, normalizeLocale, adminDashboardMessages, formatNumber } from '@scs/i18n';
import {
  fetchKpis,
  fetchAdminOrgUpdateRequests,
  fetchCatalogImports,
  fetchAdminCatalogRequests,
  type KpiResponse,
  type AdminOrgUpdateRequest,
  type CatalogImport,
  type AdminCatalogRequest,
} from '../lib/api';
import { useRequirePerms } from '../hooks/useRequirePerms';
import { formatRevenueByCurrency } from '../lib/revenue-format';
import {
  PageHeader,
  KpiCard,
  QuickLink,
  IconUsers,
  IconShield,
  IconPackage,
  IconDollar,
  IconActivity,
  IconBarChart,
  IconClipboard,
  IconRefresh,
  colors,
  typeScale,
  shadows,
  radii,
} from '@scs/ui-kit';

/* ── Dashboard Page ──────────────────────────────────────── */

export default function AdminHomePage() {
  const pathname = usePathname() || '/';
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  const messages = adminDashboardMessages[locale];
  const t = (key: keyof typeof messages) => messages[key];
  const [kpis, setKpis] = useState<KpiResponse | null>(null);
  const [updateReqs, setUpdateReqs] = useState<AdminOrgUpdateRequest[]>([]);
  const [kpisLoading, setKpisLoading] = useState(true);
  const [kpisError, setKpisError] = useState('');
  const [orgUpdatesLoading, setOrgUpdatesLoading] = useState(true);
  const [orgUpdatesError, setOrgUpdatesError] = useState('');
  const { hasAccess: canReadKpis } = useRequirePerms(['admin:kpis:read']);
  const { hasAccess: canReadOrgUpdates } = useRequirePerms(['admin:users:read']);
  const { hasAccess: canManageImports } = useRequirePerms(['catalog:imports:manage']);
  const { hasAccess: canManageRequests } = useRequirePerms(['catalog:requests:manage']);
  const [recentImports, setRecentImports] = useState<CatalogImport[]>([]);
  const [pendingCatalogRequests, setPendingCatalogRequests] = useState<AdminCatalogRequest[]>([]);
  const [importsLoading, setImportsLoading] = useState(true);
  const [importsError, setImportsError] = useState('');
  const [requestsLoading, setRequestsLoading] = useState(true);
  const [requestsError, setRequestsError] = useState('');
  const kpisRequestRef = useRef(0);
  const orgUpdatesRequestRef = useRef(0);
  const importsRequestRef = useRef(0);
  const requestsRequestRef = useRef(0);
  // Effect-initialized like the Buyer home page: the server and the first
  // client render both emit no clock, so a wall-clock or timezone difference
  // between the two passes can no longer produce mismatched text at the root.
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
  }, []);

  const loadKpis = useCallback(async () => {
    if (!canReadKpis) {
      setKpis(null);
      setKpisLoading(false);
      setKpisError('');
      return;
    }
    const requestId = ++kpisRequestRef.current;
    setKpisLoading(true);
    setKpisError('');
    try {
      const data = await fetchKpis();
      if (requestId === kpisRequestRef.current) setKpis(data);
    } catch (err: unknown) {
      if (requestId === kpisRequestRef.current) {
        setKpisError(err instanceof Error ? err.message : t('unableToLoadDashboardKpis'));
      }
    } finally {
      if (requestId === kpisRequestRef.current) setKpisLoading(false);
    }
  }, [canReadKpis]);

  const loadOrgUpdates = useCallback(async () => {
    if (!canReadOrgUpdates) {
      setUpdateReqs([]);
      setOrgUpdatesLoading(false);
      setOrgUpdatesError('');
      return;
    }
    const requestId = ++orgUpdatesRequestRef.current;
    setOrgUpdatesLoading(true);
    setOrgUpdatesError('');
    try {
      const rows = await fetchAdminOrgUpdateRequests('PENDING');
      if (requestId === orgUpdatesRequestRef.current) setUpdateReqs(rows);
    } catch (err: unknown) {
      if (requestId === orgUpdatesRequestRef.current) {
        setOrgUpdatesError(
          err instanceof Error ? err.message : t('unableToLoadOrganizationUpdates'),
        );
      }
    } finally {
      if (requestId === orgUpdatesRequestRef.current) setOrgUpdatesLoading(false);
    }
  }, [canReadOrgUpdates]);

  const loadImports = useCallback(async () => {
    if (!canManageImports) {
      setRecentImports([]);
      setImportsLoading(false);
      setImportsError('');
      return;
    }
    const requestId = ++importsRequestRef.current;
    setImportsLoading(true);
    setImportsError('');
    try {
      const rows = await fetchCatalogImports({ limit: 5 });
      if (requestId === importsRequestRef.current) setRecentImports(rows);
    } catch (err: unknown) {
      if (requestId === importsRequestRef.current) {
        setImportsError(err instanceof Error ? err.message : t('unableToLoadCatalogImports'));
      }
    } finally {
      if (requestId === importsRequestRef.current) setImportsLoading(false);
    }
  }, [canManageImports]);

  const loadRequests = useCallback(async () => {
    if (!canManageRequests) {
      setPendingCatalogRequests([]);
      setRequestsLoading(false);
      setRequestsError('');
      return;
    }
    const requestId = ++requestsRequestRef.current;
    setRequestsLoading(true);
    setRequestsError('');
    try {
      const rows = await fetchAdminCatalogRequests({ status: 'PENDING' });
      if (requestId === requestsRequestRef.current) setPendingCatalogRequests(rows);
    } catch (err: unknown) {
      if (requestId === requestsRequestRef.current) {
        setRequestsError(err instanceof Error ? err.message : t('unableToLoadCatalogRequests'));
      }
    } finally {
      if (requestId === requestsRequestRef.current) setRequestsLoading(false);
    }
  }, [canManageRequests]);

  useEffect(() => {
    void loadKpis();
    return () => {
      kpisRequestRef.current += 1;
    };
  }, [loadKpis]);

  useEffect(() => {
    void loadOrgUpdates();
    return () => {
      orgUpdatesRequestRef.current += 1;
    };
  }, [loadOrgUpdates]);

  useEffect(() => {
    void loadImports();
    return () => {
      importsRequestRef.current += 1;
    };
  }, [loadImports]);

  useEffect(() => {
    void loadRequests();
    return () => {
      requestsRequestRef.current += 1;
    };
  }, [loadRequests]);

  const fmt = (n: number) => (n / 100).toLocaleString(locale === 'ar' ? 'ar-SA' : 'en-US', { minimumFractionDigits: 2 });

  return (
    <div dir={locale === 'ar' ? 'rtl' : 'ltr'} lang={locale}>
      {/* ── Header Banner ─────────────────────────────────── */}
      <PageHeader
        title={t('dashboardTitle')}
        subtitle={t('dashboardSubtitle')}
        trailing={
          now ? (
            <div>
              <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.55)' }}>
                {now.toLocaleDateString(locale === 'ar' ? 'ar-SA' : 'en-US', {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </div>
              <div
                style={{
                  fontSize: typeScale.caption.fontSize,
                  color: 'rgba(255,255,255,0.35)',
                  marginTop: 2,
                }}
              >
                {now.toLocaleTimeString(locale === 'ar' ? 'ar-SA' : 'en-US', { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
          ) : undefined
        }
      />

      {/* ── Content ───────────────────────────────────────── */}
      <div style={{ padding: '28px 40px 48px', maxWidth: 1320 }}>
        {/* KPI Row */}
        {canReadKpis && (
          <>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                gap: 18,
                marginBottom: 40,
              }}
            >
              <KpiCard
                icon={<IconUsers />}
                label={t('totalUsers')}
                value={kpisLoading && !kpis ? '—' : kpis?.users.total == null ? '—' : formatNumber(kpis.users.total, locale)}
                accent={colors.brand[700]}
                tint={colors.brand[50]}
              />
              <KpiCard
                icon={<IconShield />}
                label={t('verifiedMerchants')}
                value={kpisLoading && !kpis ? '—' : kpis?.merchants.verified == null ? '—' : formatNumber(kpis.merchants.verified, locale)}
                accent={colors.ok}
                tint={colors.okBg}
              />
              <KpiCard
                icon={<IconPackage />}
                label={t('pendingMerchants')}
                value={kpisLoading && !kpis ? '—' : kpis?.merchants.pending == null ? '—' : formatNumber(kpis.merchants.pending, locale)}
                accent={colors.warn}
                tint={colors.warnBg}
              />
              <KpiCard
                icon={<IconPackage />}
                label={t('totalOrders')}
                value={kpisLoading && !kpis ? '—' : kpis?.orders.total == null ? '—' : formatNumber(kpis.orders.total, locale)}
                accent={colors.info}
                tint={colors.infoBg}
              />
              <KpiCard
                icon={<IconDollar />}
                label={t('revenue')}
                value={
                  kpisLoading && !kpis ? '—' : kpis ? formatRevenueByCurrency(kpis.revenue.byCurrency) : '—'
                }
                accent="#7c3aed"
                tint="#f3efff"
              />
              <KpiCard
                icon={<IconActivity />}
                label={t('completionRate')}
                value={kpisLoading && !kpis ? '—' : kpis ? `${formatNumber(kpis.orders.completionRate, locale)}%` : '—'}
                accent="#047857"
                tint={colors.okBg}
              />
            </div>
            {kpisError && (
              <div role="alert" style={{ marginTop: 12, color: colors.err, ...typeScale.bodySm }}>
                <span>{kpisError}</span>{' '}
                <button type="button" onClick={() => void loadKpis()}>
                  {t('retryKpis')}
                </button>
              </div>
            )}
          </>
        )}

        {/* Pending Organization Updates Widget */}
        {canReadOrgUpdates && (
          <div
            style={{
              background: colors.surface,
              borderRadius: radii.md,
              border: `1px solid ${colors.border}`,
              boxShadow: shadows.md,
              marginBottom: 40,
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '16px 22px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottom: `1px solid ${colors.border}`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ color: colors.brand[500], display: 'flex' }}>
                  <IconRefresh size={18} />
                </span>
                <h2 style={{ ...typeScale.h4, color: colors.brand[700], margin: 0 }}>{t('pendingOrganizationUpdates')}</h2>
                <span
                  style={{
                    background: updateReqs.length > 0 ? colors.warnBg : colors.bgSubtle,
                    color: updateReqs.length > 0 ? colors.warn : colors.muted,
                    ...typeScale.caption,
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: radii.full,
                  }}
                >
                  {orgUpdatesLoading ? '…' : orgUpdatesError ? '!' : updateReqs.length}
                </span>
              </div>
              <Link
                href="/organizations"
                style={{
                  ...typeScale.bodySm,
                  color: colors.brand[500],
                  textDecoration: 'none',
                  fontWeight: 500,
                }}
              >{t('viewAll')}</Link>
            </div>
            {orgUpdatesError && (
              <div
                role="alert"
                style={{ padding: '12px 22px', color: colors.err, ...typeScale.bodySm }}
              >
                <span>{orgUpdatesError}</span>{' '}
                <button type="button" onClick={() => void loadOrgUpdates()}>{t('retryOrganizationUpdates')}</button>
              </div>
            )}
            {orgUpdatesLoading && updateReqs.length === 0 ? (
              <div
                style={{
                  padding: '28px 22px',
                  textAlign: 'center',
                  color: colors.muted,
                  ...typeScale.body,
                }}
              >{t('loadingOrganizationUpdates')}</div>
            ) : orgUpdatesError && updateReqs.length === 0 ? null : updateReqs.length === 0 ? (
              <div
                style={{
                  padding: '28px 22px',
                  textAlign: 'center',
                  color: colors.muted,
                  ...typeScale.body,
                }}
              >{t('noPendingUpdates')}</div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', ...typeScale.body }}>
                <thead>
                  <tr
                    style={{
                      background: colors.bgSubtle,
                      borderBottom: `1px solid ${colors.border}`,
                    }}
                  >
                    <th
                      style={{
                        textAlign: locale === 'ar' ? 'right' : 'left',
                        padding: '10px 18px',
                        ...typeScale.label,
                        color: colors.muted,
                        letterSpacing: '0.5px',
                      }}
                    >{t('organization')}</th>
                    <th
                      style={{
                        textAlign: locale === 'ar' ? 'right' : 'left',
                        padding: '10px 18px',
                        ...typeScale.label,
                        color: colors.muted,
                        letterSpacing: '0.5px',
                      }}
                    >{t('proposedChanges')}</th>
                    <th
                      style={{
                        textAlign: locale === 'ar' ? 'right' : 'left',
                        padding: '10px 18px',
                        ...typeScale.label,
                        color: colors.muted,
                        letterSpacing: '0.5px',
                      }}
                    >{t('submitted')}</th>
                    <th
                      style={{
                        textAlign: locale === 'ar' ? 'left' : 'right',
                        padding: '10px 18px',
                        ...typeScale.label,
                        color: colors.muted,
                        letterSpacing: '0.5px',
                      }}
                    >{t('action')}</th>
                  </tr>
                </thead>
                <tbody>
                  {updateReqs.slice(0, 5).map((req) => {
                    const changes = Object.entries(req.payload || {})
                      .filter(([, v]) => v)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(', ');
                    return (
                      <tr key={req.id} style={{ borderBottom: `1px solid ${colors.borderLight}` }}>
                        <td
                          style={{
                            padding: '12px 18px',
                            color: colors.brand[700],
                            fontWeight: 500,
                          }}
                        >
                          {req.orgName || t('unknown')}
                        </td>
                        <td
                          style={{
                            padding: '12px 18px',
                            color: colors.muted,
                            ...typeScale.bodySm,
                            maxWidth: 300,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {changes || '—'}
                        </td>
                        <td
                          style={{ padding: '12px 18px', color: colors.muted, ...typeScale.bodySm }}
                        >
                          {new Date(req.createdAt).toLocaleDateString(locale === 'ar' ? 'ar-SA' : 'en-US')}
                        </td>
                        <td style={{ padding: '12px 18px', textAlign: 'right' }}>
                          <Link
                            href="/organizations"
                            style={{
                              display: 'inline-block',
                              padding: '4px 12px',
                              ...typeScale.caption,
                              fontWeight: 600,
                              background: colors.brand[50],
                              color: colors.brand[700],
                              border: `1px solid ${colors.brand[300]}`,
                              borderRadius: radii.sm,
                              textDecoration: 'none',
                            }}
                          >{t('review')}</Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {(canManageImports || canManageRequests) && (
          <>
            <SectionTitle>{t('catalogOperations')}</SectionTitle>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))',
                gap: 14,
                marginBottom: 32,
              }}
            >
              {canManageImports && (
                <div
                  style={{
                    background: colors.surface,
                    border: `1px solid ${colors.border}`,
                    borderRadius: radii.md,
                    boxShadow: shadows.md,
                    padding: 20,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      marginBottom: 14,
                    }}
                  >
                    <h3 style={{ ...typeScale.h4, color: colors.brand[700], margin: 0 }}>{t('recentCatalogImports')}</h3>
                    <Link
                      href="/catalog-import"
                      style={{
                        ...typeScale.bodySm,
                        color: colors.brand[500],
                        textDecoration: 'none',
                      }}
                    >{t('viewAll')}</Link>
                  </div>
                  {importsError && (
                    <p role="alert" style={{ color: colors.err, ...typeScale.bodySm }}>
                      {importsError}{' '}
                      <button type="button" onClick={() => void loadImports()}>
                        {t('retryImports')}
                      </button>
                    </p>
                  )}
                  {importsLoading && recentImports.length === 0 ? (
                    <p style={{ color: colors.muted }}>{t('loadingImports')}</p>
                  ) : importsError && recentImports.length === 0 ? null : recentImports.length ===
                    0 ? (
                    <p style={{ color: colors.muted }}>{t('noCatalogImports')}</p>
                  ) : (
                    recentImports.map((item) => (
                      <div
                        key={item.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 12,
                          padding: '9px 0',
                          borderTop: `1px solid ${colors.borderLight}`,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontWeight: 600,
                              color: colors.brand[700],
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {item.fileName}
                          </div>
                          <div style={{ ...typeScale.caption, color: colors.muted }}>
                            {formatNumber(item.totalRows, locale)} {t('rows')} · {new Date(item.createdAt).toLocaleDateString(locale === 'ar' ? 'ar-SA' : 'en-US')}
                          </div>
                        </div>
                        <span
                          style={{
                            ...typeScale.caption,
                            color: item.status === 'FAILED' ? colors.err : colors.muted,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {item.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
              {canManageRequests && (
                <div
                  style={{
                    background: colors.surface,
                    border: `1px solid ${colors.border}`,
                    borderRadius: radii.md,
                    boxShadow: shadows.md,
                    padding: 20,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      marginBottom: 14,
                    }}
                  >
                    <h3 style={{ ...typeScale.h4, color: colors.brand[700], margin: 0 }}>{t('pendingCatalogRequests')}</h3>
                    <Link
                      href="/requests"
                      style={{
                        ...typeScale.bodySm,
                        color: colors.brand[500],
                        textDecoration: 'none',
                      }}
                    >{t('reviewAll')}</Link>
                  </div>
                  {requestsError && (
                    <p role="alert" style={{ color: colors.err, ...typeScale.bodySm }}>
                      {requestsError}{' '}
                      <button type="button" onClick={() => void loadRequests()}>
                        {t('retryRequests')}
                      </button>
                    </p>
                  )}
                  {requestsLoading && pendingCatalogRequests.length === 0 ? (
                    <p style={{ color: colors.muted }}>{t('loadingRequests')}</p>
                  ) : requestsError &&
                    pendingCatalogRequests.length === 0 ? null : pendingCatalogRequests.length ===
                    0 ? (
                    <p style={{ color: colors.muted }}>{t('noPendingCatalogRequests')}</p>
                  ) : (
                    pendingCatalogRequests.slice(0, 5).map((request) => (
                      <div
                        key={request.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 12,
                          padding: '9px 0',
                          borderTop: `1px solid ${colors.borderLight}`,
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600, color: colors.brand[700] }}>
                            {request.type}
                          </div>
                          <div style={{ ...typeScale.caption, color: colors.muted }}>
                            Store {request.storeId.slice(0, 8)} ·{' '}
                            {new Date(request.createdAt).toLocaleDateString(locale === 'ar' ? 'ar-SA' : 'en-US')}
                          </div>
                        </div>
                        <span
                          style={{ ...typeScale.caption, color: colors.warn, whiteSpace: 'nowrap' }}
                        >{t('pending')}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {/* Quick Access */}
        <SectionTitle>{t('quickAccess')}</SectionTitle>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))',
            gap: 14,
          }}
        >
          <Link href="/users" style={{ textDecoration: 'none', color: 'inherit' }}>
            <QuickLink
              icon={<IconUsers />}
              title={t('userManagement')}
              desc={t('manageUsersDescription')}
            />
          </Link>
          <Link href="/orders" style={{ textDecoration: 'none', color: 'inherit' }}>
            <QuickLink
              icon={<IconPackage />}
              title={t('orderMonitor')}
              desc={t('trackOrdersDescription')}
            />
          </Link>
          <Link href="/merchants" style={{ textDecoration: 'none', color: 'inherit' }}>
            <QuickLink
              icon={<IconShield />}
              title={t('merchantDirectory')}
              desc={t('browseStoresDescription')}
            />
          </Link>
          <Link href="/verification" style={{ textDecoration: 'none', color: 'inherit' }}>
            <QuickLink
              icon={<IconShield />}
              title={t('verificationQueue')}
              desc={t('reviewApplicationsDescription')}
            />
          </Link>
          <Link href="/kpis" style={{ textDecoration: 'none', color: 'inherit' }}>
            <QuickLink
              icon={<IconBarChart />}
              title={t('kpiDashboard')}
              desc={t('activationDescription')}
            />
          </Link>
          <Link href="/audit" style={{ textDecoration: 'none', color: 'inherit' }}>
            <QuickLink
              icon={<IconClipboard />}
              title={t('auditLog')}
              desc={t('activityTrail')}
            />
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ── Section Title ───────────────────────────────────────── */

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
      <h2 style={{ ...typeScale.h4, color: colors.brand[700], margin: 0 }}>{children}</h2>
      <div style={{ flex: 1, height: 1, background: colors.border }} />
    </div>
  );
}
