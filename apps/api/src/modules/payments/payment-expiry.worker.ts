import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DatabaseService } from '../../common/database/database.service';
import { PaymentsService } from './payments.service';

/**
 * Expires overdue non-COD payments using the payment service's conditional
 * state transition. The service's compare-and-set update makes duplicate
 * candidates from multiple API replicas safe.
 *
 * Deliberately disabled unless PAYMENT_EXPIRY_WORKER_ENABLED=true.
 */
@Injectable()
export class PaymentExpiryWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PaymentExpiryWorker.name);
  private readonly workerId = `payment-expiry-${process.pid}`;
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(
    private readonly payments: PaymentsService,
    private readonly db: DatabaseService,
  ) {}

  onModuleInit(): void {
    if (process.env['PAYMENT_EXPIRY_WORKER_ENABLED'] !== 'true') {
      this.logger.log('Payment expiry worker is registered but disabled.');
      return;
    }

    const configuredInterval = Number(process.env['PAYMENT_EXPIRY_INTERVAL_MS']);
    const intervalMs = Number.isFinite(configuredInterval) && configuredInterval > 0
      ? Math.max(30_000, Math.min(3_600_000, Math.floor(configuredInterval)))
      : 300_000;

    this.timer = setInterval(() => {
      void this.poll();
    }, intervalMs);
    void this.poll();
    this.logger.warn(`Payment expiry worker enabled; polling every ${intervalMs}ms.`);
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async poll(): Promise<void> {
    if (this.running) return;
    this.running = true;

    let scanned = 0;
    let processed = 0;
    let failed = 0;

    try {
      await this.db.withActorContext(
        { actorKind: 'worker', workerId: this.workerId },
        async () => {
          const candidates = await this.payments.getStalePayments();
          scanned = candidates.length;

          // Keep the batch sequential and bounded by getStalePayments() so one
          // slow database transaction cannot fan out across the entire queue.
          for (const payment of candidates) {
            try {
              await this.payments.expirePayment(payment.id);
              processed += 1;
            } catch (error: any) {
              failed += 1;
              this.logger.error(
                `Payment expiry failed for ${payment.id}: ${error?.message || 'unknown error'}`,
              );
            }
          }
        },
      );

      if (scanned > 0) {
        this.logger.log(
          `Payment expiry cycle: scanned=${scanned}, processed=${processed}, failed=${failed}`,
        );
      }
    } catch (error: any) {
      this.logger.error(
        `Payment expiry cycle failed: ${error?.message || 'unknown error'}`,
      );
    } finally {
      this.running = false;
    }
  }
}
