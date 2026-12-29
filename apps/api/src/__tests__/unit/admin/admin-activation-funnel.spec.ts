import { describe, expect, it, vi } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';
import { AdminService } from '../../../modules/admin/admin.service';

type QueryCapture = { source?: unknown; condition?: unknown };

function queryBuilder(result: Array<{ count: string }>, capture: QueryCapture): any {
  const builder: any = {
    from: vi.fn((source: unknown) => {
      capture.source = source;
      return builder;
    }),
    where: vi.fn((condition: unknown) => {
      capture.condition = condition;
      return builder;
    }),
    then: (resolve: (value: Array<{ count: string }>) => unknown, reject: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return builder;
}

describe('AdminService wholesaler activation funnel', () => {
  it('counts one consistent wholesaler-organization population and normalizes bigint counts', async () => {
    const resultSets = [
      [{ count: '10' }],
      [{ count: '4' }],
      [{ count: '3' }],
      [{ count: '2' }],
      [{ count: '1' }],
    ];
    const captures: QueryCapture[] = [];
    const select = vi.fn(() => {
      const capture: QueryCapture = {};
      captures.push(capture);
      return queryBuilder(resultSets[captures.length - 1]!, capture);
    });
    const service = new AdminService(
      { db: { select } } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    await expect((service as any).computeActivationFunnel()).resolves.toEqual({
      registered: 10,
      verified: 4,
      catalogReady: 3,
      firstOrder: 2,
      repeatThree: 1,
    });

    expect(select).toHaveBeenCalledTimes(5);
    const dialect = new PgDialect();
    const registeredWhere = dialect.sqlToQuery(captures[0]!.condition as any);
    const verifiedWhere = dialect.sqlToQuery(captures[1]!.condition as any);
    expect(registeredWhere.params).toContain('WHOLESALER');
    expect(verifiedWhere.params).toContain('WHOLESALER');
    expect(verifiedWhere.params).toContain('VERIFIED');

    const catalogSql = dialect.sqlToQuery(captures[2]!.source as any).sql;
    const firstOrderSql = dialect.sqlToQuery(captures[3]!.source as any).sql;
    const repeatSql = dialect.sqlToQuery(captures[4]!.source as any).sql;

    for (const query of [catalogSql, firstOrderSql, repeatSql]) {
      expect(query).toContain('"organizations"."type"');
      expect(query).toContain('WHOLESALER');
      expect(query).toContain('"organizations"."verification_status"');
      expect(query).toContain('VERIFIED');
      expect(query).toContain('"stores"."status"');
      expect(query).toContain('ACTIVE');
      expect(query).toContain('"products"."status" IN');
      expect(query).toContain('PUBLISHED');
      expect(query).toContain('COUNT(DISTINCT "products"."id") >= 20');
    }

    expect(firstOrderSql).toContain('COUNT(DISTINCT "orders"."master_order_id") >= 1');
    expect(repeatSql).toContain('COUNT(DISTINCT "orders"."master_order_id") >= 3');
  });
});
