import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  UseInterceptors,
  ParseUUIDPipe,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import {
  CatalogOfferService,
  CreateOfferInput,
  UpdateOfferPricingInput,
} from './catalog.offer.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  CurrentUser,
  JwtPayload,
  RequirePermission,
} from '../../common/guards/current-user.decorator';
import { DatabaseService } from '../../common/database/database.service';
import { TenantDatabaseContextInterceptor } from '../../common/database/tenant-database-context.interceptor';
import {
  assertStoreInOrg,
  assertStoreMember,
  isTenantPrivileged,
  type CallerContext,
} from '../../common/tenant-scope';

/**
 * Merchant Offer API — canonical-product multi-seller offers (§ Merchant Offer).
 *
 * Merchants create/propose offers on canonical products; platform admins govern
 * the lifecycle (approve/reject/suspend/activate). The offer owns the commercial
 * terms (price/stock/MOQ/lead-time/availability) and links to the store's price
 * book and warehouse by reference, realising the "offers fully absorb pricing"
 * decision without destroying the existing price_lists/price_tiers/inventory_items
 * data.
 *
 * Read routes are authenticated but not permission-gated (any buyer/merchant can
 * see offers on a canonical product). Write routes require the offer permission
 * keys; literal routes precede parameterized siblings sharing a prefix.
 */
@Controller()
@UseGuards(JwtAuthGuard)
@UseInterceptors(TenantDatabaseContextInterceptor)
export class CatalogOfferController {
  constructor(
    private readonly offerService: CatalogOfferService,
    private readonly db: DatabaseService,
  ) {}

  /** Merchant mutations are restricted to merchant principals; governance is a separate surface. */
  private assertMerchantPrincipal(caller: CallerContext): void {
    if (!['MERCHANT', 'MERCHANT_OWNER', 'MERCHANT_STAFF'].includes(caller.role ?? '')) {
      throw new ForbiddenException('Merchant role required');
    }
  }

