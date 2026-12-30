'use client';

/**
 * M7.3-B.6 — Admin Ship Operations: shipment detail console.
 *
 * Full operations surface for a single shipment:
 *   Overview · Timeline · Exceptions & RTS · Carrier & Labels
 *
 * Exposes the already-verified B.4/B.5 backend: exception report/retry,
 * RTS request/approve/reject/complete, LOST atomic resolution, carrier
 * create/cancel and M7.2.3-C recovery — all behind write permissions,
 * with the shipment event timeline as the audit trail.
 */
import { Suspense, useEffect, useState } from 'react';
import { useParams, usePathname } from 'next/navigation';
import { DEFAULT_LOCALE, getAdminShipmentsMessage, normalizeLocale } from '@scs/i18n';
import { useRequirePerms, AccessDenied } from '../../../hooks/useRequirePerms';
import { useAdminResource } from '../../../hooks/useAdminTable';
import { useAdminMutation } from '../../../components/EntityActions';
import {
  ShipDetail,
  EXCEPTION_TYPES,
  RETURN_CONDITIONS,
  type ReturnEligibility,
} from '../../../lib/shipops';
import {
  AdminDetailHeader,
  AdminDetailTabs,
  AdminDetailSection,
  AdminKeyValueGrid,
  AdminStatusBadge,
  AdminStatusDot,
  AdminEntityLink,
  AdminAuditTimeline,
  AdminRelatedTable,
  AdminErrorState,
  AdminEmptyState,
  AdminLoadingSkeleton,
  formatDate,
  type KVItem,
  type RelatedColumn,
} from '../../../components/detail';


type ShipMessageKey = Parameters<typeof getAdminShipmentsMessage>[1];

function useShipmentsMessages() {
  const pathname = usePathname() || '';
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;

  return {
    locale,
    direction: locale === 'ar' ? 'rtl' : 'ltr',
    t: (key: ShipMessageKey) => getAdminShipmentsMessage(locale, key),
  };
}
type Tone = 'ok' | 'warn' | 'err' | 'info' | 'muted';
function statusTone(s: string): Tone {
  if (s === 'DELIVERED') return 'ok';
  if (s === 'CANCELLED') return 'err';
  if (s === 'PREPARING' || s === 'READY_FOR_PICKUP') return 'warn';
  return 'info';
}
function exceptionTone(s: string | null): Tone {
  if (!s) return 'muted';
  if (['RESOLVED', 'CLOSED', 'RTS_COMPLETED'].includes(s)) return 'ok';
  if (s.startsWith('RTS_')) return 'info';
  if (s === 'OPEN' || s === 'RETRY_PENDING') return 'err';
  return 'warn';
}
function carrierTone(s: string | null): Tone {
  if (!s) return 'muted';
  if (s === 'SUCCESS') return 'ok';
  if (['FAILED', 'RECOVERY_REQUIRED', 'RECONCILIATION_REQUIRED'].includes(s)) return 'err';
  if (['IN_PROGRESS', 'PENDING', 'UNKNOWN'].includes(s)) return 'warn';
  return 'info';
}

