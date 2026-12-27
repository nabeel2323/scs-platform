import { BadRequestException, Injectable, OnModuleInit, Optional } from '@nestjs/common';
import { DatabaseService } from '../../common/database/database.service';
import { Inject } from '@nestjs/common';
import { NOTIFICATION_REALTIME_EMITTER, NotificationRealtimeEmitter } from './notifications-realtime.port';
import { notifications, notificationPreferences, deviceTokens } from './notifications.schema';
import { eq, and, desc, isNull, sql } from 'drizzle-orm';
import crypto from 'node:crypto';

/**
 * Notifications service — template-driven, multi-channel, quiet-hours aware.
 *
 * Channels: SMS (two-provider failover), PUSH (FCM), IN_APP, WHATSAPP
 * Types: TRANSACTIONAL (always sent), PROMOTIONAL (opt-in), BEHAVIORAL (opt-in)
 * Quiet hours: 22:00–07:00 local for PROMOTIONAL/BEHAVIORAL
 *
 * Templates are rendered here. In production, these would be in a template registry
 * with localization support. For Phase 1, inline templates suffice.
 */
@Injectable()
export class NotificationsService implements OnModuleInit {
  constructor(
    private readonly db: DatabaseService,
    // Optional so isolated unit tests can build the service with just the DB.
    // The global RealtimeModule binds this port to RealtimeGateway without a
    // static service → gateway import cycle.
    @Optional() @Inject(NOTIFICATION_REALTIME_EMITTER)
    private readonly realtime?: NotificationRealtimeEmitter,
  ) {}

  onModuleInit() {
    // In production, this would start polling for PENDING notifications
    // For now, notifications are sent synchronously via send()
  }

  // ── Template Registry ────────────────────────────────────────

