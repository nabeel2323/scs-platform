import { Controller, Get, Post, Patch, Delete, Param, Body, UseGuards, UseInterceptors, Req, Headers, ParseUUIDPipe } from '@nestjs/common';
import { IdentityService } from './identity.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CurrentUser, JwtPayload, RequirePermission } from '../../common/guards/current-user.decorator';
import { OrgUpdateRequestDto } from './dto/org-update-request.dto';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { TenantDatabaseContextInterceptor } from '../../common/database/tenant-database-context.interceptor';
import { DatabaseService } from '../../common/database/database.service';
import { assertActiveOrgMembership } from '../../common/tenant-scope';

/**
 * Organizations controller — CRUD for organizations and membership.
 *
 * Endpoints:
 *   POST   /v1/organizations              — create org
 *   POST   /v1/organizations/join         — join an existing org by invite code
 *   GET    /v1/organizations/:id          — get org details
 *   PATCH  /v1/organizations/:id          — update org
 *   POST   /v1/organizations/:id/members  — add member
 *   GET    /v1/organizations/:id/members  — list members
 *   DELETE /v1/organizations/:id/members/:userId — remove member
 *   GET    /v1/organizations/:id/member-lookup?q= — lookup user by phone/email
 *   POST   /v1/organizations/:id/update-requests — submit an update request (admin approval)
 *   GET    /v1/organizations/:id/update-requests — list update requests for the org
 *   GET    /v1/roles                      — list available roles
 */
@Controller('organizations')
@UseGuards(JwtAuthGuard)
@UseInterceptors(TenantDatabaseContextInterceptor)
export class OrganizationsController {
  constructor(
    private readonly identityService: IdentityService,
    private readonly db: DatabaseService,
  ) {}

  /** Bind every path-scoped organization request to the caller's active tenant. */
  private async assertOrgAccess(user: JwtPayload, orgId: string): Promise<void> {
    await assertActiveOrgMembership(
      this.db,
      { sub: user.sub, role: user.role, activeOrg: user.activeOrg },
      orgId,
    );
  }


  @Get('onboarding-checkpoint')
  async getOnboardingCheckpoint(@CurrentUser() user: JwtPayload, @Req() req: any) {
    return this.identityService.getOnboardingCheckpoint(user.sub, req.query.flow === 'ONBOARD' ? 'ONBOARD' : 'REGISTER');
  }
  @Post('onboarding-checkpoint')
  async saveOnboardingCheckpoint(@CurrentUser() user: JwtPayload, @Body() body: {
    flowType: 'REGISTER' | 'ONBOARD'; stage: string; orgId?: string | null;
    resourceIds?: { organizationId?: string; storeId?: string; warehouseId?: string };
    operationKeys?: { organization?: string; store?: string; warehouse?: string };
  }) { return this.identityService.saveOnboardingCheckpoint(user.sub, body); }
  @Delete('onboarding-checkpoint')
  async clearOnboardingCheckpoint(@CurrentUser() user: JwtPayload, @Req() req: any) {
    return this.identityService.clearOnboardingCheckpoint(user.sub, req.query.flow === 'ONBOARD' ? 'ONBOARD' : 'REGISTER');
  }

  @Post()
  @UseGuards(PermissionsGuard)
  @RequirePermission('identity:organizations:create')
  async createOrg(
    @CurrentUser() user: JwtPayload,
    @Body() body: CreateOrganizationDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return idempotencyKey
      ? this.identityService.createOrg(body, user.sub, idempotencyKey)
      : this.identityService.createOrg(body, user.sub);
  }

  @Post('join')
  async joinOrg(
    @CurrentUser() user: JwtPayload,
    @Body() body: { code: string },
  ) {
    return this.identityService.joinOrgByInvite(user.sub, body.code);
  }

  @Get(':id')
  async getOrg(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    await this.assertOrgAccess(user, id);
    return this.identityService.getOrg(id);
  }

  @Patch(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermission('identity:organizations:write')
  async updateOrg(
    @Param('id') id: string,
    @Body() body: UpdateOrganizationDto,
    @CurrentUser() user: JwtPayload,
  ) {
    await this.assertOrgAccess(user, id);
    return this.identityService.updateOrg(id, body);
  }

  @Post(':id/members')
  @UseGuards(PermissionsGuard)
  @RequirePermission('identity:organizations:write')
  async addMember(
    @CurrentUser() user: JwtPayload,
    @Param('id') orgId: string,
    @Body() body: { userId: string; roleId: string },
  ) {
    await this.assertOrgAccess(user, orgId);
    // Forward the actor so the service can enforce role-scope + tenant checks
    // (prevents a MERCHANT_OWNER from assigning privileged platform roles).
    return this.identityService.addOrgMember(orgId, body.userId, body.roleId, {
      sub: user.sub,
      perms: user.perms,
    });
  }

  @Get(':id/members')
  async listMembers(@Param('id') orgId: string, @CurrentUser() user: JwtPayload) {
    await this.assertOrgAccess(user, orgId);
    return this.identityService.listOrgMembers(orgId);
  }

  @Delete(':id/members/:userId')
  @UseGuards(PermissionsGuard)
  @RequirePermission('identity:organizations:write')
  async removeMember(
    @Param('id') orgId: string,
    @Param('userId') userId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    await this.assertOrgAccess(user, orgId);
    return this.identityService.removeOrgMember(orgId, userId);
  }

  @Get(':id/member-lookup')
  @UseGuards(PermissionsGuard)
  @RequirePermission('identity:organizations:write')
  async lookupMember(
    @Param('id') orgId: string,
    @Req() req: any,
    @CurrentUser() user: JwtPayload,
  ) {
    await this.assertOrgAccess(user, orgId);
    const query = req.query.q || '';
    return this.identityService.lookupUser(query);
  }

  @Post(':id/update-requests')
  @UseGuards(PermissionsGuard)
  @RequirePermission('identity:organizations:write')
  async requestUpdate(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) orgId: string,
    @Body() body: OrgUpdateRequestDto,
  ) {
    await this.assertOrgAccess(user, orgId);
    return this.identityService.requestOrgUpdate(orgId, user.sub, body);
  }

  @Get(':id/update-requests')
  async listUpdateRequests(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) orgId: string,
  ) {
    await this.assertOrgAccess(user, orgId);
    return this.identityService.listOrgUpdateRequests(orgId, user.sub);
  }
}

@Controller('roles')
@UseGuards(JwtAuthGuard)
@UseInterceptors(TenantDatabaseContextInterceptor)
export class RolesController {
  constructor(private readonly identityService: IdentityService) {}

  @Get()
  async listRoles() {
    return this.identityService.listRoles();
  }
}
