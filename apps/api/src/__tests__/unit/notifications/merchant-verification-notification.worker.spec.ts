import { afterEach, describe, expect, it, vi } from 'vitest';
import { MerchantVerificationNotificationWorker } from '../../../modules/notifications/merchant-verification-notification.worker';

function makeWorker(overrides: Record<string, unknown> = {}) {
  const request = {
    id: 'request-1',
    orgId: 'org-1',
    storeId: 'store-1',
    submittedBy: 'user-1',
    status: 'APPROVED',
  };
  const db = {
    withActorContext: vi.fn(async (_context: unknown, operation: () => Promise<unknown>) => operation()),
    db: {
      query: {
        verificationRequests: { findFirst: vi.fn().mockResolvedValue(request) },
        organizationMembers: { findFirst: vi.fn().mockResolvedValue({ id: 'membership-1' }) },
        users: { findFirst: vi.fn().mockResolvedValue({ id: 'user-1' }) },
      },
      update: vi.fn(() => ({
        set: vi.fn(() => ({
          where: vi.fn(() => ({
            returning: vi.fn().mockResolvedValue([{ id: 'event-1' }]),
          })),
        })),
      })),
    },
  };
  const notifications = {
    sendInAppFromOutbox: vi.fn().mockResolvedValue({
      created: true,
      id: 'notification-1',
      type: 'TRANSACTIONAL',
      title: 'Store Verified',
      body: 'Your store has been verified.',
    }),
    emitNotificationFromOutbox: vi.fn(),
  };
  const worker = new MerchantVerificationNotificationWorker(db as any, notifications as any);
  Object.assign(db.db.query.verificationRequests, overrides['verificationRequests'] || {});
  Object.assign(db.db.query.organizationMembers, overrides['organizationMembers'] || {});
  Object.assign(db.db.query.users, overrides['users'] || {});
  return { worker, db, notifications };
}

const validEvent = (worker: MerchantVerificationNotificationWorker) => ({
  id: 'event-1',
  eventType: 'merchant.verification.approved.v1',
  aggregateId: 'request-1',
  organizationId: 'org-1',
  storeId: 'store-1',
  attempts: 0,
  payload: { schemaVersion: 1, requestId: 'request-1', storeId: 'store-1', decision: 'APPROVED' },
  lockedBy: worker.workerId,
});

describe('MerchantVerificationNotificationWorker', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('persists an idempotent in-app notification for the active verification submitter', async () => {
    const { worker, notifications } = makeWorker();
    await (worker as any).processEvent(validEvent(worker));

    expect(notifications.sendInAppFromOutbox).toHaveBeenCalledWith(
      'user-1',
      'verification.approved',
      expect.objectContaining({ requestId: 'request-1', storeId: 'store-1' }),
      'event-1',
    );
    expect(notifications.emitNotificationFromOutbox).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({ id: 'notification-1' }),
    );
  });

  it('does not notify a submitter whose organization membership is no longer active', async () => {
    const { worker, db, notifications } = makeWorker({
      organizationMembers: { findFirst: vi.fn().mockResolvedValue(null) },
    });
    await (worker as any).processEvent(validEvent(worker));

    expect(notifications.sendInAppFromOutbox).not.toHaveBeenCalled();
    expect(notifications.emitNotificationFromOutbox).not.toHaveBeenCalled();
    expect(db.db.update).toHaveBeenCalled();
  });

  it('does not start polling unless the explicit worker gate is enabled', () => {
    const previousEnabled = process.env['MERCHANT_VERIFICATION_NOTIFICATION_WORKER_ENABLED'];
    const previousRollout = process.env['MERCHANT_VERIFICATION_NOTIFICATION_WORKER_ROLLOUT'];
    delete process.env['MERCHANT_VERIFICATION_NOTIFICATION_WORKER_ENABLED'];
    delete process.env['MERCHANT_VERIFICATION_NOTIFICATION_WORKER_ROLLOUT'];
    const timer = vi.spyOn(globalThis, 'setInterval');
    try {
      const { worker } = makeWorker();
      worker.onModuleInit();
      expect(timer).not.toHaveBeenCalled();
    } finally {
      if (previousEnabled === undefined) delete process.env['MERCHANT_VERIFICATION_NOTIFICATION_WORKER_ENABLED'];
      else process.env['MERCHANT_VERIFICATION_NOTIFICATION_WORKER_ENABLED'] = previousEnabled;
      if (previousRollout === undefined) delete process.env['MERCHANT_VERIFICATION_NOTIFICATION_WORKER_ROLLOUT'];
      else process.env['MERCHANT_VERIFICATION_NOTIFICATION_WORKER_ROLLOUT'] = previousRollout;
    }
  });
});
