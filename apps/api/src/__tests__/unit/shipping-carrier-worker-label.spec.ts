import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShippingCarrierWorker } from '../../modules/shipping/shipping-carrier.worker';
import { carrierEndpointAllowlistRegistry } from '../../modules/shipping/ssrf-protection';

const EVENT_ID = '11111111-1111-4111-8111-111111111111';
const PDF = Buffer.from('%PDF-1.7\nsynthetic label\n%%EOF');

function makeWorker(
  options: {
    existingLabel?: unknown;
    validation?: { valid: true; hostname: string; port: number } | { valid: false; reason: string };
  } = {},
) {
  const insertValues = vi.fn().mockResolvedValue(undefined);
  const cleanupInsertValues = vi.fn().mockResolvedValue(undefined);
  const updateReturning = vi.fn().mockResolvedValue([{ id: EVENT_ID }]);
  const updateWhere = vi.fn().mockReturnValue({ returning: updateReturning });
  const updateSet = vi.fn().mockReturnValue({ where: updateWhere });
  const update = vi.fn().mockReturnValue({ set: updateSet });
  let insertCall = 0;
  const findShipment = vi.fn().mockResolvedValue({
    id: 'shipment-1',
    storeId: 'store-1',
    carrierShipmentId: 'waybill-1',
    shippingProviderKey: 'aramex',
    orderId: 'order-1',
  });
  const findLabel = vi.fn().mockResolvedValue(options.existingLabel ?? null);
  const provider = {
    capabilities: { canGenerateLabel: true },
    supportsIdempotentGenerateLabelRetry: vi.fn().mockReturnValue(false),
    generateLabel: vi.fn().mockResolvedValue({
      supported: true,
      labelData: 'https://ws.dev.aramex.net/labels/temporary.pdf',
      labelFormat: 'PDF',
    }),
  };
  const storage = {
    putObject: vi.fn().mockResolvedValue({ bucket: 'scs-uploads', key: 'label-key' }),
    deleteObject: vi.fn().mockResolvedValue(undefined),
  };
  const worker = Object.create(ShippingCarrierWorker.prototype) as any;
  worker.workerId = 'worker-test';
  worker.db = {
    db: {
      query: {
        shipments: { findFirst: findShipment },
        orders: { findFirst: vi.fn().mockResolvedValue({ storeId: 'store-1' }) },
        stores: { findFirst: vi.fn().mockResolvedValue({ orgId: 'org-1' }) },
        shipmentLabels: { findFirst: findLabel },
      },
      insert: () => ({ values: (values: unknown) => (insertCall++ === 0 ? insertValues(values) : cleanupInsertValues(values)) }),
      update,
    },
    withActorContext: vi.fn(async (_context: unknown, operation: () => Promise<unknown>) => operation()),
  };
  worker.merchant = {
    getStoreTenantContextForSystem: vi.fn().mockResolvedValue({ id: 'store-1', orgId: 'org-1' }),
  };
  worker.registry = { findProvider: vi.fn().mockReturnValue(provider) };
  worker.storage = storage;
  worker.logger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const validationSpy = vi
    .spyOn(carrierEndpointAllowlistRegistry, 'validateForProvider')
    .mockResolvedValue(
      options.validation ?? {
        valid: true,
        hostname: 'ws.dev.aramex.net',
        port: 443,
      },
    );
  return { worker, provider, storage, insertValues, cleanupInsertValues, findShipment, findLabel, validationSpy, update, updateReturning };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('ShippingCarrierWorker label persistence (G-010)', () => {
  it('downloads a validated PDF, stores it idempotently, and persists label metadata', async () => {
    const { worker, provider, storage, insertValues, validationSpy, update } = makeWorker();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(PDF, {
        status: 200,
        headers: { 'content-type': 'application/pdf' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await worker.handleLabel({ id: EVENT_ID, aggregateId: 'shipment-1' });

    expect(validationSpy).toHaveBeenCalledWith(
      'https://ws.dev.aramex.net/labels/temporary.pdf',
      'aramex',
      true,
    );
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(storage.putObject).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: 'scs-uploads',
        key: `shipping-labels/shipment-1/${EVENT_ID}.pdf`,
        contentType: 'application/pdf',
        body: PDF,
      }),
    );
    expect(insertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        id: EVENT_ID,
        shipmentId: 'shipment-1',
        labelNumber: 'waybill-1',
        storageKey: `shipping-labels/shipment-1/${EVENT_ID}.pdf`,
        mimeType: 'application/pdf',
        sizeBytes: PDF.length,
        providerKey: 'aramex',
        labelType: 'SHIPPING',
      }),
    );
    expect(update).toHaveBeenCalledOnce();
    expect(provider.generateLabel).toHaveBeenCalledWith('shipment-1');
  });

  it('fails closed when the provider label URL does not pass SSRF validation', async () => {
    const { worker, storage } = makeWorker({
      validation: { valid: false, reason: 'host not allowed' },
    });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(worker.handleLabel({ id: EVENT_ID, aggregateId: 'shipment-1' })).rejects.toThrow(
      'SSRF validation',
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(storage.putObject).not.toHaveBeenCalled();
  });

  it('does not repeat an uncertain provider label request after a worker crash', async () => {
    const { worker, provider, storage, update } = makeWorker();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(worker.handleLabel({
      id: EVENT_ID,
      aggregateId: 'shipment-1',
      payload: { labelGenerationAttempted: true, labelGenerationProviderKey: 'aramex' },
    })).rejects.toMatchObject({ retryable: false, operation: 'generateLabel' });

    expect(provider.generateLabel).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(storage.putObject).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('does not redownload or insert a label after the same outbox event already persisted', async () => {
    const { worker, provider, storage, insertValues } = makeWorker({
      existingLabel: { id: EVENT_ID },
    });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await worker.handleLabel({ id: EVENT_ID, aggregateId: 'shipment-1' });

    expect(provider.generateLabel).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(storage.putObject).not.toHaveBeenCalled();
    expect(insertValues).not.toHaveBeenCalled();
  });

  it('rejects non-PDF payloads without persisting an object', async () => {
    const { worker, storage } = makeWorker();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('not a pdf', {
          status: 200,
          headers: { 'content-type': 'application/pdf' },
        }),
      ),
    );

    await expect(worker.handleLabel({ id: EVENT_ID, aggregateId: 'shipment-1' })).rejects.toThrow(
      'PDF signature',
    );
    expect(storage.putObject).not.toHaveBeenCalled();
  });

  it('suppresses automatic retries after an uncertain label request when download fails', async () => {
    const { worker, storage, insertValues } = makeWorker();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('temporary outage', {
          status: 503,
        }),
      ),
    );

    await expect(
      worker.handleLabel({ id: EVENT_ID, aggregateId: 'shipment-1' }),
    ).rejects.toMatchObject({ retryable: false, operation: 'generateLabel' });
    expect(storage.putObject).not.toHaveBeenCalled();
    expect(insertValues).not.toHaveBeenCalled();
  });

  it('allows label retries only when the provider explicitly guarantees idempotency', async () => {
    const { worker, provider, update } = makeWorker();
    provider.supportsIdempotentGenerateLabelRetry.mockReturnValue(true);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('temporary outage', { status: 503 })),
    );

    await expect(worker.handleLabel({ id: EVENT_ID, aggregateId: 'shipment-1' }))
      .rejects.toMatchObject({ retryable: true, operation: 'downloadLabel' });
    expect(provider.generateLabel).toHaveBeenCalledOnce();
    expect(update).not.toHaveBeenCalled();
  });

  it('classifies HTTP 4xx responses as terminal without persisting a label', async () => {
    const { worker, storage, insertValues } = makeWorker();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('not found', {
          status: 404,
        }),
      ),
    );

    await expect(
      worker.handleLabel({ id: EVENT_ID, aggregateId: 'shipment-1' }),
    ).rejects.toMatchObject({ retryable: false, operation: 'downloadLabel' });
    expect(storage.putObject).not.toHaveBeenCalled();
    expect(insertValues).not.toHaveBeenCalled();
  });

  it('suppresses automatic retries after an uncertain label request when download times out', async () => {
    vi.useFakeTimers();
    const { worker, storage, insertValues } = makeWorker();
    const fetchMock = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('aborted')), {
            once: true,
          });
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const pending = worker.handleLabel({ id: EVENT_ID, aggregateId: 'shipment-1' });
    // Flush the async DB/provider/allowlist chain until fetch has installed the
    // abort signal and timeout; advancing first would move the clock too early.
    for (let attempt = 0; attempt < 40 && fetchMock.mock.calls.length === 0; attempt += 1) {
      await Promise.resolve();
    }
    expect(fetchMock).toHaveBeenCalledOnce();
    // Attach the rejection observer before advancing fake time; otherwise the
    // timeout rejection can be reported as unhandled before the assertion runs.
    const rejection = expect(pending).rejects.toMatchObject({
      retryable: false,
      operation: 'generateLabel',
    });
    await vi.advanceTimersByTimeAsync(15_000);
    await rejection;
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(storage.putObject).not.toHaveBeenCalled();
    expect(insertValues).not.toHaveBeenCalled();
  });
});

