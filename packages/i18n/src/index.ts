export const SUPPORTED_LOCALES = ['ar', 'en'] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];
export type TextDirection = 'rtl' | 'ltr';

export const DEFAULT_LOCALE: Locale = 'ar';
export const LOCALE_COOKIE_NAME = 'scs_locale';
export const LOCALE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export function normalizeLocale(value: unknown): Locale | null {
  if (typeof value !== 'string') return null;

  const base = value.trim().toLowerCase().split(/[-_]/, 1)[0];
  return base === 'ar' || base === 'en' ? base : null;
}

export function isLocale(value: unknown): value is Locale {
  return value === 'ar' || value === 'en';
}

export function getDirection(locale: Locale): TextDirection {
  return locale === 'ar' ? 'rtl' : 'ltr';
}

/**
 * Resolve the active locale without guessing from the browser's UI language.
 * Explicit URL locale > saved account/guest preference > Arabic default.
 *
 * acceptLanguage remains accepted for backwards compatibility but is
 * intentionally ignored: new visitors must start in Arabic unless they
 * explicitly select or already saved another locale.
 */
export function resolveLocale(input: {
  explicitLocale?: unknown;
  savedLocale?: unknown;
  acceptLanguage?: string | null;
} = {}): Locale {
  const explicit = normalizeLocale(input.explicitLocale);
  if (explicit) return explicit;

  const saved = normalizeLocale(input.savedLocale);
  if (saved) return saved;

  return DEFAULT_LOCALE;
}

export interface LocalizedText {
  value: string;
  sourceLocale: Locale;
  fallbackUsed: boolean;
}

/** Resolve existing bilingual fields without mutating canonical product data. */
export function resolveLocalizedText(
  locale: Locale,
  values: { ar?: string | null; en?: string | null },
): LocalizedText | null {
  const preferred = locale === 'ar' ? values.ar : values.en;
  const fallback = locale === 'ar' ? values.en : values.ar;

  if (typeof preferred === 'string' && preferred.trim()) {
    return { value: preferred, sourceLocale: locale, fallbackUsed: false };
  }

  const fallbackLocale: Locale = locale === 'ar' ? 'en' : 'ar';
  if (typeof fallback === 'string' && fallback.trim()) {
    return { value: fallback, sourceLocale: fallbackLocale, fallbackUsed: true };
  }

  return null;
}

/** Strip a supported locale prefix before applying legacy route/permission checks. */
export function stripLocalePrefix(pathname: string): string {
  const segments = pathname.split('/');
  if (segments.length > 1 && normalizeLocale(segments[1]) !== null) {
    const remainder = segments.slice(2).join('/');
    return remainder ? `/${remainder}` : '/';
  }

  return pathname || '/';
}

export interface CommonMessages {
  language: string;
  arabic: string;
  english: string;
  save: string;
  cancel: string;
  close: string;
  loading: string;
  search: string;
  back: string;
  next: string;
  previous: string;
  required: string;
  optional: string;
  error: string;
  retry: string;
  yes: string;
  no: string;
  emptyState: string;
  languagePreferenceSaved: string;
}

export const commonMessages = {
  ar: {
    language: 'اللغة',
    arabic: 'العربية',
    english: 'الإنجليزية',
    save: 'حفظ',
    cancel: 'إلغاء',
    close: 'إغلاق',
    loading: 'جارٍ التحميل…',
    search: 'بحث',
    back: 'رجوع',
    next: 'التالي',
    previous: 'السابق',
    required: 'مطلوب',
    optional: 'اختياري',
    error: 'حدث خطأ',
    retry: 'إعادة المحاولة',
    yes: 'نعم',
    no: 'لا',
    emptyState: 'لا توجد بيانات لعرضها',
    languagePreferenceSaved: 'تم حفظ تفضيل اللغة',
  },
  en: {
    language: 'Language',
    arabic: 'Arabic',
    english: 'English',
    save: 'Save',
    cancel: 'Cancel',
    close: 'Close',
    loading: 'Loading…',
    search: 'Search',
    back: 'Back',
    next: 'Next',
    previous: 'Previous',
    required: 'Required',
    optional: 'Optional',
    error: 'Something went wrong',
    retry: 'Retry',
    yes: 'Yes',
    no: 'No',
    emptyState: 'There is no data to display',
    languagePreferenceSaved: 'Language preference saved',
  },
} satisfies Record<Locale, CommonMessages>;

export type CommonMessageKey = keyof CommonMessages;

export function getCommonMessage(locale: Locale, key: CommonMessageKey): string {
  return commonMessages[locale][key];
}

export function formatNumber(
  value: number,
  locale: Locale,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(locale, options).format(value);
}

/** Amount is major units; currency must be an explicit ISO 4217 code. */
export function formatCurrency(
  value: number,
  locale: Locale,
  currency: string,
  options?: Omit<Intl.NumberFormatOptions, 'style' | 'currency'>,
): string {
  return new Intl.NumberFormat(locale, {
    ...options,
    style: 'currency',
    currency: currency.toUpperCase(),
  }).format(value);
}

export function formatDate(
  value: Date | string | number,
  locale: Locale,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError('Cannot format an invalid date');
  }

  return new Intl.DateTimeFormat(locale, options).format(date);
}

/** Isolate LTR identifiers embedded in RTL text using Unicode FSI/PDI. */
export function isolateBidi(value: string): string {
  return value.length === 0 ? value : `\u2068${value}\u2069`;
}


export * from './app-messages';


export * from './buyer-navigation-messages';

export * from './admin-navigation-messages';

export * from './merchant-dashboard-messages';

export * from './merchant-offers-messages';

export { merchantProductStudioMessages, getMerchantProductStudioMessage } from './merchant-product-studio-messages';

export * from './admin-management-messages';
export * from './admin-product-form-messages';
export type { MerchantProductStudioMessageKey } from './merchant-product-studio-messages';

export * from './admin-dashboard-messages';

export * from './admin-create-user-messages';

export * from './admin-product-types-messages';

export { getAdminProductTypeBuilderMessage, adminProductTypeBuilderMessages } from './admin-product-type-builder-messages';
export type { AdminProductTypeBuilderMessageKey } from './admin-product-type-builder-messages';

export { adminAnalyticsMessages, getAdminAnalyticsMessage } from './admin-analytics-messages';
export type { AdminAnalyticsMessageKey } from './admin-analytics-messages';

export { adminFinancialMessages, getAdminFinancialMessage } from './admin-financial-messages';
export type { AdminFinancialMessageKey } from './admin-financial-messages';

export { adminReturnsMessages, getAdminReturnsMessage, getAdminReturnStatusMessage } from './admin-returns-messages';
export type { AdminReturnsMessageKey, AdminReturnStatus } from './admin-returns-messages';

export { adminRolesMessages, getAdminRolesMessage } from './admin-roles-messages';
export type { AdminRolesMessageKey } from './admin-roles-messages';

export { adminShipmentsMessages, getAdminShipmentsMessage } from './admin-shipments-messages';
export type { AdminShipmentsMessageKey } from './admin-shipments-messages';
