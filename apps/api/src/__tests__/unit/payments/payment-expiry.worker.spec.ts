import { describe, expect, it, vi } from 'vitest';
import { PaymentExpiryWorker } from '../../../modules/payments/payment-expiry.worker';

describe('PaymentExpiryWorker', () => {
  it('expires each stale payment under a worker actor context', async () => {
    const candidates = [{ id: 'payment-1' }, { id: 'payment-2' }];
    const payments = {
      getStalePayments: vi.fn().mockResolvedValue(candidates),
      expirePayment: vi.fn().mockResolvedValue(undefined),
    };
    const withActorContext = vi.fn(async (_context: unknown, operation: () => Promise<unknown>) =>
      operation(),
    );
    const worker = new PaymentExpiryWorker(payments as any, { withActorContext } as any);

    await (worker as any).poll();

    expect(withActorContext).toHaveBeenCalledWith(
      expect.objectContaining({ actorKind: 'worker', workerId: expect.stringMatching(/^payment-expiry-/) }),
      expect.any(Function),
    );
    expect(payments.getStalePayments).toHaveBeenCalledOnce();
    expect(payments.expirePayment).toHaveBeenNthCalledWith(1, 'payment-1');
    expect(payments.expirePayment).toHaveBeenNthCalledWith(2, 'payment-2');
  });

  it('continues processing the batch after an individual payment fails', async () => {
    const payments = {
      getStalePayments: vi.fn().mockResolvedValue([
        { id: 'payment-fails' },
        { id: 'payment-succeeds' },
      ]),
      expirePayment: vi.fn()
        .mockRejectedValueOnce(new Error('temporary database error'))
        .mockResolvedValueOnce(undefined),
    };
    const worker = new PaymentExpiryWorker(
      payments as any,
      { withActorContext: async (_context: unknown, operation: () => Promise<unknown>) => operation() } as any,
    );

    await (worker as any).poll();

    expect(payments.expirePayment).toHaveBeenCalledTimes(2);
    expect(payments.expirePayment).toHaveBeenNthCalledWith(2, 'payment-succeeds');
  });

  it('does not start polling unless explicitly enabled', () => {
    const previous = process.env['PAYMENT_EXPIRY_WORKER_ENABLED'];
    delete process.env['PAYMENT_EXPIRY_WORKER_ENABLED'];
    const intervalSpy = vi.spyOn(global, 'setInterval');
    const worker = new PaymentExpiryWorker({} as any, {} as any);

    try {
      worker.onModuleInit();
      expect(intervalSpy).not.toHaveBeenCalled();
    } finally {
      intervalSpy.mockRestore();
      if (previous === undefined) delete process.env['PAYMENT_EXPIRY_WORKER_ENABLED'];
      else process.env['PAYMENT_EXPIRY_WORKER_ENABLED'] = previous;
    }
  });
});