describe('ShippingCarrierWorker label persistence failures', () => {
  it('does not repeat an uncertain label request after object-storage failure', async () => {
    const { worker, storage, insertValues } = makeWorker();
    storage.putObject.mockRejectedValue(new Error('synthetic S3 failure'));
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(PDF, {
          status: 200,
          headers: { 'content-type': 'application/pdf' },
        }),
      ),
    );

    await expect(
      worker.handleLabel({ id: EVENT_ID, aggregateId: 'shipment-1' }),
    ).rejects.toMatchObject({ retryable: false, operation: 'generateLabel' });
    expect(insertValues).not.toHaveBeenCalled();
  });
});

describe('ShippingCarrierWorker durable label cleanup obligations', () => {
  it('persists a cleanup obligation but does not retry uncertain label generation after metadata insertion fails', async () => {
    const { worker, storage, insertValues, cleanupInsertValues } = makeWorker();
    insertValues.mockRejectedValue(new Error('synthetic metadata failure'));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(PDF, {
      status: 200, headers: { 'content-type': 'application/pdf' },
    })));

    await expect(worker.handleLabel({ id: EVENT_ID, aggregateId: 'shipment-1' }))
      .rejects.toMatchObject({ retryable: false, operation: 'generateLabel' });
    expect(storage.putObject).toHaveBeenCalledOnce();
    expect(storage.deleteObject).not.toHaveBeenCalled();
    expect(cleanupInsertValues).toHaveBeenCalledWith(expect.objectContaining({
      eventId: EVENT_ID,
      shipmentId: 'shipment-1',
      storageBucket: 'scs-uploads',
      storageKey: `shipping-labels/shipment-1/${EVENT_ID}.pdf`,
      status: 'PENDING',
      attemptCount: 0,
    }));
  });

  it('does not schedule cleanup when a concurrent retry committed matching metadata', async () => {
    const { worker, storage, insertValues, cleanupInsertValues, findLabel } = makeWorker();
    insertValues.mockRejectedValue(new Error('duplicate concurrent insert'));
    findLabel
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: EVENT_ID,
        shipmentId: 'shipment-1',
        storageKey: `shipping-labels/shipment-1/${EVENT_ID}.pdf`,
      });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(PDF, {
      status: 200, headers: { 'content-type': 'application/pdf' },
    })));

    await expect(worker.handleLabel({ id: EVENT_ID, aggregateId: 'shipment-1' })).resolves.toBeUndefined();
    expect(storage.putObject).toHaveBeenCalledOnce();
    expect(storage.deleteObject).not.toHaveBeenCalled();
    expect(cleanupInsertValues).not.toHaveBeenCalled();
  });

  it('suppresses uncertain label-generation retry if the cleanup obligation cannot be stored', async () => {
    const { worker, storage, insertValues, cleanupInsertValues } = makeWorker();
    insertValues.mockRejectedValue(new Error('synthetic metadata failure'));
    cleanupInsertValues.mockRejectedValue(new Error('synthetic obligation insert failure'));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(PDF, {
      status: 200, headers: { 'content-type': 'application/pdf' },
    })));

    await expect(worker.handleLabel({ id: EVENT_ID, aggregateId: 'shipment-1' }))
      .rejects.toMatchObject({ retryable: false, operation: 'generateLabel' });
    expect(storage.deleteObject).not.toHaveBeenCalled();
    expect(worker.logger.error).toHaveBeenCalledWith(
      expect.stringContaining('CRITICAL: could not persist carrier label cleanup obligation'),
    );
  });
});
