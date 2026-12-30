'use client';

/**
 * M7.3-B.6 — Admin Ship Operations: carrier configuration & recovery.
 *
 * Read-only visibility into per-organization carrier credentials and
 * configurations, plus the platform carrier-recovery queue with a
 * reconciliation trigger for each stuck shipment.
 *
 * Permissions: admin:carrier:read (config visibility),
 *              admin:shipping:recovery (recovery queue + recover action).
 */
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DEFAULT_LOCALE, getAdminShipmentsMessage, normalizeLocale } from '@scs/i18n';
import { useRequirePerms, AccessDenied } from '../../hooks/useRequirePerms';
import { useAdminResource } from '../../hooks/useAdminTable';
import { useAdminMutation } from '../../components/EntityActions';
import { CarrierCredential, CarrierConfiguration, RecoveryQueueRow, LabelRecoveryQueueRow } from '../../lib/shipops';
import { AdminOrg } from '../../lib/api';
import {
  AdminStatusDot,
  AdminDetailSection,
  AdminRelatedTable,
  AdminEmptyState,
  AdminErrorState,
  formatDate,
  type RelatedColumn,
} from '../../components/detail';
import { SkeletonTable } from '@scs/ui-kit';

type ShipMessageKey = Parameters<typeof getAdminShipmentsMessage>[1];

function useCarrierMessages() {
  const pathname = usePathname() || '';
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;

  return {
    locale,
    direction: locale === 'ar' ? 'rtl' : 'ltr',
    t: (key: ShipMessageKey) => getAdminShipmentsMessage(locale, key),
  };
}

type Tone = 'ok' | 'warn' | 'err' | 'info' | 'muted';
function carrierTone(s: string | null | undefined): Tone {
  if (!s) return 'muted';
  if (s === 'SUCCESS') return 'ok';
  if (['FAILED', 'RECOVERY_REQUIRED', 'RECONCILIATION_REQUIRED'].includes(s)) return 'err';
  if (['IN_PROGRESS', 'PENDING', 'UNKNOWN'].includes(s)) return 'warn';
  return 'info';
}

