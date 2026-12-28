'use client';

import { usePathname, useRouter } from 'next/navigation';
import { DEFAULT_LOCALE, LOCALE_COOKIE_MAX_AGE_SECONDS, LOCALE_COOKIE_NAME, normalizeLocale, stripLocalePrefix, type Locale } from '@scs/i18n';

/** A route-preserving locale control; the selected locale is stored for future visits. */
export function LocaleSwitcher() {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const currentLocale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;

  const changeLocale = (nextLocale: Locale) => {
    document.cookie = LOCALE_COOKIE_NAME + '=' + nextLocale + '; Path=/; Max-Age=' + LOCALE_COOKIE_MAX_AGE_SECONDS + '; SameSite=Lax' + (window.location.protocol === 'https:' ? '; Secure' : '');
    const path = stripLocalePrefix(pathname);
    router.push('/' + nextLocale + (path === '/' ? '' : path) + window.location.search + window.location.hash);
  };

  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'inherit', fontSize: 12 }}>
      <span>{currentLocale === 'ar' ? 'اللغة' : 'Language'}</span>
      <select aria-label={currentLocale === 'ar' ? 'اللغة' : 'Language'} value={currentLocale} onChange={(event) => changeLocale(event.target.value as Locale)} style={{ minHeight: 30, padding: '4px 8px', borderRadius: 6, border: '1px solid currentColor', background: 'transparent', color: 'inherit', font: 'inherit' }}>
        <option value="ar">العربية</option>
        <option value="en">English</option>
      </select>
    </label>
  );
}