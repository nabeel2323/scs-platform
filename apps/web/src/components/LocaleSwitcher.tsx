'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE_MAX_AGE_SECONDS,
  LOCALE_COOKIE_NAME,
  normalizeLocale,
  stripLocalePrefix,
  type Locale,
} from '@scs/i18n';
import { updateProfile } from '../lib/buyer-api';
import { isAuthenticated } from '../lib/auth';

/** Persist the locale to the signed-in profile, or to a guest cookie. */
export function LocaleSwitcher() {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const [currentLocale, setCurrentLocale] = useState<Locale>(DEFAULT_LOCALE);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const saved = document.cookie
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(LOCALE_COOKIE_NAME + '='))
      ?.slice(LOCALE_COOKIE_NAME.length + 1);
    const locale = normalizeLocale(saved) ?? normalizeLocale(pathname.split('/')[1]);
    if (locale) setCurrentLocale(locale);
  }, [pathname]);

  const changeLocale = async (nextLocale: Locale) => {
    if (saving || nextLocale === currentLocale) return;
    setSaving(true);
    setError(null);

    try {
      if (isAuthenticated()) {
        await updateProfile({ locale: nextLocale });
      }

      document.cookie =
        LOCALE_COOKIE_NAME +
        '=' +
        nextLocale +
        '; Path=/; Max-Age=' +
        LOCALE_COOKIE_MAX_AGE_SECONDS +
        '; SameSite=Lax' +
        (window.location.protocol === 'https:' ? '; Secure' : '');
      setCurrentLocale(nextLocale);

      const path = stripLocalePrefix(pathname);
      router.push(
        '/' +
          nextLocale +
          (path === '/' ? '' : path) +
          window.location.search +
          window.location.hash,
      );
    } catch {
      setError(
        currentLocale === 'ar'
          ? 'تعذر حفظ تفضيل اللغة. حاول مرة أخرى.'
          : 'Could not save your language preference. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'inherit', fontSize: 12 }}>
      <span>{currentLocale === 'ar' ? 'اللغة' : 'Language'}</span>
      <select
        aria-label={currentLocale === 'ar' ? 'اللغة' : 'Language'}
        value={currentLocale}
        disabled={saving}
        onChange={(event) => void changeLocale(event.target.value as Locale)}
        style={{ minHeight: 30, padding: '4px 8px', borderRadius: 6, border: '1px solid currentColor', background: 'transparent', color: 'inherit', font: 'inherit' }}
      >
        <option value="ar">العربية</option>
        <option value="en">English</option>
      </select>
      {error ? <span role="alert">{error}</span> : null}
    </label>
  );
}