  private static readonly TEMPLATES: Record<string, NotificationTemplate> = {
    'order.submitted': {
      type: 'TRANSACTIONAL',
      channels: ['IN_APP', 'PUSH'],
      render: (data) => ({
        title: 'New Order Received',
        body: `Order #${String(data['orderId'] || '').slice(0, 8)} has been placed. Please review and accept.`,
      }),
    },
    'order.accepted': {
      type: 'TRANSACTIONAL',
      channels: ['IN_APP', 'PUSH'],
      render: (data) => ({
        title: 'Order Accepted',
        body: `Your order #${String(data['orderId'] || '').slice(0, 8)} has been accepted by the merchant.`,
      }),
    },
    'order.partially_accepted': {
      type: 'TRANSACTIONAL',
      channels: ['IN_APP', 'PUSH'],
      render: (data) => ({
        title: 'Order Partially Accepted',
        body: `Your order #${String(data['orderId'] || '').slice(0, 8)} has been partially accepted. Some items may be unavailable.`,
      }),
    },
    'order.rejected': {
      type: 'TRANSACTIONAL',
      channels: ['IN_APP', 'PUSH'],
      render: (data) => ({
        title: 'Order Rejected',
        body: `Your order #${String(data['orderId'] || '').slice(0, 8)} has been rejected. ${String(data['reason'] || '')}`,
      }),
    },
    'order.confirmed': {
      type: 'TRANSACTIONAL',
      channels: ['IN_APP'],
      render: (data) => ({
        title: 'Order Confirmed',
        body: `Your order #${String(data['orderId'] || '').slice(0, 8)} is being prepared.`,
      }),
    },
    'order.ready': {
      type: 'TRANSACTIONAL',
      channels: ['IN_APP', 'PUSH', 'SMS'],
      render: (data) => ({
        title: 'Order Ready',
        body: `Your order #${String(data['orderId'] || '').slice(0, 8)} is ready for pickup/delivery.`,
      }),
    },
    'order.delivered': {
      type: 'TRANSACTIONAL',
      channels: ['IN_APP', 'PUSH'],
      render: (data) => ({
        title: 'Order Delivered',
        body: `Your order #${String(data['orderId'] || '').slice(0, 8)} has been delivered. Please confirm receipt or raise a dispute within 72 hours.`,
      }),
    },
    'order.completed': {
      type: 'TRANSACTIONAL',
      channels: ['IN_APP'],
      render: (data) => ({
        title: 'Order Completed',
        body: `Your order #${String(data['orderId'] || '').slice(0, 8)} is now complete. Thank you for your purchase!`,
      }),
    },
    'order.cancelled': {
      type: 'TRANSACTIONAL',
      channels: ['IN_APP', 'PUSH'],
      render: (data) => ({
        title: 'Order Cancelled',
        body: `Your order #${String(data['orderId'] || '').slice(0, 8)} has been cancelled. ${String(data['reason'] || '')}`,
      }),
    },
    'verification.approved': {
      type: 'TRANSACTIONAL',
      channels: ['IN_APP', 'SMS'],
      render: () => ({
        title: 'Store Verified',
        body: 'Your store has been verified! You can now start listing products.',
      }),
    },
    'verification.rejected': {
      type: 'TRANSACTIONAL',
      channels: ['IN_APP'],
      render: (data) => ({
        title: 'Verification Update Needed',
        body: `Your verification was not approved. Reason: ${data['reason'] || 'Please review your submission.'}`,
      }),
    },
    'verification.revision': {
      type: 'TRANSACTIONAL',
      channels: ['IN_APP'],
      render: () => ({
        title: 'Verification Corrections Requested',
        body: 'Please review the requested corrections in your merchant dashboard and resubmit your verification.',
      }),
    },
    'org_update.approved': {
      type: 'TRANSACTIONAL',
      channels: ['IN_APP'],
      render: (data) => ({
        title: 'Organization Update Approved',
        body: `Your requested changes to ${data['orgName'] || 'your organization'} have been approved and applied.`,
      }),
    },
    'org_update.rejected': {
      type: 'TRANSACTIONAL',
      channels: ['IN_APP'],
      render: (data) => ({
        title: 'Organization Update Rejected',
        body: `Your requested changes to ${data['orgName'] || 'your organization'} were not approved. ${data['notes'] ? 'Notes: ' + data['notes'] : 'Please review and resubmit.'}`,
      }),
    },
    // P11 Product Governance notifications
    'product.submitted': {
      type: 'TRANSACTIONAL',
      channels: ['IN_APP'],
      render: (data) => ({
        title: 'Product Submitted for Review',
        body: `Product "${data['productTitle'] || ''}" has been submitted for review.`,
      }),
    },
    'product.approved': {
      type: 'TRANSACTIONAL',
      channels: ['IN_APP', 'PUSH'],
      render: (data) => ({
        title: 'Product Approved',
        body: `Your product "${data['productTitle'] || ''}" has been approved. You can now publish it.`,
      }),
    },
    'product.rejected': {
      type: 'TRANSACTIONAL',
      channels: ['IN_APP', 'PUSH', 'SMS'],
      render: (data) => ({
        title: 'Product Rejected',
        body: `Your product "${data['productTitle'] || ''}" was rejected. ${data['reason'] ? 'Reason: ' + data['reason'] : 'Please review and resubmit.'}`,
      }),
    },
    'product.published': {
      type: 'TRANSACTIONAL',
      channels: ['IN_APP'],
      render: (data) => ({
        title: 'Product Published',
        body: `Your product "${data['productTitle'] || ''}" is now live and visible to buyers.`,
      }),
    },
    'product.rereview': {
      type: 'TRANSACTIONAL',
      channels: ['IN_APP'],
      render: (data) => ({
        title: 'Product Sent for Re-review',
        body: `Your product "${data['productTitle'] || ''}" has been sent back for review due to content changes.`,
      }),
    },
    'promo.applied': {
      type: 'PROMOTIONAL',
      channels: ['IN_APP', 'PUSH'],
      render: (data) => ({
        title: 'Special Offer!',
        body: `Use code ${data['code']} for ${data['discount']}% off!`,
      }),
    },
  };

  // ── Send Notification ────────────────────────────────────────

  async send(userId: string, templateName: string, data: Record<string, unknown> = {}) {
    if (templateName === 'otp.login') {
      throw new BadRequestException(
        'OTP challenges must use the dedicated OTP delivery service and cannot be persisted as notifications',
      );
    }
    const template = NotificationsService.TEMPLATES[templateName];
    if (!template) {
      console.warn(`[Notifications] Unknown template: ${templateName}`);
      return;
    }

    // Quiet hours check for non-transactional
    if (template.type !== 'TRANSACTIONAL' && this.isQuietHours()) {
      // Queue for later — in production, schedule via Redis/Bull
      console.log(`[Notifications] Quiet hours — deferring ${templateName} for user ${userId}`);
      return;
    }

    const rendered = template.render(data);

    for (const channel of template.channels) {
      // Check preferences for non-transactional
      if (template.type !== 'TRANSACTIONAL') {
        const pref = await this.getPreference(userId, template.type, channel);
        if (pref && !pref['isEnabled']) continue;
      }

      const id = crypto.randomUUID();
      await this.db.db.insert(notifications).values({
        id,
        userId,
        type: template.type,
        channel,
        template: templateName,
        title: rendered.title,
        body: rendered.body,
        data,
        status: 'PENDING',
      });

      // Dispatch based on channel
      try {
        await this.dispatch(id, channel, userId, rendered, template.type);
      } catch (err: any) {
        await this.db.db
          .update(notifications)
          .set({
            status: 'FAILED',
            failureReason: err?.message || 'Unknown error',
            failedAt: new Date(),
          })
          .where(eq(notifications.id, id));
      }
    }
  }

