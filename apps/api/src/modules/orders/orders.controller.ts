import { Controller, Get, Post, Body, Param, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { OrdersService, CheckoutInput, ItemConfirmation } from './orders.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { TenantDatabaseContextInterceptor } from '../../common/database/tenant-database-context.interceptor';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  CurrentUser,
  JwtPayload,
  RequirePermission,
  RequireAnyPermission,
} from '../../common/guards/current-user.decorator';

@Controller()
@UseGuards(JwtAuthGuard)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  // ── Checkout ─────────────────────────────────────────────────

  @Post('checkout/preview')
  @UseInterceptors(TenantDatabaseContextInterceptor)
  @UseGuards(PermissionsGuard)
  @RequirePermission('orders:write')
  async previewCheckout(@CurrentUser() user: JwtPayload, @Body() input: CheckoutInput) {
    return this.ordersService.previewCheckout({ ...input, buyerId: user.sub });
  }

  @Post('checkout')
  @UseGuards(PermissionsGuard)
  @RequirePermission('orders:write')
  async checkout(@CurrentUser() user: JwtPayload, @Body() input: CheckoutInput) {
    return this.ordersService.checkout(
      {
        ...input,
        buyerId: user.sub,
      },
      {
        sub: user.sub,
        role: user.role,
        activeOrg: user.activeOrg,
      },
    );
  }

  // ── Master Orders ────────────────────────────────────────────

  @Get('orders/master/:id')
  @UseInterceptors(TenantDatabaseContextInterceptor)
  async getMasterOrder(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.ordersService.getMasterOrder(id, user);
  }

  @Post('orders/master/:id/reorder')
  @UseInterceptors(TenantDatabaseContextInterceptor)
  @UseGuards(PermissionsGuard)
  @RequirePermission('orders:write')
  async reorder(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.ordersService.reorder(id, user.sub);
  }

  // ── Sub-Orders ───────────────────────────────────────────────

  @Get('orders')
  @UseInterceptors(TenantDatabaseContextInterceptor)
  async listOrders(
    @CurrentUser() user: JwtPayload,
    @Query('storeId') storeId?: string,
    @Query('status') status?: string,
  ) {
    // Buyer sees own orders; merchant sees store orders
    const buyerId = storeId ? undefined : user.sub;
    return this.ordersService.listOrders(buyerId, storeId, status, user);
  }

  @Get('orders/:id')
  @UseInterceptors(TenantDatabaseContextInterceptor)
  async getOrder(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.ordersService.getOrderWithItems(id, user);
  }

  @Get('orders/:id/history')
  @UseInterceptors(TenantDatabaseContextInterceptor)
  async getStatusHistory(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.ordersService.getStatusHistory(id, user);
  }

  // ── Merchant Actions ─────────────────────────────────────────

  @Post('orders/:id/accept')
  @UseGuards(PermissionsGuard)
  @RequirePermission('merchant:orders:write')
  @UseInterceptors(TenantDatabaseContextInterceptor)
  async acceptOrder(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.ordersService.acceptOrder(id, user.sub, user);
  }

  @Post('orders/:id/partial-accept')
  @UseGuards(PermissionsGuard)
  @RequirePermission('merchant:orders:write')
  @UseInterceptors(TenantDatabaseContextInterceptor)
  async partiallyAcceptOrder(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: { confirmations: ItemConfirmation[] },
  ) {
    return this.ordersService.partiallyAcceptOrder(id, user.sub, body.confirmations, user);
  }

  @Post('orders/:id/reject')
  @UseGuards(PermissionsGuard)
  @RequirePermission('merchant:orders:write')
  async rejectOrder(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: { reason: string },
  ) {
    return this.ordersService.rejectOrder(id, user.sub, body.reason, user);
  }

  @Post('orders/:id/items/:itemId/confirm')
  @UseGuards(PermissionsGuard)
  @RequirePermission('merchant:orders:write')
  @UseInterceptors(TenantDatabaseContextInterceptor)
  async confirmItem(
    @CurrentUser() user: JwtPayload,
    @Param('id') orderId: string,
    @Param('itemId') itemId: string,
    @Body() body: { qtyConfirmed: number },
  ) {
    return this.ordersService.confirmItem(orderId, itemId, body.qtyConfirmed, user.sub, user);
  }

  // ── Status Transitions ───────────────────────────────────────

  @Post('orders/:id/status')
  @UseGuards(PermissionsGuard)
  @RequirePermission('merchant:orders:write')
  @UseInterceptors(TenantDatabaseContextInterceptor)
  async transitionStatus(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: { status: string; reason?: string },
  ) {
    return this.ordersService.transitionStatus(
      id,
      body.status,
      user.sub,
      user.role || 'SYSTEM',
      body.reason,
      user,
    );
  }

  @Post('orders/:id/cancel')
  @UseGuards(PermissionsGuard)
  @RequireAnyPermission('orders:cancel', 'merchant:orders:write')
  async cancelOrder(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: { reason: string; notes?: string },
  ) {
    return this.ordersService.cancelOrder(id, user.sub, body.reason, user, body.notes);
  }

  // ── M7.1 Fulfillment Actions ──────────────────────────────────

  @Post('orders/:id/prepare')
  @UseGuards(PermissionsGuard)
  @RequirePermission('merchant:orders:write')
  @UseInterceptors(TenantDatabaseContextInterceptor)
  async prepareOrder(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.ordersService.prepareOrder(id, user.sub, user);
  }

  @Post('orders/:id/ready')
  @UseGuards(PermissionsGuard)
  @RequirePermission('merchant:orders:write')
  @UseInterceptors(TenantDatabaseContextInterceptor)
  async readyOrder(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.ordersService.readyOrder(id, user.sub, user);
  }

  @Post('orders/:id/assign-driver')
  @UseGuards(PermissionsGuard)
  @RequirePermission('fulfillment:shipments:assign')
  @UseInterceptors(TenantDatabaseContextInterceptor)
  async assignDriver(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: { driverId: string },
  ) {
    return this.ordersService.assignDriver(id, body.driverId, user.sub, user);
  }

  @Post('orders/:id/pickup')
  @UseGuards(PermissionsGuard)
  @RequirePermission('fulfillment:shipments:pickup')
  @UseInterceptors(TenantDatabaseContextInterceptor)
  async pickupOrder(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.ordersService.pickupOrder(id, user.sub, user);
  }

  @Post('orders/:id/out-for-delivery')
  @UseGuards(PermissionsGuard)
  @RequirePermission('fulfillment:shipments:pickup')
  @UseInterceptors(TenantDatabaseContextInterceptor)
  async outForDeliveryOrder(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.ordersService.outForDeliveryOrder(id, user.sub, user);
  }

  @Post('orders/:id/deliver')
  @UseGuards(PermissionsGuard)
  @RequirePermission('fulfillment:shipments:deliver')
  @UseInterceptors(TenantDatabaseContextInterceptor)
  async deliverOrder(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.ordersService.deliverOrder(id, user.sub, user);
  }

  // ── M7.3-A: Buyer Delivery Confirmation ───────────────────────

  @Post('orders/:id/confirm-delivery')
  @UseGuards(PermissionsGuard)
  @RequirePermission('orders:write')
  @UseInterceptors(TenantDatabaseContextInterceptor)
  async confirmDelivery(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.ordersService.confirmDelivery(id, user.sub, user);
  }

  // ── Buyer Tracking ────────────────────────────────────────────

  @Get('orders/master/:id/tracking')
  @UseInterceptors(TenantDatabaseContextInterceptor)
  async getTracking(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.ordersService.getTracking(id, user.sub);
  }

  // ── Driver Shipments ──────────────────────────────────────────

  @Get('drivers/shipments')
  @UseInterceptors(TenantDatabaseContextInterceptor)
  @UseGuards(PermissionsGuard)
  @RequirePermission('fulfillment:shipments:read')
  async listDriverShipments(@CurrentUser() user: JwtPayload, @Query('status') status?: string) {
    return this.ordersService.listDriverShipments(user.sub, status);
  }
}
