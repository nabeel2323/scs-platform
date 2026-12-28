import { describe, expect, it } from 'vitest';
import { DEFAULT_LOCALE, getDirection, resolveLocale } from '@scs/i18n';

describe('Arabic-first locale resolution', () => {
  it('defaults new visitors to Arabic even when the browser prefers English', () => {
    expect(resolveLocale({ acceptLanguage: 'en-US,en;q=0.9' })).toBe('ar');
    expect(resolveLocale()).toBe(DEFAULT_LOCALE);
  });

  it('preserves an explicit saved locale when no URL locale is present', () => {
    expect(resolveLocale({ savedLocale: 'en', acceptLanguage: 'ar-SA,ar;q=0.9' })).toBe('en');
    expect(resolveLocale({ savedLocale: 'ar', acceptLanguage: 'en-US' })).toBe('ar');
  });

  it('gives the explicit URL locale precedence over a saved preference', () => {
    expect(resolveLocale({ explicitLocale: 'ar', savedLocale: 'en' })).toBe('ar');
    expect(resolveLocale({ explicitLocale: 'en', savedLocale: 'ar' })).toBe('en');
  });

  it('keeps the document direction aligned with the selected locale', () => {
    expect(getDirection('ar')).toBe('rtl');
    expect(getDirection('en')).toBe('ltr');
  });
});