  // ── Channel Dispatchers ──────────────────────────────────────

  private async dispatch(
    id: string,
    channel: string,
    userId: string,
    rendered: { title?: string; body: string },
    type: string,
  ) {
    switch (channel) {
      case 'SMS':
        await this.sendSms(id, userId, rendered.body);
        break;
      case 'PUSH':
        await this.sendPush(id, userId, rendered.title || '', rendered.body);
        break;
      case 'IN_APP':
        // In-app notifications are stored, then pushed live over the realtime
        // gateway so connected clients update without polling (WEB-B6). Clients
        // still fall back to REST /v1/notifications on (re)connect.
        await this.db.db
          .update(notifications)
          .set({ status: 'SENT', sentAt: new Date() })
          .where(eq(notifications.id, id));
        this.realtime?.emitNotification(userId, {
          id,
          type,
          title: rendered.title || '',
          body: rendered.body,
        });
        break;
      case 'WHATSAPP':
        await this.sendWhatsApp(id, userId, rendered.body);
        break;
    }
  }

  // External delivery channels remain explicitly unavailable until real provider
  // adapters are configured. Never fabricate provider message IDs or mark a stub SENT.
  private async markNotConfigured(notificationId: string, provider: string, reason: string) {
    await this.db.db
      .update(notifications)
      .set({
        status: 'NOT_CONFIGURED',
        provider,
        failureReason: reason,
        failedAt: new Date(),
      })
      .where(eq(notifications.id, notificationId));
  }

  private async sendSms(notificationId: string, _userId: string, _body: string) {
    await this.markNotConfigured(notificationId, 'sms-unconfigured', 'SMS_PROVIDER_NOT_CONFIGURED');
  }

  private async sendPush(notificationId: string, userId: string, _title: string, _body: string) {
    const tokens = await this.db.db
      .select()
      .from(deviceTokens)
      .where(and(eq(deviceTokens.userId, userId), eq(deviceTokens.isActive, true)));

    await this.markNotConfigured(
      notificationId,
      'fcm-unconfigured',
      tokens.length === 0 ? 'PUSH_NO_ACTIVE_DEVICE_TOKEN' : 'PUSH_PROVIDER_NOT_CONFIGURED',
    );
  }

  private async sendWhatsApp(notificationId: string, _userId: string, _body: string) {
    await this.markNotConfigured(
      notificationId,
      'whatsapp-unconfigured',
      'WHATSAPP_PROVIDER_NOT_CONFIGURED',
    );
  }

  /**
   * Persist one in-app notification from an allowlisted transactional outbox event.
   * The unique (user, source event, channel) key makes retries idempotent.
   * Realtime emission is deliberately separate so callers can emit only after
   * the transaction that also acknowledges the outbox event has committed.
   */
  async sendInAppFromOutbox(
    userId: string,
    templateName: string,
    data: Record<string, unknown>,
    sourceEventId: string,
  ) {
    const template = NotificationsService.TEMPLATES[templateName];
    if (!template || template.type !== 'TRANSACTIONAL') {
      throw new Error(`Unsupported transactional notification template: ${templateName}`);
    }
    const rendered = template.render(data);
    const id = crypto.randomUUID();
    const inserted = await this.db.db
      .insert(notifications)
      .values({
        id,
        userId,
        type: template.type,
        channel: 'IN_APP',
        template: templateName,
        title: rendered.title || null,
        body: rendered.body,
        data,
        sourceEventId,
        status: 'SENT',
        sentAt: new Date(),
      })
      .onConflictDoNothing({
        target: [notifications.userId, notifications.sourceEventId, notifications.channel],
      })
      .returning({ id: notifications.id });

    return inserted.length === 1
      ? { created: true, id, type: template.type, title: rendered.title || '', body: rendered.body }
      : { created: false, id: null, type: template.type, title: rendered.title || '', body: rendered.body };
  }

  /** Best-effort realtime hint; the durable notification is already committed. */
  emitNotificationFromOutbox(
    userId: string,
    notification: { id: string; type: string; title: string; body: string },
  ) {
    try {
      this.realtime?.emitNotification(userId, notification);
    } catch {
      // REST notification history remains authoritative if realtime is unavailable.
    }
  }

  // ── Preferences ──────────────────────────────────────────────

