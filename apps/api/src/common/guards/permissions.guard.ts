import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ANY_PERMISSIONS_KEY, PERMISSIONS_KEY } from './current-user.decorator';

/**
 * Permissions Guard — checks that the authenticated user has the required permissions.
 *
 * Must be used after JwtAuthGuard (which populates request.user).
 *
 * Usage:
 *   @RequirePermission('merchant:stores:verify')
 *   @UseGuards(JwtAuthGuard, PermissionsGuard)
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, targets) ?? [];
    const anyPermissions = this.reflector.getAllAndOverride<string[]>(ANY_PERMISSIONS_KEY, targets) ?? [];

    if (requiredPermissions.length === 0 && anyPermissions.length === 0) {
      return true; // No permissions required
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user || !user.perms) {
      throw new ForbiddenException({
        type: 'https://errors.scs.local/forbidden',
        title: 'Forbidden',
        status: 403,
        detail: 'Insufficient permissions',
      });
    }

    const missingAll = requiredPermissions.filter((permission) => !user.perms.includes(permission));
    const hasAny = anyPermissions.length === 0 || anyPermissions.some((permission) => user.perms.includes(permission));

    if (missingAll.length > 0 || !hasAny) {
      const details = [
        ...(missingAll.length > 0 ? [`Missing required permissions: ${missingAll.join(', ')}`] : []),
        ...(!hasAny ? [`Requires one of: ${anyPermissions.join(', ')}`] : []),
      ];
      throw new ForbiddenException({
        type: 'https://errors.scs.local/forbidden',
        title: 'Forbidden',
        status: 403,
        detail: details.join('; '),
      });
    }

    return true;
  }
}
