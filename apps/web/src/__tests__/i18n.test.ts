import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCALE,
  commonMessages,
  formatCurrency,
  formatDate,
  formatNumber,
  getCommonMessage,
  getDirection,
  isLocale,
  isolateBidi,
  normalizeLocale,
  resolveLocale,
  resolveLocalizedText,
  stripLocalePrefix,
} from '@scs/i18n';

describe('@scs/i18n shared localization contracts', () => {
  it('uses Arabic by default, prioritizes explicit and saved locales, and ignores browser locale', () => {
    expect(DEFAULT_LOCALE).toBe('ar');
    expect(resolveLocale({ explicitLocale: 'ar-SA', savedLocale: 'en' })).toBe('ar');
    expect(resolveLocale({ savedLocale: 'en-US', acceptLanguage: 'ar,en;q=0.8' })).toBe('en');
    expect(
      resolveLocale({ acceptLanguage: 'fr-FR;q=1,en-US;q=0.8,ar;q=0.7' }),
    ).toBe('ar');
    expect(resolveLocale({ acceptLanguage: 'en-US,en;q=0.9' })).toBe('ar');
    expect(resolveLocale({ acceptLanguage: 'fr-FR' })).toBe('ar');
  });

  it('normalizes supported BCP-47 tags and rejects unsupported locales', () => {
    expect(normalizeLocale('EN-us')).toBe('en');
    expect(normalizeLocale('ar_EG')).toBe('ar');
    expect(normalizeLocale('fr-FR')).toBeNull();
    expect(normalizeLocale(null)).toBeNull();
    expect(isLocale('ar')).toBe(true);
    expect(isLocale('ar-SA')).toBe(false);
  });

  it('maps Arabic to RTL and English to LTR', () => {
    expect(getDirection('ar')).toBe('rtl');
    expect(getDirection('en')).toBe('ltr');
  });

  it('resolves bilingual values and explicitly reports fallback', () => {
    expect(resolveLocalizedText('ar', { ar: 'حاسوب', en: 'Laptop' })).toEqual({
      value: 'حاسوب',
      sourceLocale: 'ar',
      fallbackUsed: false,
    });
    expect(resolveLocalizedText('ar', { ar: null, en: 'Laptop' })).toEqual({
      value: 'Laptop',
      sourceLocale: 'en',
      fallbackUsed: true,
    });
    expect(resolveLocalizedText('en', { ar: 'حاسوب' })).toEqual({
      value: 'حاسوب',
      sourceLocale: 'ar',
      fallbackUsed: true,
    });
    expect(resolveLocalizedText('ar', {})).toBeNull();
  });

  it('keeps shared Arabic and English terminology key-aligned', () => {
    expect(Object.keys(commonMessages.ar).sort()).toEqual(
      Object.keys(commonMessages.en).sort(),
    );
    expect(getCommonMessage('ar', 'save')).toBe('حفظ');
    expect(getCommonMessage('en', 'save')).toBe('Save');
  });

  it('formats currency, dates and Arabic digits using explicit locale options', () => {
    expect(formatCurrency(12.5, 'en', 'USD')).toContain('$');
    expect(formatNumber(1234.5, 'ar', { numberingSystem: 'arab' })).toContain('١');
    const instant = '2026-01-02T00:00:00.000Z';
    const dateOptions = { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' } as const;
    expect(formatDate(instant, 'ar', dateOptions)).not.toBe(
      formatDate(instant, 'en', dateOptions),
    );
  });

  it('isolates LTR identifiers and strips locale prefixes for legacy route checks', () => {
    expect(isolateBidi('SKU-123')).toBe('\u2068SKU-123\u2069');
    expect(isolateBidi('')).toBe('');
    expect(stripLocalePrefix('/ar/merchant/catalog')).toBe('/merchant/catalog');
    expect(stripLocalePrefix('/en')).toBe('/');
    expect(stripLocalePrefix('/merchant/catalog')).toBe('/merchant/catalog');
  });
});