  async getPreference(userId: string, type: string, channel: string) {
    const rows = await this.db.db
      .select()
      .from(notificationPreferences)
      .where(
        and(
          eq(notificationPreferences.userId, userId),
          eq(notificationPreferences.type, type),
          eq(notificationPreferences.channel, channel),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  async getPreferences(userId: string) {
    return this.db.db
      .select()
      .from(notificationPreferences)
      .where(eq(notificationPreferences.userId, userId));
  }

  async updatePreference(userId: string, type: string, channel: string, isEnabled: boolean) {
    const existing = await this.getPreference(userId, type, channel);
    if (existing) {
      await this.db.db
        .update(notificationPreferences)
        .set({ isEnabled, updatedAt: new Date() })
        .where(eq(notificationPreferences.id, existing['id']));
    } else {
      await this.db.db.insert(notificationPreferences).values({
        id: crypto.randomUUID(),
        userId,
        type,
        channel,
        isEnabled,
      });
    }
    return this.getPreferences(userId);
  }

  // ── Device Tokens ────────────────────────────────────────────

  async registerDeviceToken(userId: string, token: string, platform: string, appVersion?: string) {
    const existingRows = await this.db.db
      .select()
      .from(deviceTokens)
      .where(and(eq(deviceTokens.userId, userId), eq(deviceTokens.token, token)))
      .limit(1);
    const existing = existingRows[0] ?? null;

    if (existing) {
      await this.db.db
        .update(deviceTokens)
        .set({
          isActive: true,
          appVersion: appVersion || existing['appVersion'],
          lastSeenAt: new Date(),
        })
        .where(eq(deviceTokens.id, existing['id']));
    } else {
      await this.db.db.insert(deviceTokens).values({
        id: crypto.randomUUID(),
        userId,
        token,
        platform,
        appVersion: appVersion || null,
      });
    }
    return { success: true };
  }

  async unregisterDeviceToken(userId: string, token: string) {
    await this.db.db
      .update(deviceTokens)
      .set({ isActive: false })
      .where(and(eq(deviceTokens.userId, userId), eq(deviceTokens.token, token)));
    return { success: true };
  }

  async listDeviceTokens(userId: string) {
    return this.db.db
      .select()
      .from(deviceTokens)
      .where(and(eq(deviceTokens.userId, userId), eq(deviceTokens.isActive, true)))
      .orderBy(desc(deviceTokens.lastSeenAt));
  }

  // ── Queries ──────────────────────────────────────────────────

  async listNotifications(userId: string, limit = 50, offset = 0) {
    return this.db.db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, userId),
          // The web bell and mobile in-app screen surface user-readable items only.
          // Other channels (PUSH, SMS, WHATSAPP) exist as delivery-tracking rows
          // for outbound dispatch and would otherwise duplicate a logical event
          // whenever a template declares multiple channels (e.g. order.submitted
          // fans to ['IN_APP', 'PUSH'] and would show "New Order Received" twice
          // in the bell for a single checkout).
          eq(notifications.channel, 'IN_APP'),
        ),
      )
      .orderBy(desc(notifications.createdAt))
      .limit(limit)
      .offset(offset);
  }

  async getUnreadCount(userId: string) {
    const result = await this.db.db
      .select({ count: sql<number>`count(*)` })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, userId),
          isNull(notifications.readAt),
          // Same rationale as listNotifications: the badge counts visible bell
          // items, not outbound delivery attempts.
          eq(notifications.channel, 'IN_APP'),
        ),
      );
    return result[0]?.count || 0;
  }

  async markAsRead(notificationId: string, userId: string) {
    const rows = await this.db.db
      .select()
      .from(notifications)
      .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
      .limit(1);
    if (!rows[0]) return { success: false };

    await this.db.db
      .update(notifications)
      .set({ readAt: new Date(), status: 'READ' })
      .where(eq(notifications.id, notificationId));
    return { success: true };
  }

  async markAsUnread(notificationId: string, userId: string) {
    const rows = await this.db.db
      .select()
      .from(notifications)
      .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
      .limit(1);
    if (!rows[0]) return { success: false };

    await this.db.db
      .update(notifications)
      .set({ readAt: null, status: 'SENT' })
      .where(eq(notifications.id, notificationId));
    return { success: true };
  }

  async markAllAsRead(userId: string) {
    await this.db.db
      .update(notifications)
      .set({ readAt: new Date(), status: 'READ' })
      .where(
        and(
          eq(notifications.userId, userId),
          isNull(notifications.readAt),
          // Only touch bell-visible rows. Marking a PUSH/SMS delivery-tracking
          // row as "read" would corrupt its outbound-audit semantics.
          eq(notifications.channel, 'IN_APP'),
        ),
      );
    return { success: true };
  }

  // ── Quiet Hours ──────────────────────────────────────────────

  private isQuietHours(): boolean {
    const now = new Date();
    const hour = now.getHours();
    // 22:00–07:00 local time
    return hour >= 22 || hour < 7;
  }
}

// ── Types ────────────────────────────────────────────────────────

interface NotificationTemplate {
  type: 'TRANSACTIONAL' | 'PROMOTIONAL' | 'BEHAVIORAL';
  channels: string[];
  render: (data: Record<string, unknown>) => { title?: string; body: string };
}
