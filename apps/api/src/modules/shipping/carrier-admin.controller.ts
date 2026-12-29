import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  HttpCode,
  Logger,
  BadRequestException,
  ConflictException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { eq, and, or, isNull, inArray, lt, desc, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  CurrentUser,
  JwtPayload,
  RequirePermission,
} from '../../common/guards/current-user.decorator';
import { assertActiveOrgMembership, isTenantPrivileged } from '../../common/tenant-scope';
import {
  CarrierCredentialsService,
  CreateCarrierCredentialInput,
} from './carrier-credentials.service';
import {
  CarrierConfigurationsService,
  CreateCarrierConfigurationInput,
  UpdateCarrierConfigurationInput,
} from './carrier-configurations.service';
import { CarrierReconciliationService } from './carrier-reconciliation.service';
import { AuditService } from '../audit/audit.service';
import { DatabaseService } from '../../common/database/database.service';
import { shipments, shipmentEvents } from '../orders/shipment.schema';
import { orders } from '../orders/orders.schema';
import { stores } from '../merchant/merchant.schema';
import { outboxEvents } from '../audit/audit.schema';
import { shipmentLabels } from './shipping.schema';

/**
 * CarrierAdminController — M7.2.3-A + M7.2.3-C carrier management & recovery.
 *
 * Endpoints:
 *   Carrier Credentials:
 *     GET    /v1/carrier/credentials?orgId=            — list (masked)
 *     GET    /v1/carrier/credentials/:id               — get (masked)
 *     POST   /v1/carrier/credentials                    — create
 *     POST   /v1/carrier/credentials/:id/deactivate     — soft-delete
 *
 *   Carrier Configurations:
 *     GET    /v1/carrier/configurations?orgId=          — list
 *     GET    /v1/carrier/configurations/:id             — get
 *     POST   /v1/carrier/configurations                 — create
 *     PATCH  /v1/carrier/configurations/:id             — update
 *     POST   /v1/carrier/configurations/:id/deactivate  — soft-delete
 *
 *   M7.2.3-C Recovery:
 *     POST   /v1/carrier/shipments/:id/recover          — trigger reconciliation
 *     GET    /v1/carrier/recovery/queue                  — list shipments needing recovery
 *
 * SECURITY:
 *   - Plaintext credentials NEVER appear in responses.
 *   - Only SUPER_ADMIN/ADMIN can manage credentials.
 *   - Merchant owners can manage configurations (with org-scoping).
 *   - Org A cannot access Org B's data.
 *   - Recovery requires admin:shipping:recovery permission.
 *   - Recovery is auditable (creates audit_log entry).
 *   - Recovery does not expose credentials.
 *   - Recovery creates a controlled reconciliation request (not a blind retry).
 */
@Controller('carrier')
@UseGuards(JwtAuthGuard)
export class CarrierAdminController {
  private readonly logger = new Logger(CarrierAdminController.name);

  constructor(
    private readonly credentials: CarrierCredentialsService,
    private readonly configurations: CarrierConfigurationsService,
    private readonly reconciliation: CarrierReconciliationService,
    private readonly audit: AuditService,
    private readonly db: DatabaseService,
  ) {}

  // ── Credentials ───────────────────────────────────────────────────────