  /** Merchant dashboards are store-scoped, not merely organization-scoped. */
  private async authorizeMerchantStore(user: JwtPayload, storeId: string): Promise<CallerContext> {
    const caller: CallerContext = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };
    // Platform staff may inspect merchant surfaces only through the explicit
    // governance permission. They do not gain merchant mutation authority.
    if (isTenantPrivileged(caller)) {
      if (!user.perms?.includes('catalog:offers:govern')) {
        throw new ForbiddenException('Insufficient permissions');
      }
      return caller;
    }
    this.assertMerchantPrincipal(caller);
    await assertStoreInOrg(this.db, caller, storeId);
    await assertStoreMember(this.db, caller, storeId);
    return caller;
  }

  // ── Read routes ───────────────────────────────────────────────

  @Get('products/:productId/offers')
  listOffersForProduct(@Param('productId', ParseUUIDPipe) productId: string) {
    // Status is intentionally not caller-selectable on the buyer-facing route.
    // The service returns only ACTIVE + available offers.
    return this.offerService.listOffersForProduct(productId);
  }

  /**
   * PHASE 22: Buyer-facing "most popular seller" ranking for a canonical
   * product. Different segment count from the sibling above so the NestJS
   * literal-vs-parameterised invariant does not apply, but declared together
   * for discoverability.
   */
  @Get('products/:productId/offers/ranked')
  listOffersForProductRanked(@Param('productId', ParseUUIDPipe) productId: string) {
    return this.offerService.listOffersForProductRanked(productId);
  }

  @Get('merchant/offers')
  async listMerchantOffers(@CurrentUser() user: JwtPayload, @Query('storeId') storeId?: string) {
    if (!storeId?.trim()) {
      throw new BadRequestException('storeId query parameter is required');
    }
    await this.authorizeMerchantStore(user, storeId);
    return this.offerService.listOffersForStore(storeId);
  }

  /**
   * PHASE 18: Time-series trend per offer (or store-wide). Declared before the
   * parent `analytics` route so a stricter prefix cannot shadow it.
   */
  @Get('merchant/offers/analytics/trend')
  async listMerchantOfferTrend(
    @CurrentUser() user: JwtPayload,
    @Query('storeId') storeId?: string,
    @Query('offerId') offerId?: string,
    @Query('granularity') granularity?: string,
    @Query('from') from?: string,
    @Query('days') days?: string,
  ) {
    if (!storeId) return [];
    await this.authorizeMerchantStore(user, storeId);
    const gran: 'day' | 'week' = granularity === 'week' ? 'week' : 'day';
    // Range semantics: explicit `from` (ISO date) wins; else derive a rolling
    // window from `days` (default 90, capped 365). `to` is always "now".
    const now = new Date();
    let fromDt: Date | undefined;
    if (from && /^\d{4}-\d{2}-\d{2}/.test(from)) {
      fromDt = new Date(from);
    } else {
      const raw = Number(days ?? 90);
      const span = Number.isFinite(raw) ? Math.min(Math.max(raw, 1), 365) : 90;
      fromDt = new Date(now.getTime() - span * 24 * 60 * 60 * 1000);
    }
    return this.offerService.listOfferTrend({
      storeId,
      offerId: offerId || undefined,
      granularity: gran,
      from: fromDt,
      to: now,
    });
  }

  /**
   * PHASE 16: Per-offer sales analytics for a store (orders, units, revenue).
   * Declared before any potential `merchant/offers/:id` sibling to respect the
   * NestJS literal-before-parameterized ordering invariant.
   */
  @Get('merchant/offers/analytics')
  async listMerchantOfferAnalytics(
    @CurrentUser() user: JwtPayload,
    @Query('storeId') storeId?: string,
  ) {
    if (!storeId) return [];
    await this.authorizeMerchantStore(user, storeId);
    return this.offerService.listOfferAnalytics(storeId);
  }

  @Get('offers/:id')
  async getOffer(@CurrentUser() user: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    const caller: CallerContext = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };

    // Platform staff may inspect the detail only with the governance permission.
    // Check this before loading the object to avoid disclosing its existence.
    if (isTenantPrivileged(caller)) {
      if (!user.perms?.includes('catalog:offers:govern')) {
        throw new ForbiddenException('Insufficient permissions');
      }
      return this.offerService.getOffer(id);
    }

    this.assertMerchantPrincipal(caller);
    return this.offerService.getOfferForMerchant(id, caller);
  }

  // ── Merchant write routes ─────────────────────────────────────

  @Post('merchant/offers')
  @UseGuards(PermissionsGuard)
  @RequirePermission('catalog:offers:write')
  async createOffer(@CurrentUser() user: JwtPayload, @Body() input: CreateOfferInput) {
    const caller: CallerContext = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };
    this.assertMerchantPrincipal(caller);
    await this.authorizeMerchantStore(user, input.storeId);
    // The service rechecks tenant ownership; authenticated caller owns audit attribution.
    return this.offerService.createOffer(input, caller);
  }

  @Post('merchant/offers/:id/propose')
  @UseGuards(PermissionsGuard)
  @RequirePermission('catalog:offers:write')
  async proposeOffer(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { proposedBy?: string },
  ) {
    const caller: CallerContext = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };
    this.assertMerchantPrincipal(caller);
    // The authenticated principal is the sole source of the audit actor.
    // Never trust a client-supplied proposedBy value.
    return this.offerService.proposeOffer(id, caller);
  }

  @Patch('merchant/offers/:id/pricing')
  @UseGuards(PermissionsGuard)
  @RequirePermission('catalog:offers:write')
  async updateOfferPricing(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateOfferPricingInput,
  ) {
    const caller: CallerContext = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };
    this.assertMerchantPrincipal(caller);
    return this.offerService.updateOfferPricing(id, input, caller);
  }

  @Post('merchant/offers/:id/withdraw')
  @UseGuards(PermissionsGuard)
  @RequirePermission('catalog:offers:write')
  async withdrawOffer(@CurrentUser() user: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    const caller: CallerContext = { sub: user.sub, role: user.role, activeOrg: user.activeOrg };
    this.assertMerchantPrincipal(caller);
    return this.offerService.withdrawOffer(id, caller);
  }

  // ── Admin governance routes ───────────────────────────────────

  @Post('admin/offers/:id/approve')
  @UseGuards(PermissionsGuard)
  @RequirePermission('catalog:offers:govern')
  approveOffer(@CurrentUser() user: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.offerService.approveOffer(id, user.sub);
  }

  @Post('admin/offers/:id/reject')
  @UseGuards(PermissionsGuard)
  @RequirePermission('catalog:offers:govern')
  rejectOffer(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason: string },
  ) {
    return this.offerService.rejectOffer(id, user.sub, body.reason);
  }

  @Post('admin/offers/:id/suspend')
  @UseGuards(PermissionsGuard)
  @RequirePermission('catalog:offers:govern')
  suspendOffer(@CurrentUser() user: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.offerService.suspendOffer(id, user.sub);
  }

  @Post('admin/offers/:id/activate')
  @UseGuards(PermissionsGuard)
  @RequirePermission('catalog:offers:govern')
  reactivateOffer(@CurrentUser() user: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.offerService.reactivateOffer(id, user.sub);
  }
}
