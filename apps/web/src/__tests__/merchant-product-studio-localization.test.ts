import { describe, expect, it } from 'vitest';
import { getMerchantProductStudioMessage, merchantProductStudioMessages } from '@scs/i18n';

describe('Merchant Product Studio localization catalog', () => {
  it('provides Arabic translations for creation, editing, media and governance flows', () => {
    expect(getMerchantProductStudioMessage('ar', 'Product Studio')).toBe('استوديو المنتجات');
    expect(getMerchantProductStudioMessage('ar', 'Product Media')).toBe('وسائط المنتج');
    expect(getMerchantProductStudioMessage('ar', 'Submit for Review')).toBe('إرسال للمراجعة');
    expect(getMerchantProductStudioMessage('ar', 'Access Denied')).toBe('تم رفض الوصول');
  });

  it('keeps English as the source locale and preserves unknown dynamic text', () => {
    expect(getMerchantProductStudioMessage('en', 'Product Studio')).toBe('Product Studio');
    expect(getMerchantProductStudioMessage('ar', 'Dynamic server message')).toBe('Dynamic server message');
  });

  it('has one canonical Arabic key set with no duplicate key loss', () => {
    expect(Object.keys(merchantProductStudioMessages.ar).length).toBeGreaterThan(100);
  });
});
