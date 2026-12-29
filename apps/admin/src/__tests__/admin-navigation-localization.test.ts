import { describe, expect, it } from 'vitest';
import { adminNavigationMessages } from '@scs/i18n';

describe('Admin navigation localization', () => {
  it('keeps Arabic and English group and navigation keys aligned', () => {
    expect(Object.keys(adminNavigationMessages.ar.groups).sort()).toEqual(
      Object.keys(adminNavigationMessages.en.groups).sort(),
    );
    expect(Object.keys(adminNavigationMessages.ar.items).sort()).toEqual(
      Object.keys(adminNavigationMessages.en.items).sort(),
    );
  });

  it('provides Arabic labels for administrative navigation groups and items', () => {
    expect(adminNavigationMessages.ar.groups.Overview).toBe('نظرة عامة');
    expect(adminNavigationMessages.ar.groups.Catalog).toBe('الكتالوج');
    expect(adminNavigationMessages.ar.items.Dashboard).toBe('لوحة التحكم');
    expect(adminNavigationMessages.ar.items['Account Security']).toBe('أمان الحساب');
  });
});
