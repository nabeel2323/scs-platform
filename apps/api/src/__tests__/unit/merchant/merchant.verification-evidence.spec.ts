import { describe, it, expect, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { PgDialect } from 'drizzle-orm/pg-core';
import { MerchantService } from '../../../modules/merchant/merchant.service';

describe('MerchantService.listVerificationDocuments', () => {
  it('limits review evidence to organization-wide and current-store documents', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const db = {
      db: {
        query: {
          verificationRequests: {
            findFirst: vi.fn().mockResolvedValue({ id: 'request-1', orgId: 'org-1', storeId: 'store-1' }),
          },
          businessDocuments: { findMany },
        },
      },
    };
    const service = new MerchantService(db as any, {} as any, {} as any);

    await expect(service.listVerificationDocuments('request-1')).resolves.toEqual([]);
    const query = findMany.mock.calls[0]?.[0];
    if (!query) throw new Error('Expected verification evidence query to be issued');
    const compiled = new PgDialect().sqlToQuery(query.where);
    expect(compiled.params).toContain('org-1');
    expect(compiled.params).toContain('store-1');
    expect(compiled.sql).toContain('is null');
    expect(query.columns).not.toHaveProperty('storageKey');
    expect(query.columns).not.toHaveProperty('storageUrl');
    expect(query.columns).toHaveProperty('fileName', true);
  });

  it('does not query evidence when the verification request does not exist', async () => {
    const findMany = vi.fn();
    const db = {
      db: {
        query: {
          verificationRequests: { findFirst: vi.fn().mockResolvedValue(undefined) },
          businessDocuments: { findMany },
        },
      },
    };
    const service = new MerchantService(db as any, {} as any, {} as any);

    await expect(service.listVerificationDocuments('missing')).rejects.toBeInstanceOf(NotFoundException);
    expect(findMany).not.toHaveBeenCalled();
  });
});