function CarrierConsole() {
  const { locale, direction, t } = useCarrierMessages();
  const routePrefix = `/${locale}`;
  const { hasAccess: canReadCarrier } = useRequirePerms(['admin:carrier:read']);
  const { hasAccess: canRecover } = useRequirePerms(['admin:shipping:recovery']);
  const [ready, setReady] = useState(false);
  const [orgId, setOrgId] = useState('');
  useEffect(() => setReady(true), []);

  const orgs = useAdminResource<AdminOrg[]>(
    ready && canReadCarrier ? 'admin/organizations' : null,
    ready && canReadCarrier,
  );
  const credentials = useAdminResource<{ credentials: CarrierCredential[] }>(
    orgId && canReadCarrier ? `carrier/credentials?orgId=${encodeURIComponent(orgId)}` : null,
    ready && canReadCarrier,
  );
  const configs = useAdminResource<{ configurations: CarrierConfiguration[] }>(
    orgId && canReadCarrier ? `carrier/configurations?orgId=${encodeURIComponent(orgId)}` : null,
    ready && canReadCarrier,
  );
  const queue = useAdminResource<{ queue: RecoveryQueueRow[]; count: number }>(
    canRecover ? 'carrier/recovery/queue?limit=100' : null,
    ready && canRecover,
  );
  const labelQueue = useAdminResource<{ queue: LabelRecoveryQueueRow[]; count: number }>(
    canRecover ? 'carrier/labels/recovery/queue?limit=100' : null,
    ready && canRecover,
  );

  if (!ready)
    return (
      <div dir={direction} style={{ padding: 32 }}>
        <SkeletonTable rows={5} cols={4} />
      </div>
    );
  if (!canReadCarrier && !canRecover) {
    return (
      <div dir={direction} style={{ padding: 32 }}>
        <AccessDenied
          requiredPerms={['admin:carrier:read']}
          missingPerms={['admin:carrier:read', 'admin:shipping:recovery']}
        />
      </div>
    );
  }

  return (
    <div dir={direction} style={{ padding: '0 0 48px' }}>
      <header style={{ padding: '24px 32px', borderBottom: '1px solid #e5eef1' }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: '#0f3340' }}>
          {t('carrierConfigurationRecovery')}
        </h1>
        <p style={{ margin: '6px 0 0', fontSize: 13, color: '#5b6b74' }}>
          {t('carrierPageSubtitle')}
        </p>
      </header>

      <div style={{ padding: '20px 32px', display: 'flex', flexDirection: 'column', gap: 20 }}>
        {canReadCarrier && (
          <AdminDetailSection title={t('organization')}>
            <label
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                fontSize: 12,
                color: '#5b6b74',
                maxWidth: 420,
              }}
            >
              {t('selectOrganization')}
              <select value={orgId} onChange={(e) => setOrgId(e.target.value)} style={field}>
                <option value="">{t('chooseOrganization')}</option>
                {(orgs.data ?? []).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({o.type})
                  </option>
                ))}
              </select>
            </label>
            {orgs.error && (
              <AdminErrorState
                title={t('unableToLoadOrganizations')}
                message={orgs.error}
                onRetry={orgs.reload}
              />
            )}
          </AdminDetailSection>
        )}

        {canReadCarrier && orgId && (
          <>
            <AdminDetailSection
              title={t('carrierCredentials')}
              description={t('credentialsMasked')}
              bare
            >
              {credentials.loading ? (
                <div style={{ padding: 16 }}>
                  <SkeletonTable rows={3} cols={4} />
                </div>
              ) : credentials.error ? (
                <div style={{ padding: 16 }}>
                  <AdminErrorState message={credentials.error} onRetry={credentials.reload} />
                </div>
              ) : (
                <CredentialTable rows={credentials.data?.credentials ?? []} />
              )}
            </AdminDetailSection>

            <AdminDetailSection title={t('carrierConfigurations')} bare>
              {configs.loading ? (
                <div style={{ padding: 16 }}>
                  <SkeletonTable rows={3} cols={5} />
                </div>
              ) : configs.error ? (
                <div style={{ padding: 16 }}>
                  <AdminErrorState message={configs.error} onRetry={configs.reload} />
                </div>
              ) : (
                <ConfigTable rows={configs.data?.configurations ?? []} />
              )}
            </AdminDetailSection>
          </>
        )}

        {canRecover && (
          <AdminDetailSection
            title={t('uncertainLabelRecovery').replace('{count}', new Intl.NumberFormat(locale).format(labelQueue.data?.count ?? 0))}
            description={t('uncertainLabelRecoveryDescription')}
            bare
          >
            {labelQueue.loading ? (
              <div style={{ padding: 16 }}>
                <SkeletonTable rows={3} cols={5} />
              </div>
            ) : labelQueue.error ? (
              <div style={{ padding: 16 }}>
                <AdminErrorState message={labelQueue.error} onRetry={labelQueue.reload} />
              </div>
            ) : (labelQueue.data?.queue.length ?? 0) === 0 ? (
              <div style={{ padding: 16 }}>
                <AdminEmptyState
                  title={t('noUncertainLabels')}
                  description={t('noUncertainLabelsDescription')}
                />
              </div>
            ) : (
              <LabelRecoveryTable
                rows={labelQueue.data?.queue ?? []}
                onResolved={labelQueue.reload}
                canRecover={canRecover}
              />
            )}
          </AdminDetailSection>
        )}

        {canRecover && (
          <AdminDetailSection
            title={t('recoveryQueue').replace('{count}', new Intl.NumberFormat(locale).format(queue.data?.count ?? 0))}
            description={t('recoveryQueueDescription')}
            bare
          >
            {queue.loading ? (
              <div style={{ padding: 16 }}>
                <SkeletonTable rows={4} cols={6} />
              </div>
            ) : queue.error ? (
              <div style={{ padding: 16 }}>
                <AdminErrorState message={queue.error} onRetry={queue.reload} />
              </div>
            ) : (queue.data?.queue.length ?? 0) === 0 ? (
              <div style={{ padding: 16 }}>
                <AdminEmptyState
                  title={t('recoveryQueueClear')}
                  description={t('recoveryQueueClearDescription')}
                />
              </div>
            ) : (
              <RecoveryTable
                rows={queue.data?.queue ?? []}
                onRecovered={queue.reload}
                canRecover={canRecover}
              />
            )}
          </AdminDetailSection>
        )}
      </div>
    </div>
  );
}

