'use client';

/**
 * Role Management List — lists all platform roles with their permission counts.
 * Route: /admin/roles
 * Requires admin:users:read
 */

import { Suspense, useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DEFAULT_LOCALE, getAdminRolesMessage, normalizeLocale } from '@scs/i18n';
import { fetchRoles, type RoleInfo } from '@/lib/api';
import { useRequirePerms } from '@/hooks/useRequirePerms';
import { AdminLoadingSkeleton, AdminErrorState } from '@/components/detail';

function RolesListContent() {
  const pathname = usePathname() || '';
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  const direction = locale === 'ar' ? 'rtl' : 'ltr';
  const t = useCallback((key: Parameters<typeof getAdminRolesMessage>[1]) => getAdminRolesMessage(locale, key), [locale]);
  const { hasAccess } = useRequirePerms(['admin:users:read']);
  const [ready, setReady] = useState(false);
  const [roles, setRoles] = useState<RoleInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestVersion = useRef(0);

  useEffect(() => setReady(true), []);
  const load = useCallback(async () => {
    if (!ready || !hasAccess) return;
    const requestId = ++requestVersion.current;
    setLoading(true);
    setError('');
    try {
      const data = await fetchRoles();
      if (requestId === requestVersion.current) setRoles(data);
    } catch (err) {
      if (requestId === requestVersion.current) {
        setError(err instanceof Error ? err.message : t('loadRolesFailed'));
      }
    } finally {
      if (requestId === requestVersion.current) setLoading(false);
    }
  }, [ready, hasAccess, t]);

  useEffect(() => {
    void load();
    return () => {
      requestVersion.current += 1;
    };
  }, [load]);

  if (!ready) return <AdminLoadingSkeleton kvRows={6} />;
  if (!hasAccess)
    return (
      <div dir={direction} style={{ padding: 32, color: '#991b1b' }}>{t('accessDenied')}</div>
    );
  if (loading) return <AdminLoadingSkeleton kvRows={6} />;
  if (error) return <div dir={direction} role="alert" style={{ padding: 32, color: '#991b1b' }}><strong>{t('unableToLoadRoles')}</strong><p>{error}</p><button type="button" onClick={load}>{t('retry')}</button></div>;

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
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>{t('title')}</h1>
          <p style={{ margin: 4, color: '#64748b' }}>
            {t('subtitle')}
          </p>
        </div>
      </div>

      <table
        style={{
          width: '100%',
          borderCollapse: 'collapse',
          background: '#fff',
          border: '1px solid #e2e8f0',
          borderRadius: 8,
          overflow: 'hidden',
        }}
      >
        <thead>
          <tr style={{ background: '#f8fafc' }}>
            <th
              style={{
                padding: 12,
                textAlign: 'start',
                fontSize: 13,
                fontWeight: 600,
                color: '#475569',
                borderBottom: '1px solid #e2e8f0',
              }}
            >
              Role
            </th>
            <th
              style={{
                padding: 12,
                textAlign: 'start',
                fontSize: 13,
                fontWeight: 600,
                color: '#475569',
                borderBottom: '1px solid #e2e8f0',
              }}
            >
              Permissions
            </th>
            <th
              style={{
                padding: 12,
                textAlign: 'end',
                fontSize: 13,
                fontWeight: 600,
                color: '#475569',
                borderBottom: '1px solid #e2e8f0',
              }}
            >
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {roles.length === 0 ? (
            <tr>
              <td colSpan={3} style={{ padding: 32, textAlign: 'center', color: '#94a3b8' }}>
                {t('noRoles')}
              </td>
            </tr>
          ) : (
            roles.map((role) => (
              <tr key={role.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: 12, fontSize: 13 }}>
                  <Link
                    href={`/${locale}/roles/${role.id}`}
                    style={{ color: '#0f766e', textDecoration: 'none', fontWeight: 600 }}
                  >
                    {role.key}
                  </Link>
                  <br />
                  <span style={{ fontSize: 11, color: '#64748b' }}>{role.name}</span>
                </td>
                <td style={{ padding: 12, fontSize: 13, color: '#64748b' }}>
                  {t('permissionCount').replace('{count}', role.permissions.length.toLocaleString(locale))}
                </td>
                <td style={{ padding: 12, textAlign: 'end' }}>
                  <Link
                    href={`/${locale}/roles/${role.id}`}
                    style={{
                      padding: '6px 12px',
                      fontSize: 13,
                      background: '#f1f5f9',
                      color: '#0f766e',
                      borderRadius: 6,
                      textDecoration: 'none',
                    }}
                  >
                    View
                  </Link>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function RolesPage() {
  return (
    <Suspense fallback={<AdminLoadingSkeleton kvRows={6} />}>
      <RolesListContent />
    </Suspense>
  );
}
