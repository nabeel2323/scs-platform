'use client';

import { useCallback } from 'react';
import { usePathname } from 'next/navigation';
import { DEFAULT_LOCALE, normalizeLocale, getMerchantProductStudioMessage } from '@scs/i18n';

export function useProductStudioMessages() {
  const pathname = usePathname() || '/';
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  return useCallback((key: string) => getMerchantProductStudioMessage(locale, key), [locale]);
}
