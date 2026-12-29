import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { MerchantService } from './merchant.service';

/** Reclaims abandoned quarantine objects; deliberately disabled until retention is approved. */
@Injectable()
export class MerchantDocumentCleanupWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MerchantDocumentCleanupWorker.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(private readonly merchants: MerchantService) {}

  onModuleInit(): void {
    if (process.env['MERCHANT_DOCUMENT_CLEANUP_WORKER_ENABLED'] !== 'true') {
      this.logger.log('Merchant document cleanup worker is registered but disabled.');
      return;
    }
    const retentionDays = Number(process.env['MERCHANT_DOCUMENT_QUARANTINE_RETENTION_DAYS']);
    if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
      this.logger.error('Merchant document cleanup worker remains disabled: configure an approved retention period from 1 to 3650 days.');
      return;
    }
    const configured = Number(process.env['MERCHANT_DOCUMENT_CLEANUP_INTERVAL_MS']);
    const intervalMs = Number.isFinite(configured) && configured > 0
      ? Math.max(30_000, Math.min(3_600_000, Math.floor(configured)))
      : 300_000;
    this.timer = setInterval(() => { void this.poll(); }, intervalMs);
    this.logger.warn(`Merchant document cleanup worker enabled; retention=${retentionDays} days, interval=${intervalMs}ms.`);
  }

  onModuleDestroy(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  private async poll(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const result = await this.merchants.cleanupStaleDocumentUploadIntents();
      if (result.claimed > 0) this.logger.log(
        `Merchant document cleanup: claimed=${result.claimed}, cleaned=${result.cleaned}, committed=${result.committed}, retried=${result.retried}, failed=${result.failed}`,
      );
      if (result.failed > 0) this.logger.error(`Merchant document cleanup has ${result.failed} terminal failures requiring operator review.`);
    } catch (error: any) {
      this.logger.error(`Merchant document cleanup cycle failed: ${error?.message || 'unknown error'}`);
    } finally { this.running = false; }
  }
}