function CredentialTable({ rows }: { rows: CarrierCredential[] }) {
  const { t } = useCarrierMessages();
  if (rows.length === 0)
    return (
      <AdminEmptyState
        title="No credentials"
        description="This organization has no carrier credentials configured."
      />
    );
  const cols: RelatedColumn[] = [
    { key: 'providerKey', label: t('provider') },
    { key: 'label', label: t('credentialLabel'), render: (v) => (v ? String(v) : '—') },
    {
      key: 'isActive',
      label: t('active'),
      render: (v) => (
        <AdminStatusDot status={v ? 'ACTIVE' : 'INACTIVE'} color={v ? 'ok' : 'muted'} />
      ),
    },
    { key: 'createdAt', label: t('created'), render: (v) => formatDate(v as string) },
  ];
  return <AdminRelatedTable columns={cols} data={rows as unknown as Record<string, unknown>[]} />;
}

function ConfigTable({ rows }: { rows: CarrierConfiguration[] }) {
  const { t } = useCarrierMessages();
  if (rows.length === 0)
    return (
      <AdminEmptyState
        title="No configurations"
        description="This organization has no carrier routing configurations."
      />
    );
  const cols: RelatedColumn[] = [
    { key: 'providerKey', label: t('provider') },
    {
      key: 'storeId',
      label: t('store'),
      render: (v) =>
        v ? (
          <code style={{ fontSize: 11 }}>{String(v).slice(0, 10)}…</code>
        ) : (
          <span style={{ color: '#5b6b74' }}>{t('allStores')}</span>
        ),
    },
    { key: 'isDefault', label: t('default'), render: (v) => (v ? t('yes') : t('no')) },
    {
      key: 'isActive',
      label: t('active'),
      render: (v) => (
        <AdminStatusDot status={v ? 'ACTIVE' : 'INACTIVE'} color={v ? 'ok' : 'muted'} />
      ),
    },
    {
      key: 'credentialId',
      label: t('credential'),
      render: (v) => (v ? <code style={{ fontSize: 11 }}>{String(v).slice(0, 10)}…</code> : '—'),
    },
  ];
  return <AdminRelatedTable columns={cols} data={rows as unknown as Record<string, unknown>[]} />;
}

function LabelRecoveryTable({
  rows,
  onResolved,
  canRecover,
}: {
  rows: LabelRecoveryQueueRow[];
  onResolved: () => void;
  canRecover: boolean;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12 }}>
      {rows.map((row) => (
        <LabelRecoveryRow key={row.eventId} row={row} onResolved={onResolved} canRecover={canRecover} />
      ))}
    </div>
  );
}

function LabelRecoveryRow({
  row,
  onResolved,
  canRecover,
}: {
  row: LabelRecoveryQueueRow;
  onResolved: () => void;
  canRecover: boolean;
}) {
  const [evidence, setEvidence] = useState('');
  const action = useAdminMutation(onResolved, () => canRecover);
  const { locale, t } = useCarrierMessages();
  return (
    <div style={{ border: '1px solid #ead7bd', borderRadius: 8, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', fontSize: 13 }}>
        <strong>{t('shipment')} <Link href={`${locale}/shipments/${row.shipmentId}`} style={{ color: '#1e6178' }}>{row.shipmentId.slice(0, 10)}…</Link></strong>
        <span>{t('provider')}: {row.providerKey || '—'}</span>
        <span>{t('attempts')}: {row.attempts}</span>
        <span>{t('event')}: <code>{row.eventId.slice(0, 10)}…</code></span>
      </div>
      {row.lastError && <p style={{ margin: 0, fontSize: 12, color: '#8b3b2f' }}>{row.lastError}</p>}
      <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, color: '#5b6b74' }}>
        {t('verificationEvidence')}
        <input
          value={evidence}
          onChange={(event) => setEvidence(event.target.value)}
          placeholder={t('verificationPlaceholder')}
          maxLength={1000}
          style={{ ...field, cursor: 'text' }}
        />
      </label>
      {action.error && <div style={{ color: '#b3372f', fontSize: 12 }}>{action.error}</div>}
      <div>
        <button
          type="button"
          disabled={action.busy || evidence.trim().length < 10}
          style={{ ...btn, opacity: action.busy ? 0.6 : 1 }}
          onClick={() => {
            if (window.confirm(t('confirmLabelRetry'))) {
              action.run(
                `carrier/labels/recovery/${encodeURIComponent(row.eventId)}/authorize-retry`,
                'POST',
                { resolution: 'CONFIRMED_NOT_GENERATED', evidence: evidence.trim() },
              );
            }
          }}
        >
          {t('confirmNotGeneratedRetry')}
        </button>
      </div>
    </div>
  );
}

