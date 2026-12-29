'use client';

import { useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  DEFAULT_LOCALE,
  normalizeLocale,
  getAdminManagementMessage,
  type AdminManagementMessageKey,
} from '@scs/i18n';
import {
  AdminOrg,
  AdminRecord,
  adminRequest,
  PaginatedResult,
  PermissionCatalog,
  RoleInfo,
} from '../lib/api';
import { useRequirePerms } from '../hooks/useRequirePerms';
import { getUser } from '../lib/auth';
import { canAssignAdminRoleToOrg, canRemoveAdminRoleMembership } from '../lib/rbac';
import { useAdminResource } from '../hooks/useAdminTable';
import { ErrorNotice, RecordFields, textValue } from './RecordFields';
import styles from './management.module.css';


function useEntityActionLocale() {
  const pathname = usePathname() || '';
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  const direction = locale === 'ar' ? 'rtl' : 'ltr';
  return {
    locale,
    direction,
    t: (key: AdminManagementMessageKey) => getAdminManagementMessage(locale, key),
  };
}

export function useAdminMutation(onDone: () => void, canRun: () => boolean = () => true) {
  const { t } = useEntityActionLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  async function run(path: string, method: string, body?: unknown, canRunOverride?: () => boolean) {
    if (!(canRunOverride ?? canRun)() || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await adminRequest(path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('entityActionFailed'));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return { run, busy, error };
}

export function UserStatusActions({ record, onDone }: { record: AdminRecord; onDone: () => void }) {
  const { locale, direction, t } = useEntityActionLocale();
  const { hasAccess } = useRequirePerms(['admin:users:write']);
  const action = useAdminMutation(onDone, () => hasAccess);
  if (!hasAccess) return null;
  if (getUser()?.id === record.id) {
    return (
      <div className={styles['actions']} dir={direction} lang={locale}>
        <span role="note">{t('userCurrentAccountDisabled')}</span>
      </div>
    );
  }
  return (
    <div dir={direction} lang={locale}>
      <div className={styles['actions']}>
        {['ACTIVE', 'SUSPENDED', 'INACTIVE']
          .filter((status) => status !== record['status'])
          .map((status) => (
            <button
              key={status}
              type="button"
              disabled={action.busy}
              onClick={() => {
                if (
                  status !== 'ACTIVE' &&
                  !window.confirm(
                    t(status === 'SUSPENDED' ? 'userConfirmSuspend' : 'userConfirmDeactivate'),
                  )
                )
                  return;
                action.run(`admin/users/${record.id}`, 'PATCH', { status });
              }}
            >
              {t(
                status === 'ACTIVE'
                  ? 'userActivate'
                  : status === 'SUSPENDED'
                    ? 'userSuspend'
                    : 'userDeactivate',
              )}
            </button>
          ))}
      </div>
      <ErrorNotice message={action.error} />
    </div>
  );
}

export const userDetailKeys = [
  'id',
  'fullName',
  'email',
  'phone',
  'locale',
  'status',
  'emailVerifiedAt',
  'passwordSetAt',
  'createdAt',
  'updatedAt',
];
export function UserMemberships({ record, onDone }: { record: AdminRecord; onDone: () => void }) {
  const { locale, direction, t } = useEntityActionLocale();
  const { hasAccess } = useRequirePerms(['admin:users:write']);
  const [editing, setEditing] = useState(false);
  const [orgId, setOrgId] = useState('');
  const [roleId, setRoleId] = useState('');
  const roles = useAdminResource<RoleInfo[]>(editing ? 'admin/roles' : null, hasAccess);
  const orgs = useAdminResource<AdminOrg[]>(editing ? 'admin/organizations' : null, hasAccess);
  const permissionCatalog = useAdminResource<PermissionCatalog>(
    hasAccess ? 'admin/permissions' : null,
    hasAccess,
  );
  const assignmentActor = permissionCatalog.data
    ? {
        perms: permissionCatalog.data.actorPermissions,
        roles: permissionCatalog.data.actorRoleKeys,
        isMerchant: permissionCatalog.data.actorIsMerchant,
        orgIds: permissionCatalog.data.actorOrgIds,
      }
    : null;
  const action = useAdminMutation(
    () => {
      setEditing(false);
      onDone();
    },
    () => hasAccess,
  );
  const memberships = Array.isArray(record['organizations'])
    ? (record['organizations'] as AdminRecord[])
    : [];
  return (
    <section dir={direction} lang={locale}>
      <h3>
        {getAdminManagementMessage(locale, 'membershipsTitle', { count: memberships.length })}
      </h3>
      {memberships.map((membership) => (
        <div key={String(membership['orgId'])} className={styles['card']}>
          <RecordFields record={membership} />
          {hasAccess &&
            assignmentActor &&
            canRemoveAdminRoleMembership(
              {
                orgId: String(membership['orgId']),
                roleKey: String(membership['roleKey'] ?? ''),
              },
              assignmentActor,
            ) && (
            <button
              type="button"
              disabled={action.busy}
              onClick={() => {
                if (!hasAccess || action.busy) return;
                if (window.confirm(t('membershipRemoveConfirm')))
                  action.run(`admin/users/${record.id}/roles/${membership['orgId']}`, 'DELETE');
              }}
            >
              {t('removeMembership')}
            </button>
          )}
        </div>
      ))}
      <ErrorNotice message={action.error} />
      {hasAccess && !editing && (
        <button type="button" onClick={() => setEditing(true)}>
          {t('assignRole')}
        </button>
      )}
      {editing && hasAccess && (
        <form
          className={styles['card']}
          onSubmit={(event) => {
            event.preventDefault();
            const selectedRole = roles.data?.find((role) => role.id === roleId);
            if (
              hasAccess &&
              !action.busy &&
              orgId &&
              selectedRole &&
              assignmentActor &&
              canAssignAdminRoleToOrg(selectedRole, assignmentActor, orgId)
            ) {
              action.run(`admin/users/${record.id}/assign-role`, 'POST', { orgId, roleId });
            }
          }}
        >
          <ErrorNotice message={roles.error} retry={roles.reload} />
          <ErrorNotice message={orgs.error} retry={orgs.reload} />
          <ErrorNotice message={permissionCatalog.error} retry={permissionCatalog.reload} />
          <div className={styles['toolbar']}>
            <label>
              {t('organization')}
              <select
                value={orgId}
                required
                disabled={orgs.loading || Boolean(orgs.error)}
                onChange={(e) => {
                  setOrgId(e.target.value);
                  setRoleId('');
                }}
              >
                <option value="">
                  {orgs.loading ? t('loadingOrganizations') : t('selectOrganization')}
                </option>
                {orgs.data?.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name} ({org.type})
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('role')}
              <select
                value={roleId}
                required
                disabled={
                  !orgId ||
                  roles.loading ||
                  Boolean(roles.error) ||
                  permissionCatalog.loading ||
                  Boolean(permissionCatalog.error) ||
                  !assignmentActor
                }
                onChange={(e) => setRoleId(e.target.value)}
              >
                <option value="">{roles.loading ? t('loadingRoles') : t('selectRole')}</option>
                {roles.data?.map((role) => {
                  const assignable = assignmentActor
                    ? canAssignAdminRoleToOrg(role, assignmentActor, orgId)
                    : false;
                  return (
                    <option key={role.id} value={role.id} disabled={!assignable}>
                      {role.key} — {role.name}
                      {assignable ? '' : ` (${t('insufficientPermissions')})`}
                    </option>
                  );
                })}
              </select>
            </label>
          </div>
          {!orgs.loading && !orgs.error && orgs.data?.length === 0 && (
            <p>{t('noOrganizations')}</p>
          )}
          {!roles.loading && !roles.error && roles.data?.length === 0 && (
            <p>{t('noRoles')}</p>
          )}
          {roleId && (
            <p>
              {t('permissions')}:{' '}
              {roles.data?.find((role) => role.id === roleId)?.permissions.join(', ') || t('none')}
            </p>
          )}
          <div className={styles['actions']}>
            <button
              disabled={
                action.busy ||
                orgs.loading ||
                roles.loading ||
                Boolean(orgs.error) ||
                Boolean(roles.error) ||
                !orgId ||
                !roleId
              }
            >
              {t('assign')}
            </button>
            <button type="button" onClick={() => setEditing(false)}>
              {t('cancel')}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

const resolutions = [
  ['disputeFullRefund', 'REFUND_FULL'],
  ['disputePartialRefund50', 'REFUND_PARTIAL_50'],
  ['disputePartialRefund25', 'REFUND_PARTIAL_25'],
  ['disputeNoActionMerchant', 'NO_ACTION_MERCHANT'],
  ['disputeEscalate', 'ESCALATE'],
] as const;
export function DisputeActions({ record, onDone }: { record: AdminRecord; onDone: () => void }) {
  const { locale, direction, t } = useEntityActionLocale();
  const { hasAccess } = useRequirePerms(['support:disputes:resolve']);
  const [resolution, setResolution] = useState('');
  const action = useAdminMutation(onDone, () => hasAccess);
  if (!hasAccess || ['RESOLVED', 'CLOSED'].includes(String(record['status']))) return null;
  return (
    <form
      dir={direction}
      lang={locale}
      className={styles['card']}
      onSubmit={(event) => {
        event.preventDefault();
        if (hasAccess && !action.busy && resolution.trim())
          action.run(`disputes/${record.id}/resolve`, 'PATCH', { resolution: resolution.trim() });
      }}
    >
      <h3>{t('disputeResolve')}</h3>
      <div className={styles['toolbar']}>
        <label>
          {t('decisionTemplate')}
          <select
            onChange={(e) => setResolution(e.target.value)}
            value={resolutions.some(([, code]) => code === resolution) ? resolution : ''}
          >
            <option value="">{t('customDecision')}</option>
            {resolutions.map(([key, value]) => (
              <option key={value} value={value}>
                {t(key)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        {t('resolution')}
        <textarea
          required
          maxLength={5000}
          value={resolution}
          onChange={(e) => setResolution(e.target.value)}
        />
      </label>
      <ErrorNotice message={action.error} />
      <button disabled={action.busy || !resolution.trim()}>{t('submitResolution')}</button>
    </form>
  );
}

export function CategoryEditor({
  record,
  onDone,
  onCancel,
}: {
  record?: AdminRecord;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { locale, direction, t } = useEntityActionLocale();
  const [name, setName] = useState(String(record?.['name'] || ''));
  const [nameAr, setNameAr] = useState(String(record?.['nameAr'] || ''));
  const [parentId, setParentId] = useState(String(record?.['parentId'] || ''));
  const [isActive, setActive] = useState(record?.['isActive'] !== false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const { hasAccess } = useRequirePerms(['catalog:categories:write']);
  const params = new URLSearchParams({
    search,
    limit: '20',
    offset: String(page * 20),
    sortBy: 'name',
    sortDir: 'asc',
    ...(record ? { excludeTreeId: record.id } : {}),
    ...(record?.['storeId'] ? { storeId: String(record['storeId']) } : { scope: 'global' }),
  });
  const parents = useAdminResource<PaginatedResult<AdminRecord>>(
    `admin/categories?${params}`,
    hasAccess,
  );
  const action = useAdminMutation(onDone, () => hasAccess);
  if (!hasAccess) return null;
  const parentOptions = parents.data?.data || [];
  return (
    <form
      dir={direction}
      lang={locale}
      onSubmit={(event) => {
        event.preventDefault();
        if (!hasAccess || action.busy || !name.trim()) return;
        action.run(record ? `categories/${record.id}` : 'categories', record ? 'PATCH' : 'POST', {
          name: name.trim(),
          nameAr: nameAr.trim(),
          parentId: parentId || (record ? null : undefined),
          ...(record ? { isActive } : {}),
        });
      }}
    >
      <div className={styles['toolbar']}>
        <label>
          {t('nameEnglish')}
          <input required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          {t('nameArabic')}
          <input
            dir="rtl"
            maxLength={200}
            value={nameAr}
            onChange={(e) => setNameAr(e.target.value)}
          />
        </label>
        {record && (
          <label>
            {t('active')}
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setActive(e.target.checked)}
            />
          </label>
        )}
      </div>
      <div className={styles['card']}>
        <h3>{t('parentCategory')}</h3>
        <label>
          {t('findParent')}
          <input
            value={search}
            maxLength={200}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder={t('searchEligibleCategories')}
          />
        </label>
        <ErrorNotice message={parents.error} retry={parents.reload} />
        <label>
          {t('parentField')}
          <select value={parentId} onChange={(e) => setParentId(e.target.value)}>
            <option value="">{t('noParentRoot')}</option>
            {parentId && !parentOptions.some((option) => option.id === parentId) && (
              <option value={parentId}>
                {textValue(record?.['parentName'] || parentId)} ({t('selected')})
              </option>
            )}
            {parentOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {textValue(option['name'])} — {textValue(option['path'])}
              </option>
            ))}
          </select>
        </label>
        <div className={styles['toolbar']}>
          <button
            type="button"
            disabled={page === 0 || parents.loading}
            onClick={() => setPage((p) => p - 1)}
          >
            {t('previousParents')}
          </button>
          <span>
            {getAdminManagementMessage(locale, 'pageMatches', {
              page: page + 1,
              count: parents.data?.total ?? 0,
            })}
          </span>
          <button
            type="button"
            disabled={parents.loading || (page + 1) * 20 >= (parents.data?.total ?? 0)}
            onClick={() => setPage((p) => p + 1)}
          >
            {t('moreParents')}
          </button>
        </div>
      </div>
      <ErrorNotice message={action.error} />
      <div className={styles['actions']}>
        <button disabled={action.busy || !name.trim()}>{t('saveCategory')}</button>
        <button type="button" onClick={onCancel}>
          {t('cancel')}
        </button>
      </div>
    </form>
  );
}

export function BrandEditor({
  record,
  onDone,
  onCancel,
}: {
  record?: AdminRecord;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { locale, direction, t } = useEntityActionLocale();
  const [name, setName] = useState(String(record?.['name'] || ''));
  const [nameAr, setNameAr] = useState(String(record?.['nameAr'] || ''));
  const [logoUrl, setLogoUrl] = useState(String(record?.['logoUrl'] || ''));
  const [description, setDescription] = useState(String(record?.['description'] || ''));
  const [isActive, setActive] = useState(record?.['isActive'] !== false);
  const { hasAccess } = useRequirePerms(['catalog:brands:manage']);
  const action = useAdminMutation(onDone, () => hasAccess);
  if (!hasAccess) return null;
  return (
    <form
      dir={direction}
      lang={locale}
      onSubmit={(event) => {
        event.preventDefault();
        if (!hasAccess || action.busy || !name.trim()) return;
        const body: Record<string, unknown> = {
          name: name.trim(),
          nameAr: nameAr.trim() || undefined,
          logoUrl: logoUrl.trim() || undefined,
          description: description.trim() || undefined,
        };
        if (record) body['isActive'] = isActive;
        action.run(record ? `brands/${record.id}` : 'brands', record ? 'PATCH' : 'POST', body);
      }}
    >
      <div className={styles['toolbar']}>
        <label>
          {t('nameEnglish')}
          <input required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          {t('nameArabic')}
          <input
            dir="rtl"
            maxLength={200}
            value={nameAr}
            onChange={(e) => setNameAr(e.target.value)}
          />
        </label>
        {record && (
          <label>
            {t('active')}
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setActive(e.target.checked)}
            />
          </label>
        )}
      </div>
      <label>
        {t('logoUrl')}
        <input
          type="url"
          maxLength={1000}
          value={logoUrl}
          onChange={(e) => setLogoUrl(e.target.value)}
          placeholder="https://..."
        />
      </label>
      <label>
        {t('description')}
        <textarea
          maxLength={2000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      <ErrorNotice message={action.error} />
      <div className={styles['actions']}>
        <button disabled={action.busy || !name.trim()}>{t('saveBrand')}</button>
        <button type="button" onClick={onCancel}>
          {t('cancel')}
        </button>
      </div>
    </form>
  );
}

// ── PHASE 9: Offer governance row actions ──────────────────────

/**
 * Governance actions for merchant offers. Renders context-sensitive buttons
 * based on the offer's current status:
 * - PROPOSED → Approve / Reject
 * - ACTIVE   → Suspend
 * - SUSPENDED → Activate
 */
export function OfferGovernanceActions({
  record,
  onDone,
}: {
  record: AdminRecord;
  onDone: () => void;
}) {
  const { locale, direction, t } = useEntityActionLocale();
  const { hasAccess } = useRequirePerms(['catalog:offers:govern']);
  const action = useAdminMutation(onDone, () => hasAccess);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const status = String(record['status'] || '');

  if (!hasAccess) return null;

  const reviewerId = getUser()?.id || '';

  const approve = () => {
    if (!hasAccess || action.busy) return;
    if (!window.confirm(t('offerApproveConfirm'))) return;
    action.run(`admin/offers/${record.id}/approve`, 'POST', { reviewerId });
  };

  const submitReject = () => {
    if (!hasAccess || action.busy || !reason.trim()) return;
    action.run(`admin/offers/${record.id}/reject`, 'POST', { reviewerId, reason: reason.trim() });
    setRejecting(false);
    setReason('');
  };

  const suspend = () => {
    if (!hasAccess || action.busy) return;
    if (!window.confirm(t('offerSuspendConfirm'))) return;
    action.run(`admin/offers/${record.id}/suspend`, 'POST');
  };

  const activate = () => {
    if (!hasAccess || action.busy) return;
    if (!window.confirm(t('offerActivateConfirm'))) return;
    action.run(`admin/offers/${record.id}/activate`, 'POST');
  };

  return (
    <div dir={direction} lang={locale}>
      <div className={styles['actions']}>
        {status === 'PROPOSED' && (
          <>
            <button type="button" disabled={action.busy} onClick={approve}>
              {t('offerApprove')}
            </button>
            <button type="button" disabled={action.busy} onClick={() => setRejecting(true)}>
              {t('offerReject')}
            </button>
          </>
        )}
        {status === 'ACTIVE' && (
          <button type="button" disabled={action.busy} onClick={suspend}>
            {t('offerSuspend')}
          </button>
        )}
        {status === 'SUSPENDED' && (
          <button type="button" disabled={action.busy} onClick={activate}>
            {t('offerActivate')}
          </button>
        )}
      </div>
      {rejecting && (
        <form
          className={styles['card']}
          onSubmit={(e) => {
            e.preventDefault();
            submitReject();
          }}
        >
          <h3>{t('offerRejectTitle')}</h3>
          <label>
            {t('reason')}
            <textarea
              required
              maxLength={2000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('offerRejectPlaceholder')}
            />
          </label>
          <ErrorNotice message={action.error} />
          <div className={styles['actions']}>
            <button type="submit" disabled={action.busy || !reason.trim()}>
              {t('offerConfirmRejection')}
            </button>
            <button
              type="button"
              onClick={() => {
                setRejecting(false);
                setReason('');
              }}
            >
              {t('cancel')}
            </button>
          </div>
        </form>
      )}
      <ErrorNotice message={action.error} />
    </div>
  );
}
