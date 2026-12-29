'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { DEFAULT_LOCALE, normalizeLocale, adminCreateUserMessages } from '@scs/i18n';
import ManagementPage from '../../components/ManagementPage';
import { CreateUserForm } from '../../components/CreateUserForm';
import { useRequirePerms } from '../../hooks/useRequirePerms';

export default function UsersPage() {
  const pathname = usePathname() || '/';
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  const messages = adminCreateUserMessages[locale];
  const t = (key: keyof typeof messages) => messages[key];
  const { hasAccess: canCreateUser } = useRequirePerms(['admin:users:write']);
  const [creatingUser, setCreatingUser] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <div style={{ padding: '0 32px 48px' }} dir={locale === 'ar' ? 'rtl' : 'ltr'} lang={locale}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 24,
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>{t('usersTitle')}</h1>
          <p style={{ margin: 4, color: '#64748b' }}>
            {t('usersSubtitle')}
          </p>
        </div>
        {ready && canCreateUser && (
          <button
            onClick={() => setCreatingUser(true)}
            style={{
              padding: '8px 16px',
              fontSize: 13,
              fontWeight: 600,
              background: '#1e6178',
              color: '#fff',
              border: 'none',
              borderRadius: 6,
              cursor: 'pointer',
            }}
          >
            {t('createUser')}
          </button>
        )}
      </div>
      {creatingUser && (
        <CreateUserForm
          onCancel={() => setCreatingUser(false)}
          onDone={() => setCreatingUser(false)}
        />
      )}
      <ManagementPage entity="users" />
    </div>
  );
}