function ShipmentDetailConsole({ id }: { id: string }) {
  const { locale, direction, t } = useShipmentsMessages();
  const routePrefix = `/${locale}`;
  const { hasAccess: canRead } = useRequirePerms(['fulfillment:shipments:read']);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState('overview');
  useEffect(() => setReady(true), []);

  const detail = useAdminResource<ShipDetail>(
    canRead ? `shipments/${encodeURIComponent(id)}` : null,
    ready && canRead,
  );

  if (!ready)
    return (
      <div dir={direction} style={{ padding: 32 }}>
        <AdminLoadingSkeleton kvRows={6} />
      </div>
    );
  if (!canRead)
    return (
      <div dir={direction} style={{ padding: 32 }}>
        <AccessDenied
          requiredPerms={['fulfillment:shipments:read']}
          missingPerms={['fulfillment:shipments:read']}
        />
      </div>
    );
  if (detail.loading)
    return (
      <div dir={direction} style={{ padding: 32 }}>
        <AdminLoadingSkeleton kvRows={8} />
      </div>
    );
  if (detail.error)
    return (
      <div dir={direction} style={{ padding: 32 }}>
        <AdminErrorState
          title={t('detailLoadError')}
          message={detail.error}
          onRetry={detail.reload}
        />
      </div>
    );
  const d = detail.data;
  if (!d) return null;

  const s = d.shipment as unknown as Record<string, unknown> & { status: string };
  const asStr = (k: string) => (s[k] == null ? null : String(s[k]));
  const exceptionStatus = asStr('exceptionStatus');
  const exceptionType = asStr('exceptionType');
  const isRts = !!exceptionStatus && exceptionStatus.startsWith('RTS_');

  const tabs = [
    { key: 'overview', label: t('overview') },
    { key: 'timeline', label: t('timeline'), count: d.events.length },
    { key: 'exceptions', label: t('exceptionsRts') },
    { key: 'carrier', label: t('carrierLabels'), count: d.labels.length },
  ];

  return (
    <div dir={direction}>
      <AdminDetailHeader
        breadcrumbs={[{ label: t('title'), href: `${routePrefix}/shipments` }]}
        backLabel={t('backToShipments')}
        backHref={`${routePrefix}/shipments`}
        title={`${t('shipment')} ${id.slice(0, 10)}`}
        subtitle={
          <>
            {d.store && (
              <AdminEntityLink
                type="merchant"
                id={d.store.id}
                name={d.store.displayName}
                showIcon
              />
            )}
            <span style={{ color: '#d9e2e6' }}> · </span>
            {exceptionStatus ? (
              <AdminStatusDot status={exceptionStatus} color={exceptionTone(exceptionStatus)} />
            ) : (
              <span>{t('noException')}</span>
            )}
          </>
        }
        status={String(s['status'])}
        entityId={id}
      />

      <AdminDetailTabs tabs={tabs} activeKey={tab} onChange={setTab} />

      <div style={{ padding: '0 32px 48px', display: 'flex', flexDirection: 'column', gap: 20 }}>
        {tab === 'overview' && (
          <AdminDetailSection title={t('shipment')}>
            <AdminKeyValueGrid items={overviewItems(d, t)} />
          </AdminDetailSection>
        )}

        {tab === 'timeline' && (
          <AdminDetailSection
            title={t('statusTimeline')}
            description={t('appendOnlyTimeline')}
          >
            <AdminAuditTimeline
              entries={d.events.map((e) => ({
                id: e.id,
                timestamp: e.createdAt,
                action: e.eventType,
                actor:
                  e.actorUserId ||
                  (e.carrierEventCode ? `carrier:${e.carrierEventCode}` : 'system'),
                actorType: e.actorType,
                detail: e.notes || e.locationText || undefined,
              }))}
            />
          </AdminDetailSection>
        )}

        {tab === 'exceptions' && (
          <>
            <AdminDetailSection title={t('deliveryException')}>
              <AdminKeyValueGrid
                items={[
                  {
                    key: 'exceptionStatus',
                    label: t('state'),
                    value: exceptionStatus ? (
                      <AdminStatusDot
                        status={exceptionStatus}
                        color={exceptionTone(exceptionStatus)}
                      />
                    ) : (
                      <span style={{ color: '#5b6b74' }}>{t('noException')}</span>
                    ),
                  },
                  { key: 'exceptionType', label: t('type'), value: exceptionType || '—' },
                  { key: 'exceptionAt', label: t('raised'), value: formatDate(asStr('exceptionAt')) },
                  { key: 'exceptionNotes', label: t('notes'), value: asStr('exceptionNotes') || '—' },
                  {
                    key: 'attempts',
                    label: t('deliveryAttempts'),
                    value: `${d.shipment.deliveryAttempts} / ${d.shipment.maxDeliveryAttempts}`,
                  },
                ]}
              />
            </AdminDetailSection>
            <ExceptionActionsPanel
              id={id}
              exceptionStatus={exceptionStatus}
              exceptionType={exceptionType}
              onDone={detail.reload}
            />
            <RtsActionsPanel
              id={id}
              exceptionStatus={exceptionStatus}
              exceptionType={exceptionType}
              onDone={detail.reload}
            />
            <ReturnActionsPanel
              id={id}
              exceptionStatus={exceptionStatus}
              exceptionType={exceptionType}
              onDone={detail.reload}
            />
          </>
        )}

        {tab === 'carrier' && (
          <>
            <AdminDetailSection title={t('carrierState')}>
              <AdminKeyValueGrid
                items={[
                  {
                    key: 'provider',
                    label: t('provider'),
                    value: d.shipment.shippingProviderKey || '—',
                  },
                  {
                    key: 'carrierShipmentId',
                    label: t('carrierShipment'),
                    value: d.shipment.carrierShipmentId || '—',
                  },
                  {
                    key: 'carrierTrackingId',
                    label: t('tracking'),
                    value: d.shipment.carrierTrackingId || '—',
                  },
                  {
                    key: 'carrierCreateStatus',
                    label: t('createStatus'),
                    value: (
                      <AdminStatusDot
                        status={d.shipment.carrierCreateStatus || 'NONE'}
                        color={carrierTone(d.shipment.carrierCreateStatus)}
                      />
                    ),
                  },
                  {
                    key: 'carrierCreateRetries',
                    label: t('createRetries'),
                    value: String(d.shipment.carrierCreateRetries),
                  },
                  {
                    key: 'carrierCancelStatus',
                    label: t('cancelStatus'),
                    value: (
                      <AdminStatusDot
                        status={d.shipment.carrierCancelStatus || 'NONE'}
                        color={carrierTone(d.shipment.carrierCancelStatus)}
                      />
                    ),
                  },
                  {
                    key: 'recoveryStatus',
                    label: t('recovery'),
                    value: asStr('recoveryStatus') || '—',
                  },
                  {
                    key: 'carrierStatusMapped',
                    label: t('mappedStatus'),
                    value: d.shipment.carrierStatusMapped || '—',
                  },
                ]}
              />
            </AdminDetailSection>

            <CarrierActionsPanel
              id={id}
              carrierCreateStatus={d.shipment.carrierCreateStatus}
              cancelled={!!d.shipment.cancelledAt}
              recoverable={isRecoverable(d.shipment)}
              onDone={detail.reload}
            />

            <AdminDetailSection title={t('labels')} bare>
              <LabelsTable labels={d.labels} />
            </AdminDetailSection>

            {isRts && (
              <AdminDetailSection title={t('returnToSender')}>
                <p style={{ margin: 0, fontSize: 13, color: '#5b6b74' }}>
                  {t('rtsCycleStatus').replace('{status}', exceptionStatus)} {t('manageFromExceptions')}
                </p>
              </AdminDetailSection>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function overviewItems(d: ShipDetail, t: (key: ShipMessageKey) => string): KVItem[] {
  const s = d.shipment as unknown as Record<string, unknown>;
  return [
    {
      key: 'status',
      label: t('shipmentStatus'),
      value: <AdminStatusBadge status={String(s['status'])} />,
    },
    {
      key: 'order',
      label: t('order'),
      value: d.order ? (
        <AdminEntityLink
          type="order"
          id={d.order.id}
          name={d.order.id.slice(0, 12) + '…'}
          showIcon
        />
      ) : (
        '—'
      ),
    },
    {
      key: 'orderStatus',
      label: t('orderStatus'),
      value: d.order ? <AdminStatusBadge status={d.order.status} /> : '—',
    },
    {
      key: 'store',
      label: t('store'),
      value: d.store ? (
        <AdminEntityLink type="merchant" id={d.store.id} name={d.store.displayName} showIcon />
      ) : (
        '—'
      ),
    },
    { key: 'provider', label: t('provider'), value: String(s['shippingProviderKey'] || '—') },
    {
      key: 'attempts',
      label: t('deliveryAttempts'),
      value: `${d.shipment.deliveryAttempts} / ${d.shipment.maxDeliveryAttempts}`,
    },
    { key: 'pickedUp', label: t('pickedUp'), value: formatDate(d.shipment.pickedUpAt) },
    {
      key: 'outForDelivery',
      label: t('outForDelivery'),
      value: formatDate(d.shipment.outForDeliveryAt),
    },
    { key: 'delivered', label: t('delivered'), value: formatDate(d.shipment.deliveredAt) },
    { key: 'cancelled', label: t('cancelled'), value: formatDate(d.shipment.cancelledAt) },
    { key: 'createdAt', label: t('created'), value: formatDate(d.shipment.createdAt) },
    { key: 'updatedAt', label: t('updated'), value: formatDate(d.shipment.updatedAt) },
  ];
}

function isRecoverable(s: {
  carrierCreateStatus: string | null;
  carrierCancelStatus: string | null;
}): boolean {
  return (
    ['PENDING', 'IN_PROGRESS', 'FAILED', 'RECOVERY_REQUIRED'].includes(
      s.carrierCreateStatus || '',
    ) || ['UNKNOWN', 'RECONCILIATION_REQUIRED'].includes(s.carrierCancelStatus || '')
  );
}

// ── Exception actions (report / retry) ───────────────────────
function ExceptionActionsPanel({
  id,
  exceptionStatus,
  exceptionType,
  onDone,
}: {
  id: string;
  exceptionStatus: string | null;
  exceptionType: string | null;
  onDone: () => void;
}) {
  const { t } = useShipmentsMessages();
  const { hasAccess } = useRequirePerms(['fulfillment:shipments:write']);
  const action = useAdminMutation(onDone, () => hasAccess);
  const [type, setType] = useState(exceptionType || EXCEPTION_TYPES[0]);
  const [notes, setNotes] = useState('');
  if (!hasAccess) return null;
  const canRetry = exceptionStatus === 'OPEN' || exceptionStatus === 'RETRY_PENDING';
  return (
    <AdminDetailSection title={t('exceptionActions')}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <select value={type} onChange={(e) => setType(e.target.value)} style={field}>
            {EXCEPTION_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('optionalNotes')}
            style={{ ...field, minWidth: 240 }}
          />
          <button
            type="button"
            disabled={action.busy}
            style={btn}
            onClick={() =>
              action.run(`shipments/${encodeURIComponent(id)}/exception`, 'POST', {
                exceptionType: type,
                notes: notes.trim() || undefined,
              })
            }
          >
            {t('reportException')}
          </button>
          {canRetry && (
            <button
              type="button"
              disabled={action.busy}
              style={{ ...btn, background: '#1b7a4b', borderColor: '#1b7a4b', color: '#fff' }}
              onClick={() => {
                if (window.confirm(t('confirmRetry')))
                  action.run(`shipments/${encodeURIComponent(id)}/retry`, 'POST');
              }}
            >
              {t('authorizeRetry')}
            </button>
          )}
        </div>
        <ActionError error={action.error} />
      </div>
    </AdminDetailSection>
  );
}

// ── RTS lifecycle actions ────────────────────────────────────
function RtsActionsPanel({
  id,
  exceptionStatus,
  exceptionType,
  onDone,
}: {
  id: string;
  exceptionStatus: string | null;
  exceptionType: string | null;
  onDone: () => void;
}) {
  const { t } = useShipmentsMessages();
  const { hasAccess } = useRequirePerms(['fulfillment:shipments:write']);
  const action = useAdminMutation(onDone, () => hasAccess);
  const [notes, setNotes] = useState('');
  const [rejectNotes, setRejectNotes] = useState('');
  if (!hasAccess) return null;

  const rtsState = exceptionStatus && exceptionStatus.startsWith('RTS_') ? exceptionStatus : null;
  const isLost = exceptionType === 'LOST';

  return (
    <AdminDetailSection title={t('returnToSender')}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {!rtsState && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                isLost ? t('lostJustification') : t('rtsRequestNotes')
              }
              style={{ ...field, minWidth: 260 }}
            />
            <button
              type="button"
              disabled={action.busy || (isLost && !notes.trim())}
              style={{ ...btn, background: '#1d5fa8', borderColor: '#1d5fa8', color: '#fff' }}
              onClick={() =>
                action.run(`shipments/${encodeURIComponent(id)}/rts`, 'POST', {
                  notes: notes.trim() || undefined,
                })
              }
            >
              {isLost ? t('resolveLost') : t('requestRts')}
            </button>
          </div>
        )}

        {rtsState === 'RTS_PENDING' && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: '#5b6b74' }}>
              {t('rtsAwaitingDecision')}
            </span>
            <button
              type="button"
              disabled={action.busy}
              style={{ ...btn, background: '#1b7a4b', borderColor: '#1b7a4b', color: '#fff' }}
              onClick={() => {
                if (window.confirm(t('confirmApproveRts')))
                  action.run(`shipments/${encodeURIComponent(id)}/rts/approve`, 'POST');
              }}
            >
              {t('approveRts')}
            </button>
            <input
              value={rejectNotes}
              onChange={(e) => setRejectNotes(e.target.value)}
              placeholder={t('rejectionReason')}
              style={{ ...field, minWidth: 220 }}
            />
            <button
              type="button"
              disabled={action.busy || !rejectNotes.trim()}
              style={btn}
              onClick={() =>
                action.run(`shipments/${encodeURIComponent(id)}/rts/reject`, 'POST', {
                  notes: rejectNotes.trim(),
                })
              }
            >
              {t('rejectRts')}
            </button>
          </div>
        )}

        {rtsState === 'RTS_IN_PROGRESS' && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: '#5b6b74' }}>
              {t('rtsInTransit')}
            </span>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('completionNotes')}
              style={{ ...field, minWidth: 240 }}
            />
            <button
              type="button"
              disabled={action.busy}
              style={{ ...btn, background: '#1b7a4b', borderColor: '#1b7a4b', color: '#fff' }}
              onClick={() => {
                if (window.confirm(t('confirmRtsComplete')))
                  action.run(`shipments/${encodeURIComponent(id)}/rts/complete`, 'POST', {
                    notes: notes.trim() || undefined,
                  });
              }}
            >
              {t('completeRts')}
            </button>
          </div>
        )}

        {rtsState === 'RTS_COMPLETED' && (
          <p style={{ margin: 0, fontSize: 13, color: '#1b7a4b' }}>
            {t('rtsCompleted')}
          </p>
        )}

        <ActionError error={action.error} />
      </div>
    </AdminDetailSection>
  );
}

