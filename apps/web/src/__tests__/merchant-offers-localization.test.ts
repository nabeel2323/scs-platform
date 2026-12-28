import { describe, expect, it } from 'vitest';
import { merchantOffersMessages, normalizeLocale } from '@scs/i18n';

describe('Merchant offers localization catalog', () => {
  it('keeps Arabic and English message structures aligned', () => {
    expect(Object.keys(merchantOffersMessages.ar).sort()).toEqual(Object.keys(merchantOffersMessages.en).sort());
    expect(Object.keys(merchantOffersMessages.ar.statuses).sort()).toEqual(Object.keys(merchantOffersMessages.en.statuses).sort());
    expect(Object.keys(merchantOffersMessages.ar.tableHeaders).sort()).toEqual(Object.keys(merchantOffersMessages.en.tableHeaders).sort());
    expect(Object.keys(merchantOffersMessages.ar.metrics).sort()).toEqual(Object.keys(merchantOffersMessages.en.metrics).sort());
  });

  it('provides Arabic offers, statuses, form, analytics and chart labels', () => {
    expect(merchantOffersMessages.ar.pageTitle).toBe('عروضي');
    expect(merchantOffersMessages.ar.statuses.ACTIVE).toBe('نشط');
    expect(merchantOffersMessages.ar.tableHeaders.revenue).toBe('الإيرادات');
    expect(merchantOffersMessages.ar.metrics.orders).toBe('الطلبات');
    expect(merchantOffersMessages.ar.noSalesInRange).toBe('لا توجد مبيعات في هذه الفترة.');
  });

  it('retains the explicit route-locale contract', () => {
    expect(normalizeLocale('ar')).toBe('ar');
    expect(normalizeLocale('en')).toBe('en');
    expect(normalizeLocale('fr')).toBeNull();
  });
});
