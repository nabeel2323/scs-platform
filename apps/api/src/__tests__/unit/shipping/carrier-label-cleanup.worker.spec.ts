import { afterEach, describe, expect, it, vi } from 'vitest';
import { CarrierLabelCleanupWorker } from '../../../modules/shipping/carrier-label-cleanup.worker';

const EVENT_ID = '11111111-1111-4111-8111-111111111111';
const SHIPMENT_ID = '22222222-2222-4222-8222-222222222222';
const KEY = `shipping-labels/${SHIPMENT_ID}/${EVENT_ID}.pdf`;

function makeWorker(options: { event?: any; reference?: any } = {}) {
  let selectCall = 0;
  const updateWhere = vi.fn().mockResolvedValue([]);
  const updateSet = vi.fn(() => ({ where: updateWhere }));
  const tx = {
    select: vi.fn(() => ({
      from: () => ({
        where: () => {
          const rows = async () => (selectCall++ === 0 ? (options.event === undefined ? [{
            id: EVENT_ID, eventType: 'shipping.carrier.label', status: 'DEAD_LETTER',
          }] : options.event ? [options.event] : []) : options.reference ? [options.reference] : []);
          return { limit: rows, for: () => ({ limit: rows }) };
        },
      }),
    })),
    update: vi.fn(() => ({ set: updateSet })),
  };
  const storage = { deleteObject: vi.fn().mockResolvedValue(undefined) };
  const worker = Object.create(CarrierLabelCleanupWorker.prototype) as any;
  worker.workerId = 'cleanup-worker-test';
  worker.timer = null;
  worker.db = {
    db: { transaction: async (operation: (tx: any) => Promise<unknown>) => operation(tx) },
    withActorContext: async (_context: unknown, operation: () => Promise<unknown>) => operation(),
  };
  worker.storage = storage;
  worker.logger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  return { worker, storage, tx, updateSet, updateWhere };
}

const intent = {
  id: '33333333-3333-4333-8333-333333333333',
  eventId: EVENT_ID,
  shipmentId: SHIPMENT_ID,
  storageBucket: 'scs-uploads',
  storageKey: KEY,
  attemptCount: 1,
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('CarrierLabelCleanupWorker', () => {
  it('remains disabled unless explicitly enabled', () => {
    vi.stubEnv('CARRIER_LABEL_CLEANUP_WORKER_ENABLED', 'false');
    const { worker } = makeWorker();
    worker.onModuleInit();
    expect(worker.timer).toBeNull();
  });

  it('does not delete an object while its outbox event is still retryable', async () => {
    const { worker, storage, updateSet } = makeWorker({
      event: { id: EVENT_ID, eventType: 'shipping.carrier.label', status: 'PENDING' },
    });
    await worker.cleanOne(intent);
    expect(storage.deleteObject).not.toHaveBeenCalled();
    expect(updateSet).toHaveBeenCalledWith(expect.objectContaining({ status: 'CLEANUP_PENDING' }));
  });

  it('marks the obligation committed when any label row references the object', async () => {
    const { worker, storage, updateSet } = makeWorker({
      reference: { id: EVENT_ID },
    });
    await worker.cleanOne(intent);
    expect(storage.deleteObject).not.toHaveBeenCalled();
    expect(updateSet).toHaveBeenCalledWith(expect.objectContaining({ status: 'COMMITTED' }));
  });

  it('deletes only an unreferenced object after the label event is terminal', async () => {
    const { worker, storage, updateSet } = makeWorker({ reference: null });
    await worker.cleanOne(intent);
    expect(storage.deleteObject).toHaveBeenCalledWith('scs-uploads', KEY);
    expect(updateSet).toHaveBeenCalledWith(expect.objectContaining({ status: 'CLEANED' }));
  });

  it('fails closed when the outbox event is missing', async () => {
    const { worker, storage } = makeWorker({ event: null, reference: null });
    await expect(worker.cleanOne(intent)).rejects.toThrow('CARRIER_LABEL_CLEANUP_EVENT_MISSING');
    expect(storage.deleteObject).not.toHaveBeenCalled();
  });

  it('rejects keys outside the deterministic shipment/event prefix', async () => {
    const { worker, storage } = makeWorker();
    await expect(worker.cleanOne({ ...intent, storageKey: 'other-bucket/unrelated.pdf' }))
      .rejects.toThrow('CARRIER_LABEL_CLEANUP_SCOPE_INVALID');
    expect(storage.deleteObject).not.toHaveBeenCalled();
  });
});