// ── M7.3-C: inventory return (record return) actions ─────────
function ReturnActionsPanel({
  id,
  exceptionStatus,
  exceptionType,
  onDone,
}: {
  id: string;
  exceptionStatus: string | null;
  exceptionType: string | null;
  onDone: () => void;
}) {
  const { t } = useShipmentsMessages();
  const { hasAccess } = useRequirePerms(['fulfillment:shipments:return']);
  const eligible = exceptionStatus === 'RTS_COMPLETED' && exceptionType !== 'LOST';
  const elig = useAdminResource<ReturnEligibility>(
    hasAccess && eligible ? `shipments/${encodeURIComponent(id)}/return-eligibility` : null,
    hasAccess && eligible,
  );
  const action = useAdminMutation(onDone, () => hasAccess && eligible);
  const [qtys, setQtys] = useState<Record<string, number>>({});
  const [conds, setConds] = useState<Record<string, string>>({});

  if (!hasAccess || !eligible) return null;

  const e = elig.data;
  const active = e && e.eligible ? e.lines.filter((l) => l.remainingQuantity > 0) : [];

  const submit = () => {
    const lines = active
      .map((ln) => ({
        orderItemId: ln.orderItemId,
        quantity: Number(qtys[ln.orderItemId] ?? ln.remainingQuantity) || 0,
        condition: conds[ln.orderItemId] ?? 'GOOD',
      }))
      .filter((l) => l.quantity >= 1);
    if (lines.length === 0) return;
    action.run(`shipments/${encodeURIComponent(id)}/return`, 'POST', { lines });
  };

  return (
    <AdminDetailSection title={t('inventoryReturn')}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {elig.loading && (
          <span style={{ fontSize: 13, color: '#5b6b74' }}>{t('loadingEligibleLines')}</span>
        )}
        {elig.error && <ActionError error={elig.error} />}
        {e && !e.eligible && (
          <span style={{ fontSize: 13, color: '#5b6b74' }}>
            {t('notEligibleReturn')}
          </span>
        )}
        {e && e.eligible && active.length === 0 && (
          <span style={{ fontSize: 13, color: '#5b6b74' }}>
            {t('allUnitsReturned')}
          </span>
        )}
        {e && e.eligible && active.length > 0 && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#f7fafb', textAlign: 'left' }}>
                  {[
                    t('item'),
                    t('reserved'),
                    t('returned'),
                    t('remaining'),
                    t('quantity'),
                    t('condition'),
                    t('warehouse'),
                  ].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: '6px 8px',
                        fontWeight: 600,
                        color: '#0f3340',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {active.map((ln) => (
                  <tr key={ln.orderItemId} style={{ borderTop: '1px solid #eef3f5' }}>
                    <td style={{ padding: '6px 8px' }}>{ln.title || ln.sku}</td>
                    <td style={{ padding: '6px 8px' }}>{ln.reservedQuantity}</td>
                    <td style={{ padding: '6px 8px' }}>{ln.returnedQuantity}</td>
                    <td style={{ padding: '6px 8px' }}>{ln.remainingQuantity}</td>
                    <td style={{ padding: '6px 8px' }}>
                      <input
                        type="number"
                        min={0}
                        max={ln.remainingQuantity}
                        value={qtys[ln.orderItemId] ?? ln.remainingQuantity}
                        onChange={(ev) =>
                          setQtys((p) => ({
                            ...p,
                            [ln.orderItemId]: Math.max(
                              0,
                              Math.min(ln.remainingQuantity, Number(ev.target.value) || 0),
                            ),
                          }))
                        }
                        style={{ ...field, width: 72 }}
                      />
                    </td>
                    <td style={{ padding: '6px 8px' }}>
                      <select
                        value={conds[ln.orderItemId] ?? 'GOOD'}
                        onChange={(ev) =>
                          setConds((p) => ({ ...p, [ln.orderItemId]: ev.target.value }))
                        }
                        style={field}
                      >
                        {RETURN_CONDITIONS.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td style={{ padding: '6px 8px' }}>
                      <span style={{ color: '#8a97a0' }}>
                        {ln.warehouseId ? ln.warehouseId.slice(0, 8) : '—'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ marginTop: 12 }}>
              <button
                type="button"
                disabled={action.busy}
                style={{ ...btn, background: '#1b7a4b', borderColor: '#1b7a4b', color: '#fff' }}
                onClick={submit}
              >
                {t('submitReturn')}
              </button>
            </div>
          </div>
        )}
        <ActionError error={action.error} />
      </div>
    </AdminDetailSection>
  );
}

// ── Carrier create / cancel / recover actions ──────────────────
function CarrierActionsPanel({
  id,
  carrierCreateStatus,
  cancelled,
  recoverable,
  onDone,
}: {
  id: string;
  carrierCreateStatus: string | null;
  cancelled: boolean;
  recoverable: boolean;
  onDone: () => void;
}) {
  const { t } = useShipmentsMessages();
  const { hasAccess: canWrite } = useRequirePerms(['fulfillment:shipments:write']);
  const { hasAccess: canRecover } = useRequirePerms(['admin:shipping:recovery']);
  const action = useAdminMutation(onDone, () => canWrite || canRecover);
  const [reason, setReason] = useState('');
  if (!canWrite && !canRecover) return null;

  return (
    <AdminDetailSection title={t('carrierOperations')}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          {canWrite && carrierCreateStatus !== 'SUCCESS' && !cancelled && (
            <button
              type="button"
              disabled={action.busy}
              style={{ ...btn, background: '#1d5fa8', borderColor: '#1d5fa8', color: '#fff' }}
              onClick={() =>
                action.run(
                  `shipments/${encodeURIComponent(id)}/create`,
                  'POST',
                  undefined,
                  () => canWrite,
                )
              }
            >
              {t('queueCarrierCreate')}
            </button>
          )}
          {canWrite && !cancelled && (
            <>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t('cancellationReason')}
                style={{ ...field, minWidth: 200 }}
              />
              <button
                type="button"
                disabled={action.busy}
                style={btn}
                onClick={() =>
                  action.run(
                    `shipments/${encodeURIComponent(id)}/cancel`,
                    'POST',
                    { reason: reason.trim() || t('cancelledByAdmin') },
                    () => canWrite,
                  )
                }
              >
                {t('cancelShipment')}
              </button>
            </>
          )}
          {canRecover && recoverable && (
            <button
              type="button"
              disabled={action.busy}
              style={{ ...btn, background: '#b45309', borderColor: '#b45309', color: '#fff' }}
              onClick={() => {
                if (canRecover && window.confirm(t('confirmCarrierRecovery')))
                  action.run(
                    `carrier/shipments/${encodeURIComponent(id)}/recover`,
                    'POST',
                    undefined,
                    () => canRecover,
                  );
              }}
            >
              {t('reconcileRecover')}
            </button>
          )}
        </div>
        {cancelled && (
          <p style={{ margin: 0, fontSize: 13, color: '#b3372f' }}>
            {t('shipmentCancelled')}
          </p>
        )}
        <ActionError error={action.error} />
      </div>
    </AdminDetailSection>
  );
}

function LabelsTable({ labels }: { labels: ShipDetail['labels'] }) {
  const { t } = useShipmentsMessages();
  if (labels.length === 0)
    return (
      <div style={{ padding: 16 }}>
        <AdminEmptyState
          title={t('noLabels')}
          description={t('noCarrierLabels')}
        />
      </div>
    );
  const cols: RelatedColumn[] = [
    { key: 'labelNumber', label: t('labelNumber'), render: (v) => (v ? String(v) : '—') },
    { key: 'labelType', label: t('type'), render: (v) => (v ? String(v) : '—') },
    { key: 'mimeType', label: t('mime'), render: (v) => (v ? String(v) : '—') },
    {
      key: 'trackingUrl',
      label: t('tracking'),
      render: (v, row) =>
        row['isVoid'] ? (
          <span style={{ color: '#b3372f' }}>{t('void')}</span>
        ) : v ? (
          <a href={String(v)} target="_blank" rel="noreferrer" style={{ color: '#1e6178' }}>
            {t('openTracking')}
          </a>
        ) : (
          '—'
        ),
    },
    {
      key: 'storageKey',
      label: t('storageKey'),
      render: (v) => (v ? <code style={{ fontSize: 11 }}>{String(v)}</code> : '—'),
    },
    { key: 'createdAt', label: t('created'), render: (v) => formatDate(v as string) },
  ];
  return <AdminRelatedTable columns={cols} data={labels as unknown as Record<string, unknown>[]} />;
}

function ActionError({ error }: { error: string }) {
  if (!error) return null;
  return (
    <div
      style={{
        padding: '8px 12px',
        background: '#fbeeec',
        color: '#b3372f',
        borderRadius: 6,
        fontSize: 13,
      }}
      role="alert"
    >
      {error}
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
};
const btn: React.CSSProperties = {
  padding: '8px 14px',
  border: '1px solid #d9e2e6',
  borderRadius: 6,
  background: '#fff',
  color: '#0f3340',
  cursor: 'pointer',
  fontSize: 13,
  fontWeight: 600,
  fontFamily: 'inherit',
};

export default function ShipmentDetailPage() {
  const params = useParams();
  const id = params['id'] as string;
  return (
    <Suspense
      fallback={
        <div style={{ padding: 32 }}>
          <AdminLoadingSkeleton kvRows={6} />
        </div>
      }
    >
      <ShipmentDetailConsole id={id} />
    </Suspense>
  );
}
