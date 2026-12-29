import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AutoCompleteWorker } from '../../../modules/orders/auto-complete.worker';
import { CarrierReconciliationService } from '../../../modules/shipping/carrier-reconciliation.service';
import { CarrierTrackingPoller } from '../../../modules/shipping/carrier-tracking-poller';
import { ShippingCarrierWorker } from '../../../modules/shipping/shipping-carrier.worker';
import { isWorkerEnabled } from '../../../common/workers/worker-runtime';

type LifecycleWorker = {
  prototype: { onModuleInit(): void };
};

const scheduledWorkers: Array<{
  name: string;
  worker: LifecycleWorker;
  envName: string;
  scheduledStartupTimers: number;
}> = [
  {
    name: 'AutoCompleteWorker',
    worker: AutoCompleteWorker,
    envName: 'AUTO_COMPLETE_WORKER_ENABLED',
    scheduledStartupTimers: 1,
  },
  {
    name: 'ShippingCarrierWorker',
    worker: ShippingCarrierWorker,
    envName: 'SHIPPING_CARRIER_WORKER_ENABLED',
    scheduledStartupTimers: 1,
  },
  {
    name: 'CarrierTrackingPoller',
    worker: CarrierTrackingPoller,
    envName: 'CARRIER_TRACKING_POLLER_ENABLED',
    scheduledStartupTimers: 1,
  },
  {
    name: 'CarrierReconciliationService',
    worker: CarrierReconciliationService,
    envName: 'CARRIER_RECONCILIATION_WORKER_ENABLED',
    scheduledStartupTimers: 2,
  },
];

function createLifecycleInstance(worker: LifecycleWorker) {
  const instance = Object.create(worker.prototype) as {
    logger: { warn: ReturnType<typeof vi.fn>; log: ReturnType<typeof vi.fn> };
    onModuleInit: () => void;
  };
  instance.logger = { warn: vi.fn(), log: vi.fn() };
  return instance;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('explicit worker opt-in', () => {
  it.each([
    ['missing', undefined],
    ['blank', ''],
    ['false', 'false'],
    ['numeric truthy', '1'],
    ['ambiguous truthy', 'yes'],
  ])('fails closed for %s configuration', (_label, value) => {
    expect(isWorkerEnabled(value)).toBe(false);
  });

  it.each(['true', ' TRUE ', 'True'])('accepts explicit true value %j', (value) => {
    expect(isWorkerEnabled(value)).toBe(true);
  });

  it.each(scheduledWorkers)('$name does not schedule work unless explicitly enabled', ({
    worker,
    envName,
  }) => {
    vi.stubEnv(envName, 'false');
    const instance = createLifecycleInstance(worker);

    instance.onModuleInit();

    expect(vi.getTimerCount()).toBe(0);
    expect(instance.logger.warn).toHaveBeenCalledOnce();
    expect(instance.logger.warn.mock.calls[0]?.[0]).toContain(envName);
  });

  it.each(scheduledWorkers)('$name schedules its existing startup only with explicit opt-in', ({
    worker,
    envName,
    scheduledStartupTimers,
  }) => {
    vi.stubEnv(envName, 'true');
    const instance = createLifecycleInstance(worker);

    instance.onModuleInit();

    expect(vi.getTimerCount()).toBe(scheduledStartupTimers);
    expect(instance.logger.warn).not.toHaveBeenCalled();
    expect(instance.logger.log).toHaveBeenCalled();
  });
});
