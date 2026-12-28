import { describe, expect, it } from 'vitest';
import { merchantDashboardMessages } from '@scs/i18n';

describe('Merchant dashboard localization catalog', () => {
  it('keeps Arabic and English dashboard and card keys aligned', () => {
    expect(Object.keys(merchantDashboardMessages.ar).sort()).toEqual(
      Object.keys(merchantDashboardMessages.en).sort(),
    );
    expect(Object.keys(merchantDashboardMessages.ar.cards).sort()).toEqual(
      Object.keys(merchantDashboardMessages.en.cards).sort(),
    );
  });

  it('provides Arabic dashboard, store-management and order-alert copy', () => {
    expect(merchantDashboardMessages.ar.dashboardTitle).toBe('لوحة تحكم التاجر');
    expect(merchantDashboardMessages.ar.cards.catalog).toBe('الكتالوج');
    expect(merchantDashboardMessages.ar.cards.orders).toBe('الطلبات');
    expect(merchantDashboardMessages.ar.newOrderReceived).toBe('تم استلام طلب جديد');
    expect(merchantDashboardMessages.en.dashboardTitle).toBe('Merchant Dashboard');
  });
});
