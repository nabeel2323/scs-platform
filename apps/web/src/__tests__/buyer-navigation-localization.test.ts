import { describe, expect, it } from 'vitest';
import { buyerNavigationMessages } from '@scs/i18n';

describe('Buyer navigation localization', () => {
  it('keeps Arabic and English navigation keys aligned', () => {
    expect(Object.keys(buyerNavigationMessages.ar).sort()).toEqual(
      Object.keys(buyerNavigationMessages.en).sort(),
    );
  });

  it('provides Arabic labels and search placeholders', () => {
    expect(buyerNavigationMessages.ar.search).toBe('البحث');
    expect(buyerNavigationMessages.ar.cart).toBe('سلة التسوق');
    expect(buyerNavigationMessages.ar.signIn).toBe('تسجيل الدخول');
    expect(buyerNavigationMessages.ar.searchPlaceholder).toContain('المنتجات');
  });
});
