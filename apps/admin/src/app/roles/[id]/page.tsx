'use client';

/**
 * Role Detail & Permission Management — view and edit role permissions.
 * Route: /roles/[id]
 * Requires admin:users:read to view, admin:roles:write to edit permissions.
 */

import { Suspense, useEffect, useState, useCallback, useRef } from 'react';
import { useParams, usePathname } from 'next/navigation';
import { DEFAULT_LOCALE, getAdminRolesMessage, normalizeLocale } from '@scs/i18n';
import {
  fetchPermissions,
  fetchRoleDetail,
  updateRolePermissions,
  type PermissionCatalog,
  type RoleDetail,
} from '@/lib/api';
import { useRequirePerms } from '@/hooks/useRequirePerms';
import { AdminLoadingSkeleton, AdminErrorState } from '@/components/detail';

function RoleDetailContent({ id }: { id: string }) {
  const pathname = usePathname() || '';
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  const direction = locale === 'ar' ? 'rtl' : 'ltr';
  const t = useCallback((key: Parameters<typeof getAdminRolesMessage>[1]) => getAdminRolesMessage(locale, key), [locale]);
  const { hasAccess: canRead } = useRequirePerms(['admin:users:read']);
  const { hasAccess: canWrite } = useRequirePerms(['admin:roles:write']);
  const [ready, setReady] = useState(false);
  const [role, setRole] = useState<RoleDetail | null>(null);
  const isPlatformRole = ['SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'FINANCE'].includes(role?.key ?? '');
  const [permissionCatalog, setPermissionCatalog] = useState<PermissionCatalog | null>(null);
  const actorPermissions = permissionCatalog?.actorPermissions ?? [];
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const requestVersion = useRef(0);
  const [saving, setSaving] = useState(false);
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);

  useEffect(() => setReady(true), []);

  const load = useCallback(async () => {
    if (!ready || !canRead) return;
    const requestId = ++requestVersion.current;
    setLoading(true);
    setError('');
    try {
      const [data, catalog] = await Promise.all([
        fetchRoleDetail(id),
        fetchPermissions(),
      ]);
      if (requestId === requestVersion.current) {
        setRole(data);
        setPermissionCatalog(catalog);
        setSelectedPerms(data.permissionIds);
      }
    } catch (err) {
      if (requestId === requestVersion.current) {
        setError(err instanceof Error ? err.message : t('loadRoleFailed'));
      }
    } finally {
      if (requestId === requestVersion.current) setLoading(false);
    }
  }, [id, ready, canRead, t]);

  useEffect(() => {
    void load();
    return () => {
      requestVersion.current += 1;
    };
  }, [load]);

  async function handleSave() {
    if (!canWrite) return;
    setSaving(true);
    setActionError('');
    try {
      await updateRolePermissions(id, selectedPerms);
      // Reload the server representation so the display keeps permission keys,
      // while the editor continues to track database permission IDs.
      const refreshed = await fetchRoleDetail(id);
      setRole(refreshed);
      setSelectedPerms(refreshed.permissionIds);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : t('saveFailed'));
    } finally {
      setSaving(false);
    }
  }

  if (!ready) return <AdminLoadingSkeleton kvRows={6} />;
  if (!canRead)
    return <div dir={direction} style={{ padding: 32, color: '#991b1b' }}>{t('accessDenied')}</div>;
  if (loading) return <AdminLoadingSkeleton kvRows={6} />;
  if (error) return <div dir={direction} role="alert" style={{ padding: 32, color: '#991b1b' }}><strong>{t('unableToLoadRole')}</strong><p>{error}</p><button type="button" onClick={load}>{t('retry')}</button></div>;
  if (!role) return null;

  const allPermissions = permissionCatalog?.domains ?? [];

  return (
    <div dir={direction} style={{ padding: '32px 32px 48px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 24,
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>{role.key}</h1>
          <p style={{ margin: 4, color: '#64748b' }}>
            {role.name} • {t('assignedPermissions').replace('{count}', role.permissions.length.toLocaleString(locale))}
          </p>
        </div>
        {canWrite && (
          <button
            disabled={saving || role.key === 'SUPER_ADMIN'}
            onClick={handleSave}
            style={{
              padding: '8px 16px',
              fontSize: 13,
              fontWeight: 600,
              background: '#0f766e',
              color: '#fff',
              border: 'none',
              borderRadius: 6,
              cursor: saving ? 'not-allowed' : 'pointer',
            }}
          >
            {saving ? t('saving') : t('savePermissions')}
          </button>
        )}
      </div>

      {role.key === 'SUPER_ADMIN' && (
        <div
          style={{
            background: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: 8,
            padding: 16,
            marginBottom: 24,
          }}
        >
          <p style={{ margin: 0, fontSize: 13, color: '#991b1b' }}>
            <strong>{t('protectedRole')}</strong> {t('protectedRoleDescription')}
          </p>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          style={{
            color: '#991b1b',
            background: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: 8,
            padding: 12,
            marginBottom: 16,
          }}
        >
          {actionError}
        </div>
      )}

      <div
        style={{
          background: '#fff',
          border: '1px solid #e2e8f0',
          borderRadius: 8,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: 16,
            borderBottom: '1px solid #f1f5f9',
            fontSize: 13,
            fontWeight: 600,
            color: '#475569',
          }}
        >
          {t('permissionAssignments')}
        </div>
        <div style={{ padding: 16 }}>
          {!canWrite ? (
            <p style={{ fontSize: 13, color: '#64748b' }}>
              {t('editDenied')}{' '}
              <code>admin:roles:write</code>.
            </p>
          ) : (
            <>
              <p style={{ fontSize: 12, color: '#94a3b8', marginBottom: 16 }}>
                {t('selectPermissionsHelp')}
              </p>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                  gap: 12,
                }}
              >
                {allPermissions.flatMap((domain) =>
                  domain.permissions.map((permission) => {
                    const checked = selectedPerms.includes(permission.id);
                    return (
                    <label
                      key={permission.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        cursor: 'pointer',
                        fontSize: 13,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...selectedPerms, permission.id]
                            : selectedPerms.filter((p) => p !== permission.id);
                          setSelectedPerms(next);
                        }}
                        disabled={!canWrite || role.key === 'SUPER_ADMIN' || (!checked && (!actorPermissions.includes(permission.key) || (permission.scope === 'PLATFORM' && !isPlatformRole) || (permission.key === 'admin:refunds:approve' && role.key === 'FINANCE')))}
                        style={{ accentColor: '#0f766e' }}
                      />
                      <span style={{ color: '#334155' }}>
                        {permission.key}
                        <small style={{ display: 'block', color: '#94a3b8' }}>
                          {permission.description}
                        </small>
                      </span>
                    </label>
                    );
                  }),
                )}
              </div>
            </>
          )}
          {saving && <p style={{ fontSize: 12, color: '#0f766e', marginTop: 12 }}>{t('saving')}</p>}
          {error && <p style={{ fontSize: 12, color: '#dc2626', marginTop: 12 }}>{error}</p>}
        </div>
      </div>

      <div style={{ marginTop: 24, fontSize: 12, color: '#94a3b8' }}>
        <p>
          <strong>{t('members')}</strong> {t('memberCount').replace('{count}', role.memberCount.toLocaleString(locale))}
        </p>
        <p>{t('roleMembersImpact')}</p>
      </div>
    </div>
  );
}

export default function RoleDetailPage() {
  const params = useParams();
  const id = params['id'] as string;
  return (
    <Suspense fallback={<AdminLoadingSkeleton kvRows={6} />}>
      <RoleDetailContent id={id} />
    </Suspense>
  );
}