  @Get('credentials')
  @UseGuards(PermissionsGuard)
  @RequirePermission('admin:carrier:read')
  async listCredentials(@CurrentUser() user: JwtPayload, @Query('orgId') orgId: string) {
    const caller = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };
    const items = await this.credentials.listForOrg(orgId, caller);
    return { credentials: items };
  }

  @Get('credentials/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermission('admin:carrier:read')
  async getCredential(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const caller = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };
    return this.credentials.getById(id, caller);
  }

  @Post('credentials')
  @UseGuards(PermissionsGuard)
  @RequirePermission('admin:carrier:write')
  async createCredential(
    @CurrentUser() user: JwtPayload,
    @Body() body: CreateCarrierCredentialInput,
  ) {
    const caller = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };
    return this.credentials.create(body, caller);
  }

  @Post('credentials/:id/deactivate')
  @UseGuards(PermissionsGuard)
  @RequirePermission('admin:carrier:write')
  @HttpCode(200)
  async deactivateCredential(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const caller = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };
    return this.credentials.deactivate(id, caller);
  }

  // ── Configurations ────────────────────────────────────────────────────

  @Get('configurations')
  @UseGuards(PermissionsGuard)
  @RequirePermission('admin:carrier:read')
  async listConfigurations(@CurrentUser() user: JwtPayload, @Query('orgId') orgId: string) {
    const caller = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };
    const items = await this.configurations.listForOrg(orgId, caller);
    return { configurations: items };
  }

  @Get('configurations/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermission('admin:carrier:read')
  async getConfiguration(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const caller = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };
    return this.configurations.getById(id, caller);
  }

  @Post('configurations')
  @UseGuards(PermissionsGuard)
  @RequirePermission('admin:carrier:write')
  async createConfiguration(
    @CurrentUser() user: JwtPayload,
    @Body() body: CreateCarrierConfigurationInput,
  ) {
    const caller = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };
    return this.configurations.create(body, caller);
  }

  @Patch('configurations/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermission('admin:carrier:write')
  async updateConfiguration(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: UpdateCarrierConfigurationInput,
  ) {
    const caller = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };
    return this.configurations.update(id, body, caller);
  }

  @Post('configurations/:id/deactivate')
  @UseGuards(PermissionsGuard)
  @RequirePermission('admin:carrier:write')
  @HttpCode(200)
  async deactivateConfiguration(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const caller = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };
    return this.configurations.deactivate(id, caller);
  }

  // ── M7.2.3-C Recovery Endpoints ────────────────────────────────────────

  /**
   * POST /v1/carrier/shipments/:id/recover
   *
   * Trigger reconciliation for a single shipment.
   * This does NOT blindly retry — it runs the reconciliation engine which
   * determines the correct action (recover, retry-safe, defer).
   *
   * RBAC: admin:shipping:recovery
   * M7.2.4-A Org-scoped: shipment → store → org chain verified against caller's activeOrg.
   *   Cross-tenant requests return 404 (not 403) to avoid revealing existence.
   *   SUPER_ADMIN bypasses via isTenantPrivileged().
   * Auditable: creates audit_log entry.
   */
  @Post('shipments/:id/recover')
  @UseGuards(PermissionsGuard)
  @RequirePermission('admin:shipping:recovery')
  @HttpCode(200)
  async recoverShipment(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const caller = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };
    const actorContext = {
      actorKind: 'user' as const,
      actorId: user.sub,
      actorRole: user.role,
      activeOrgId: typeof user.activeOrg === 'string' ? user.activeOrg : null,
    };

    // Read, authorize, mark ADMIN_TRIGGERED and re-read in one short user scope.
    const { shipment, freshShipment } = await this.db.withActorContext(actorContext, async () => {
      const shipment = await this.db.db.query.shipments.findFirst({
        where: eq(shipments.id, id),
      });
      if (!shipment) throw new NotFoundException(`Shipment ${id} not found`);

      // The order and store are independent shipment FKs. Validate their
      // relationship before tenant authorization or privileged-role bypass.
      const [store, order] = await Promise.all([
        this.db.db.query.stores.findFirst({
          where: eq(stores.id, shipment.storeId),
          columns: { orgId: true },
        }),
        this.db.db.query.orders.findFirst({
          where: eq(orders.id, shipment.orderId),
          columns: { storeId: true },
        }),
      ]);
      if (!store?.orgId || !order || order.storeId !== shipment.storeId) {
        throw new NotFoundException(`Shipment ${id} not found`);
      }

      if (!isTenantPrivileged(caller)) {
        if (!user.activeOrg || store.orgId !== user.activeOrg) {
          throw new NotFoundException(`Shipment ${id} not found`);
        }
        await assertActiveOrgMembership(this.db, caller, store.orgId);
      }

      const recoverableCreateStatuses = ['PENDING', 'IN_PROGRESS', 'FAILED', 'RECOVERY_REQUIRED'];
      const recoverableCancelStatuses = ['UNKNOWN', 'RECONCILIATION_REQUIRED'];
      const isCreateRecoverable = recoverableCreateStatuses.includes(shipment.carrierCreateStatus || '');
      const isCancelRecoverable = recoverableCancelStatuses.includes(shipment.carrierCancelStatus || '');
      if (!isCreateRecoverable && !isCancelRecoverable) {
        throw new NotFoundException(`Shipment ${id} not found`);
      }

      await this.db.db
        .update(shipments)
        .set({
          recoveryStatus: 'ADMIN_TRIGGERED',
          nextReconciliationAt: new Date(),
          updatedAt: new Date(),
        })
        .where(and(eq(shipments.id, id), eq(shipments.storeId, shipment.storeId)));

      const freshShipment = await this.db.db.query.shipments.findFirst({
        where: eq(shipments.id, id),
      });
      if (!freshShipment) throw new NotFoundException(`Shipment ${id} not found`);
      return { shipment, freshShipment };
    });

    // Carrier tracking/network work must never hold the user transaction open.
    const result = await this.reconciliation.reconcileShipment(freshShipment);

    await this.db.withActorContext(
      {
        actorKind: 'audit',
        actorId: user.sub,
        actorRole: user.role,
        activeOrgId: typeof user.activeOrg === 'string' ? user.activeOrg : null,
      },
      () => this.audit.record({
        actorType: AuditService.actorTypeForRole(user.role),
        actorId: user.sub,
        action: 'carrier.shipment.recover',
        resource: 'shipments',
        resourceId: id,
        orgId: user.activeOrg || undefined,
        metadata: {
          outcome: result.outcome,
          detail: result.detail,
          previousCreateStatus: shipment.carrierCreateStatus,
          previousCancelStatus: shipment.carrierCancelStatus,
          previousRecoveryStatus: shipment.recoveryStatus,
        },
      }),
    );

    this.logger.log(
      `Admin recovery triggered for shipment ${id} by ${user.sub}: ${result.outcome}`,
    );

    return {
      shipmentId: id,
      outcome: result.outcome,
      detail: result.detail,
    };
  }
  /**
   * POST /v1/carrier/shipments/:id/cancel-resolution
   *
   * Record an operator-verified carrier cancellation outcome. This endpoint
   * never contacts the carrier and never blindly retries an uncertain request.
   */
  @Post('shipments/:id/cancel-resolution')
  @UseGuards(PermissionsGuard)
  @RequirePermission('admin:shipping:recovery')
  @HttpCode(200)
  async resolveShipmentCancellation(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: { resolution?: 'CANCELLED' | 'NOT_CANCELLED'; evidence?: string },
  ) {
    if (body?.resolution !== 'CANCELLED' && body?.resolution !== 'NOT_CANCELLED') {
      throw new BadRequestException('A verified cancellation resolution is required');
    }
    const evidence = typeof body.evidence === 'string' ? body.evidence.trim() : '';
    if (evidence.length < 10 || evidence.length > 1000) {
      throw new BadRequestException('Provide 10–1000 characters of verification evidence');
    }

    const caller = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };
    const staleBefore = new Date(Date.now() - 10 * 60 * 1000);
    const actorContext = {
      actorKind: 'user' as const,
      actorId: user.sub,
      actorRole: user.role,
      activeOrgId: typeof user.activeOrg === 'string' ? user.activeOrg : null,
    };

    const result = await this.db.withActorContext(actorContext, async () => {
      const shipment = await this.db.db.query.shipments.findFirst({
        where: eq(shipments.id, id),
      });
      if (!shipment) throw new NotFoundException('Shipment not found');

      const [store, order] = await Promise.all([
        this.db.db.query.stores.findFirst({
          where: eq(stores.id, shipment.storeId),
          columns: { orgId: true },
        }),
        this.db.db.query.orders.findFirst({
          where: eq(orders.id, shipment.orderId),
          columns: { storeId: true },
        }),
      ]);
      if (!store?.orgId || !order || order.storeId !== shipment.storeId) {
        throw new NotFoundException('Shipment not found');
      }
      if (!isTenantPrivileged(caller)) {
        if (!user.activeOrg || store.orgId !== user.activeOrg) {
          throw new NotFoundException('Shipment not found');
        }
        await assertActiveOrgMembership(this.db, caller, store.orgId);
      }

      const eligibleClaim = or(
        eq(shipments.shipmentCancelStatus, 'UNKNOWN'),
        eq(shipments.shipmentCancelStatus, 'FAILED'),
        and(
          eq(shipments.shipmentCancelStatus, 'IN_PROGRESS'),
          lt(shipments.shipmentCancelAttemptedAt, staleBefore),
        ),
      );
      const completedAt = new Date();
      const localCancelled = body.resolution === 'CANCELLED';
      const updated = await this.db.db.update(shipments)
        .set({
          shipmentCancelStatus: localCancelled ? 'SUCCESS' : 'FAILED',
          shipmentCancelError: localCancelled ? null : 'Admin verified carrier shipment was not cancelled.',
          shipmentCancelAttemptedAt: completedAt,
          ...(localCancelled && !shipment.cancelledAt ? {
            cancelledAt: completedAt,
            cancellationReason: `Carrier cancellation verified by admin: ${evidence.slice(0, 180)}`,
            status: 'CANCELLED',
          } : {}),
          updatedAt: completedAt,
        })
        .where(and(eq(shipments.id, id), eq(shipments.storeId, shipment.storeId), eligibleClaim))
        .returning({ id: shipments.id });
      if (updated.length !== 1) {
        throw new ConflictException('Shipment cancellation is not eligible for manual resolution');
      }

      await this.db.db.insert(shipmentEvents).values({
        id: randomUUID(),
        shipmentId: id,
        eventType: localCancelled ? 'CARRIER_CANCEL_CONFIRMED' : 'CARRIER_CANCEL_REJECTED',
        actorUserId: user.sub,
        actorType: 'ADMIN',
        notes: evidence,
        metadata: {
          resolution: body.resolution,
          previousStatus: shipment.shipmentCancelStatus,
          previousLocalCancelledAt: shipment.cancelledAt,
          manuallyResolved: true,
        },
      });
      return {
        shipmentId: id,
        resolution: body.resolution,
        shipmentCancelStatus: localCancelled ? 'SUCCESS' : 'FAILED',
        localShipmentCancelled: localCancelled,
      };
    });

    await this.audit.record({
      actorType: AuditService.actorTypeForRole(user.role),
      actorId: user.sub,
      action: 'carrier.shipment.cancel.resolve',
      resource: 'shipments',
      resourceId: id,
      orgId: user.activeOrg || undefined,
      metadata: {
        resolution: body.resolution,
        evidence,
        source: 'manual-carrier-verification',
      },
    });
    return result;
  }


  /**
   * POST /v1/carrier/shipments/:id/pickup-cancel-resolution
   *
   * Record an operator-verified pickup cancellation outcome. This is separate
   * from shipment cancellation: a pickup result must never mark the shipment
   * itself CANCELLED. No carrier request is made by this endpoint.
   */
  @Post('shipments/:id/pickup-cancel-resolution')
  @UseGuards(PermissionsGuard)
  @RequirePermission('admin:shipping:recovery')
  @HttpCode(200)
  async resolvePickupCancellation(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: { resolution?: 'CANCELLED' | 'NOT_CANCELLED'; evidence?: string },
  ) {
    if (body?.resolution !== 'CANCELLED' && body?.resolution !== 'NOT_CANCELLED') {
      throw new BadRequestException('A verified pickup cancellation resolution is required');
    }
    const evidence = typeof body.evidence === 'string' ? body.evidence.trim() : '';
    if (evidence.length < 10 || evidence.length > 1000) {
      throw new BadRequestException('Provide 10–1000 characters of verification evidence');
    }

    const caller = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };
    const staleBefore = new Date(Date.now() - 10 * 60 * 1000);
    const result = await this.db.withActorContext(
      {
        actorKind: 'user',
        actorId: user.sub,
        actorRole: user.role,
        activeOrgId: typeof user.activeOrg === 'string' ? user.activeOrg : null,
      },
      async () => {
        const shipment = await this.db.db.query.shipments.findFirst({
          where: eq(shipments.id, id),
        });
        if (!shipment) throw new NotFoundException('Shipment not found');

        const [store, order] = await Promise.all([
          this.db.db.query.stores.findFirst({
            where: eq(stores.id, shipment.storeId),
            columns: { orgId: true },
          }),
          this.db.db.query.orders.findFirst({
            where: eq(orders.id, shipment.orderId),
            columns: { storeId: true },
          }),
        ]);
        if (!store?.orgId || !order || order.storeId !== shipment.storeId) {
          throw new NotFoundException('Shipment not found');
        }
        if (!isTenantPrivileged(caller)) {
          if (!user.activeOrg || store.orgId !== user.activeOrg) {
            throw new NotFoundException('Shipment not found');
          }
          await assertActiveOrgMembership(this.db, caller, store.orgId);
        }

        const eligibleClaim = or(
          inArray(shipments.carrierCancelStatus, [
            'UNKNOWN',
            'RECONCILIATION_REQUIRED',
            'FAILED',
          ] as any),
          and(
            eq(shipments.carrierCancelStatus, 'IN_PROGRESS'),
            lt(shipments.carrierCancelAttemptedAt, staleBefore),
          ),
        );
        const completedAt = new Date();
        const cancelled = body.resolution === 'CANCELLED';
        const updated = await this.db.db.update(shipments)
          .set({
            carrierCancelStatus: cancelled ? 'SUCCEEDED' : 'FAILED',
            carrierCancelError: cancelled ? null : 'Admin verified carrier pickup was not cancelled.',
            carrierCancelErrorClass: cancelled ? null : 'manual_verification',
            carrierCancelAttemptedAt: completedAt,
            updatedAt: completedAt,
          })
          .where(and(
            eq(shipments.id, id),
            eq(shipments.storeId, shipment.storeId),
            eligibleClaim,
          ))
          .returning({ id: shipments.id });
        if (updated.length !== 1) {
          throw new ConflictException('Pickup cancellation is not eligible for manual resolution');
        }

        await this.db.db.insert(shipmentEvents).values({
          id: randomUUID(),
          shipmentId: id,
          eventType: cancelled ? 'CARRIER_PICKUP_CANCEL_CONFIRMED' : 'CARRIER_PICKUP_CANCEL_REJECTED',
          actorUserId: user.sub,
          actorType: 'ADMIN',
          notes: evidence,
          metadata: {
            resolution: body.resolution,
            previousStatus: shipment.carrierCancelStatus,
            manuallyResolved: true,
            operation: 'pickup-cancellation',
          },
        });
        return {
          shipmentId: id,
          resolution: body.resolution,
          carrierCancelStatus: cancelled ? 'SUCCEEDED' : 'FAILED',
          localShipmentCancelled: false,
        };
      },
    );

    await this.audit.record({
      actorType: AuditService.actorTypeForRole(user.role),
      actorId: user.sub,
      action: 'carrier.pickup.cancel.resolve',
      resource: 'shipments',
      resourceId: id,
      orgId: user.activeOrg || undefined,
      metadata: {
        resolution: body.resolution,
        evidence,
        source: 'manual-carrier-verification',
      },
    });
    return result;
  }


  @Get('labels/recovery/queue')
  @UseGuards(PermissionsGuard)
  @RequirePermission('admin:shipping:recovery')
  async getLabelRecoveryQueue(@CurrentUser() user: JwtPayload, @Query('limit') limit?: string) {
    const maxItems = Math.min(parseInt(limit || '50', 10) || 50, 200);
    const caller = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };
    if (!isTenantPrivileged(caller) && !user.activeOrg) {
      throw new ForbiddenException('An active organization is required to view label recovery');
    }
    return this.db.withActorContext(
      {
        actorKind: 'user',
        actorId: user.sub,
        actorRole: user.role,
        activeOrgId: typeof user.activeOrg === 'string' ? user.activeOrg : null,
      },
      async () => {
        if (!isTenantPrivileged(caller)) {
          await assertActiveOrgMembership(this.db, caller, user.activeOrg as string);
        }
        const queue = await this.db.db
          .select({
            eventId: outboxEvents.id,
            shipmentId: shipments.id,
            storeId: shipments.storeId,
            providerKey: sql<string>`COALESCE(${outboxEvents.payload}->>'labelGenerationProviderKey', ${outboxEvents.metadata}->>'providerKey')`,
            attempts: outboxEvents.attempts,
            lastError: outboxEvents.lastError,
            createdAt: outboxEvents.createdAt,
          })
          .from(outboxEvents)
          .innerJoin(shipments, eq(shipments.id, outboxEvents.aggregateId))
          .innerJoin(orders, and(eq(orders.id, shipments.orderId), eq(orders.storeId, shipments.storeId)))
          .innerJoin(stores, eq(stores.id, shipments.storeId))
          .where(and(
            eq(outboxEvents.eventType, 'shipping.carrier.label'),
            eq(outboxEvents.status, 'DEAD_LETTER'),
            sql`${outboxEvents.payload}->>'labelGenerationAttempted' = 'true'`,
            isTenantPrivileged(caller) ? undefined : eq(stores.orgId, user.activeOrg as string),
          ))
          .orderBy(desc(outboxEvents.createdAt))
          .limit(maxItems);
        return { queue, count: queue.length, limit: maxItems };
      },
    );
  }

  @Post('labels/recovery/:eventId/authorize-retry')
  @UseGuards(PermissionsGuard)
  @RequirePermission('admin:shipping:recovery')
  @HttpCode(200)
  async authorizeLabelRetry(
    @CurrentUser() user: JwtPayload,
    @Param('eventId') eventId: string,
    @Body() body: { resolution?: 'CONFIRMED_NOT_GENERATED'; evidence?: string },
  ) {
    if (body?.resolution !== 'CONFIRMED_NOT_GENERATED') {
      throw new BadRequestException('Confirm that the carrier did not generate the label');
    }
    const evidence = typeof body.evidence === 'string' ? body.evidence.trim() : '';
    if (evidence.length < 10 || evidence.length > 1000) {
      throw new BadRequestException('Provide 10–1000 characters of verification evidence');
    }
    const caller = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };
    const result = await this.db.withActorContext(
      {
        actorKind: 'user',
        actorId: user.sub,
        actorRole: user.role,
        activeOrgId: typeof user.activeOrg === 'string' ? user.activeOrg : null,
      },
      async () => this.db.db.transaction(async (tx) => {
        const [event] = await tx.select({
          id: outboxEvents.id,
          eventType: outboxEvents.eventType,
          aggregateId: outboxEvents.aggregateId,
          payload: outboxEvents.payload,
          status: outboxEvents.status,
          attempts: outboxEvents.attempts,
        }).from(outboxEvents)
          .where(eq(outboxEvents.id, eventId))
          .for('update')
          .limit(1);
        const payload = event?.payload && typeof event.payload === 'object' && !Array.isArray(event.payload)
          ? event.payload as Record<string, unknown>
          : {};
        if (
          !event ||
          event.eventType !== 'shipping.carrier.label' ||
          event.status !== 'DEAD_LETTER' ||
          payload['labelGenerationAttempted'] !== true
        ) {
          throw new ConflictException('Label event is not awaiting manual recovery');
        }
        if (!event.aggregateId) throw new NotFoundException('Shipment not found');

        const [shipment] = await tx.select({
          id: shipments.id,
          storeId: shipments.storeId,
          orderId: shipments.orderId,
          shippingProviderKey: shipments.shippingProviderKey,
          carrierShipmentId: shipments.carrierShipmentId,
        }).from(shipments).where(eq(shipments.id, event.aggregateId)).limit(1);
        if (!shipment) throw new NotFoundException('Shipment not found');

        const [store] = await tx.select({ orgId: stores.orgId })
          .from(stores).where(eq(stores.id, shipment.storeId)).limit(1);
        const [order] = await tx.select({ storeId: orders.storeId })
          .from(orders).where(eq(orders.id, shipment.orderId)).limit(1);
        if (!store?.orgId || !order || order.storeId !== shipment.storeId) {
          throw new NotFoundException('Shipment not found');
        }
        if (!isTenantPrivileged(caller)) {
          if (!user.activeOrg || store.orgId !== user.activeOrg) {
            throw new NotFoundException('Shipment not found');
          }
          await assertActiveOrgMembership(this.db, caller, store.orgId);
        }

        const [existingLabel] = await tx.select({ id: shipmentLabels.id })
          .from(shipmentLabels)
          .where(and(eq(shipmentLabels.shipmentId, shipment.id), eq(shipmentLabels.isVoid, false)))
          .limit(1);
        if (existingLabel) {
          throw new ConflictException('A usable label is already attached to this shipment');
        }
        const providerKey = typeof payload['labelGenerationProviderKey'] === 'string'
          ? payload['labelGenerationProviderKey']
          : null;
        if (!providerKey || providerKey !== (shipment.shippingProviderKey || 'manual-driver')) {
          throw new ConflictException('The shipment provider changed; manual retry is not safe');
        }
        if (!shipment.carrierShipmentId) {
          throw new ConflictException('The carrier shipment no longer exists; manual retry is not safe');
        }

        const authorizedAt = new Date();
        const updated = await tx.update(outboxEvents).set({
          status: 'PENDING',
          attempts: 0,
          lastError: null,
          nextAttemptAt: authorizedAt,
          lockedAt: null,
          lockedBy: null,
          payload: sql`(${outboxEvents.payload} - 'labelGenerationAttempted' - 'labelGenerationProviderKey') || ${JSON.stringify({
            manualRetryAuthorizedBy: user.sub,
            manualRetryAuthorizedAt: authorizedAt.toISOString(),
          })}::jsonb`,
        }).where(and(
          eq(outboxEvents.id, eventId),
          eq(outboxEvents.status, 'DEAD_LETTER'),
          sql`${outboxEvents.payload}->>'labelGenerationAttempted' = 'true'`,
        )).returning({ id: outboxEvents.id });
        if (updated.length !== 1) {
          throw new ConflictException('Label event changed before manual retry authorization');
        }
        return {
          eventId,
          shipmentId: shipment.id,
          providerKey,
          status: 'RETRY_AUTHORIZED',
          previousAttempts: event.attempts,
          orgId: store.orgId,
        };
      }),
    );
    await this.audit.record({
      actorType: AuditService.actorTypeForRole(user.role),
      actorId: user.sub,
      action: 'carrier.label.retry.authorize',
      resource: 'outbox_events',
      resourceId: eventId,
      orgId: result.orgId,
      metadata: {
        shipmentId: result.shipmentId,
        providerKey: result.providerKey,
        resolution: body.resolution,
        evidence,
        previousAttempts: result.previousAttempts,
        source: 'manual-carrier-verification',
      },
    });
    return {
      eventId: result.eventId,
      shipmentId: result.shipmentId,
      providerKey: result.providerKey,
      status: result.status,
    };
  }

  /**
   * GET /v1/carrier/recovery/queue
   *
   * List shipments needing recovery (RECOVERY_REQUIRED or stuck PENDING/IN_PROGRESS).
   *
   * RBAC: admin:shipping:recovery
   * M7.2.4-A Phase 7: Tenant isolated — org admins see only their org's shipments.
   *   SUPER_ADMIN sees all (via isTenantPrivileged bypass).
   */
  @Get('recovery/queue')
  @UseGuards(PermissionsGuard)
  @RequirePermission('admin:shipping:recovery')
  async getRecoveryQueue(@CurrentUser() user: JwtPayload, @Query('limit') limit?: string) {
    const maxItems = Math.min(parseInt(limit || '50', 10) || 50, 200);
    const caller = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };
    if (!isTenantPrivileged(caller) && !user.activeOrg) {
      throw new ForbiddenException(
        'An active organization is required to view the recovery queue',
      );
    }

    return this.db.withActorContext(
      {
        actorKind: 'user',
        actorId: user.sub,
        actorRole: user.role,
        activeOrgId: typeof user.activeOrg === 'string' ? user.activeOrg : null,
      },
      async () => {
        let orgStoreIds: string[] | null = null;
        if (!isTenantPrivileged(caller)) {
          await assertActiveOrgMembership(this.db, caller, user.activeOrg as string);
          const storeRows = await this.db.db.query.stores.findMany({
            where: eq(stores.orgId, user.activeOrg as string),
            columns: { id: true },
          });
          orgStoreIds = storeRows.map((store) => store.id);
          if (orgStoreIds.length === 0) {
            return { queue: [], count: 0, limit: maxItems };
          }
        }

        const baseWhere = and(
          or(
            or(
              eq(shipments.carrierCreateStatus, 'RECOVERY_REQUIRED' as any),
              and(
                or(
                  eq(shipments.carrierCreateStatus, 'PENDING' as any),
                  eq(shipments.carrierCreateStatus, 'IN_PROGRESS' as any),
                  eq(shipments.carrierCreateStatus, 'FAILED' as any),
                ),
              ),
            ),
            eq(shipments.carrierCancelStatus, 'UNKNOWN' as any),
            eq(shipments.carrierCancelStatus, 'RECONCILIATION_REQUIRED' as any),
            eq(shipments.shipmentCancelStatus, 'UNKNOWN' as any),
            eq(shipments.shipmentCancelStatus, 'FAILED' as any),
            and(
              eq(shipments.shipmentCancelStatus, 'IN_PROGRESS' as any),
              lt(shipments.shipmentCancelAttemptedAt, new Date(Date.now() - 10 * 60 * 1000)),
            ),
          ),
          orgStoreIds ? inArray(shipments.storeId, orgStoreIds) : undefined,
        );

        const queue = await this.db.db
          .select({
            id: shipments.id,
            orderId: shipments.orderId,
            storeId: shipments.storeId,
            carrierCreateStatus: shipments.carrierCreateStatus,
            carrierCreateError: shipments.carrierCreateError,
            carrierCreateErrorClass: shipments.carrierCreateErrorClass,
            carrierCreateRetries: shipments.carrierCreateRetries,
            carrierCancelStatus: shipments.carrierCancelStatus,
            shipmentCancelStatus: shipments.shipmentCancelStatus,
            shipmentCancelAttemptedAt: shipments.shipmentCancelAttemptedAt,
            shipmentCancelError: shipments.shipmentCancelError,
            carrierCancelError: shipments.carrierCancelError,
            carrierCancelErrorClass: shipments.carrierCancelErrorClass,
            carrierCancelRetries: shipments.carrierCancelRetries,
            recoveryStatus: shipments.recoveryStatus,
            nextReconciliationAt: shipments.nextReconciliationAt,
            shippingProviderKey: shipments.shippingProviderKey,
            carrierShipmentId: shipments.carrierShipmentId,
            createdAt: shipments.createdAt,
            updatedAt: shipments.updatedAt,
          })
          .from(shipments)
          .innerJoin(
            orders,
            and(eq(orders.id, shipments.orderId), eq(orders.storeId, shipments.storeId)),
          )
          .where(baseWhere)
          .orderBy(shipments.createdAt)
          .limit(maxItems);

        return { queue, count: queue.length, limit: maxItems };
      },
    );
  }
}