function RecoveryTable({
  rows,
  onRecovered,
  canRecover,
}: {
  rows: RecoveryQueueRow[];
  onRecovered: () => void;
  canRecover: boolean;
}) {
  const action = useAdminMutation(onRecovered, () => canRecover);
  const cols: RelatedColumn[] = [
    {
      key: 'id',
      label: t('shipment'),
      render: (v) => (
        <Link
          href={`${locale}/shipments/${v}`}
          style={{ fontFamily: 'monospace', fontSize: 12, color: '#1e6178' }}
        >
          {String(v).slice(0, 10)}…
        </Link>
      ),
    },
    { key: 'shippingProviderKey', label: t('provider'), render: (v) => (v ? String(v) : '—') },
    {
      key: 'carrierCreateStatus',
      label: t('create'),
      render: (v) => (
        <AdminStatusDot status={String(v || 'NONE')} color={carrierTone(v as string)} />
      ),
    },
    {
      key: 'carrierCancelStatus',
      label: t('cancel'),
      render: (v) => (
        <AdminStatusDot status={String(v || 'NONE')} color={carrierTone(v as string)} />
      ),
    },
    { key: 'carrierCreateRetries', label: t('retries') },
    { key: 'recoveryStatus', label: t('recovery'), render: (v) => (v ? String(v) : '—') },
    { key: 'nextReconciliationAt', label: t('nextReconciliation'), render: (v) => formatDate(v as string) },
    {
      key: '_action',
      label: t('action'),
      sortable: false,
      render: (_v, row) => (
        <button
          type="button"
          disabled={action.busy}
          style={btn}
          onClick={() => {
            if (window.confirm(t('confirmCarrierRecovery')))
              action.run(
                `carrier/shipments/${encodeURIComponent(String(row['id']))}/recover`,
                'POST',
              );
          }}
        >
          Reconcile
        </button>
      ),
    },
  ];
  const { locale, t } = useCarrierMessages();
  return (
    <div>
      {action.error && (
        <div style={{ padding: '8px 16px', color: '#b3372f', fontSize: 13 }}>{action.error}</div>
      )}
      <AdminRelatedTable columns={cols} data={rows as unknown as Record<string, unknown>[]} />
    </div>
  );
}

const field: React.CSSProperties = {
  padding: '8px 10px',
  border: '1px solid #d9e2e6',
  borderRadius: 6,
  fontSize: 13,
  background: '#fff',
  color: '#0f3340',
  fontFamily: 'inherit',
  cursor: 'pointer',
};
const btn: React.CSSProperties = {
  padding: '6px 12px',
  border: '1px solid #b45309',
  borderRadius: 6,
  background: '#fdf3e7',
  color: '#b45309',
  cursor: 'pointer',
  fontSize: 12,
  fontWeight: 600,
  fontFamily: 'inherit',
};

export default function CarrierPage() {
  return (
    <Suspense
      fallback={
        <div style={{ padding: 32 }}>
          <SkeletonTable rows={5} cols={4} />
        </div>
      }
    >
      <CarrierConsole />
    </Suspense>
  );
}
