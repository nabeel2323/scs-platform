import { describe, expect, it } from 'vitest';
import { buyerHomeMessages } from '@scs/i18n';

describe('Buyer home localization catalog', () => {
  it('keeps Arabic and English message keys aligned', () => {
    expect(Object.keys(buyerHomeMessages.ar).sort()).toEqual(
      Object.keys(buyerHomeMessages.en).sort(),
    );
  });

  it('provides Arabic-first home navigation and actions', () => {
    expect(buyerHomeMessages.ar.pageTitle).toBe('منصة التجارة الذكية');
    expect(buyerHomeMessages.ar.searchProducts).toBe('البحث عن المنتجات');
    expect(buyerHomeMessages.ar.cart).toBe('سلة التسوق');
    expect(buyerHomeMessages.en.pageTitle).toBe('Smart Commerce Platform');
  });
});
