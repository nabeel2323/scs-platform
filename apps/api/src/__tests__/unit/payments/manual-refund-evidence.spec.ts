import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { PaymentsService } from '../../../modules/payments/payments.service';

function createHarness(refundStatus: 'REQUESTED' | 'APPROVED' | 'SUCCEEDED', totalRefunded = '500') {
  const payment = {
    id: 'payment-1',
    orderId: 'order-1',
    providerKey: 'manual',
    status: 'CAPTURED',
    amountMinor: 1000,
    confirmedAmountMinor: 1000,
    currency: 'SYP',
  };
  const refund = {
    id: 'refund-1',
    paymentRecordId: payment.id,
    orderId: payment.orderId,
    amountMinor: 500,
    currency: payment.currency,
    status: refundStatus,
    metadata: {},
  };
  const updates: Array<Record<string, unknown>> = [];
  const inserts: Array<Record<string, unknown>> = [];
  let selectCount = 0;
  let refundReadCount = 0;

  const tx = {
    select: vi.fn(() => {
      const index = selectCount++;
      const chain: any = {
        from: vi.fn(() => chain),
        where: vi.fn(() => index === 2 ? Promise.resolve([{ total: totalRefunded }]) : chain),
        for: vi.fn(() => chain),
        limit: vi.fn(async () => index === 0 ? [payment] : index === 1 ? [refund] : []),
      };
      return chain;
    }),
    update: vi.fn(() => {
      const chain: any = {
        set: vi.fn((values: Record<string, unknown>) => {
          updates.push(values);
          return chain;
        }),
        where: vi.fn(() => chain),
        returning: vi.fn(async () => [{ id: refund.id }]),
        then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
          Promise.resolve(undefined).then(resolve, reject),
      };
      return chain;
    }),
    insert: vi.fn(() => ({
      values: vi.fn(async (value: Record<string, unknown>) => {
        inserts.push(value);
        return [];
      }),
    })),
  };
  const db = {
    db: {
      query: {
        refunds: {
          findFirst: vi.fn(async () => {
            refundReadCount += 1;
            if (refundReadCount === 1) return refund;
            return { ...refund, ...updates[0], metadata: updates[0]?.['metadata'] ?? refund.metadata };
          }),
        },
      },
      transaction: vi.fn(async (operation: (transaction: typeof tx) => Promise<unknown>) => operation(tx)),
    },
  };
  const outbox = { publish: vi.fn(async (..._args: any[]) => undefined) };
  const service = new PaymentsService(db as any, outbox as any, {} as any);
  const caller = { sub: 'admin-1', role: 'ADMIN', activeOrg: null } as any;

  return { service, db, outbox, tx, payment, refund, updates, inserts, caller };
}

describe('manual refund evidence workflow', () => {
  it('approves a refund without claiming that money has been returned', async () => {
    const h = createHarness('REQUESTED');

    const result = await h.service.approveRefund(h.refund.id, h.caller.sub, h.caller);

    expect(result['status']).toBe('APPROVED');
    expect(h.updates).toEqual([expect.objectContaining({ status: 'APPROVED', approvedBy: h.caller.sub })]);
    expect(h.inserts[0]).toEqual(expect.objectContaining({ eventType: 'PAYMENT_REFUND_APPROVED' }));
    expect(h.outbox.publish).toHaveBeenCalledWith(
      'payment.refund_approved',
      h.payment.id,
      expect.objectContaining({ refundId: h.refund.id }),
      {},
      null,
      h.tx,
    );
    expect(h.updates.some((update) => update['status'] === 'REFUNDED' || update['status'] === 'PARTIALLY_REFUNDED')).toBe(false);
    expect(h.outbox.publish.mock.calls.some((call) => call[0] === 'payment.refund_succeeded')).toBe(false);
  });

  it('records evidence before marking a manual refund succeeded and updating the payment ledger', async () => {
    const h = createHarness('APPROVED');
    const evidence = 'Bank transfer reference TXN-2026-123456';

    const result = await h.service.completeManualRefund(h.refund.id, h.caller.sub, h.caller, evidence);

    expect(result.status).toBe('SUCCEEDED');
    expect(h.updates[0]).toEqual(expect.objectContaining({
      status: 'SUCCEEDED',
      providerRefundStatus: 'MANUALLY_CONFIRMED',
      metadata: expect.objectContaining({
        manualCompletion: expect.objectContaining({
          evidence,
          completedBy: h.caller.sub,
        }),
      }),
    }));
    expect(h.updates).toContainEqual(expect.objectContaining({ status: 'PARTIALLY_REFUNDED' }));
    expect(h.inserts[0]).toEqual(expect.objectContaining({
      eventType: 'PAYMENT_REFUND_SUCCEEDED',
      metadata: expect.objectContaining({
        manualCompletion: expect.objectContaining({ evidence }),
      }),
    }));
    expect(h.outbox.publish).toHaveBeenCalledWith(
      'payment.refund_succeeded',
      h.payment.id,
      expect.objectContaining({ completionMethod: 'manual' }),
      {},
      null,
      h.tx,
    );
  });

  it('rejects missing or too-short evidence before reading refund data', async () => {
    const h = createHarness('APPROVED');

    await expect(h.service.completeManualRefund(h.refund.id, h.caller.sub, h.caller, '   '))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(h.db.db.query.refunds.findFirst).not.toHaveBeenCalled();
  });

  it('does not treat a legacy SUCCEEDED refund without evidence as a verified manual completion', async () => {
    const h = createHarness('SUCCEEDED');

    await expect(h.service.completeManualRefund(
      h.refund.id,
      h.caller.sub,
      h.caller,
      'Bank reference TXN-2026-123456',
    )).rejects.toThrow('without recorded manual completion evidence');
    expect(h.updates).toHaveLength(0);
  });

  it('does not allow a non-admin to complete a manual refund', async () => {
    const h = createHarness('APPROVED');
    const caller = { sub: 'merchant-1', role: 'MERCHANT', activeOrg: 'org-1' };

    await expect(h.service.completeManualRefund(h.refund.id, caller.sub, caller as any, 'Bank reference 123456'))
      .rejects.toThrow('Only admins can complete manual refunds');
    expect(h.db.db.query.refunds.findFirst).not.toHaveBeenCalled();
  });
});
