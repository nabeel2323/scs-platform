import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { PermissionsGuard } from '../../../common/guards/permissions.guard';
import { ANY_PERMISSIONS_KEY, PERMISSIONS_KEY } from '../../../common/guards/current-user.decorator';

function makeContext(perms: string[]) {
  const request = { user: { perms } };
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => request }),
  } as any;
}

describe('PermissionsGuard any-of requirements', () => {
  it('allows a user holding one of the required alternatives', () => {
    const reflector = {
      getAllAndOverride: (key: string) =>
        key === PERMISSIONS_KEY ? [] : key === ANY_PERMISSIONS_KEY
          ? ['merchant:products:write', 'merchant:stores:write']
          : undefined,
    };
    expect(new PermissionsGuard(reflector as any).canActivate(makeContext(['merchant:stores:write']))).toBe(true);
  });

  it('rejects a user holding none of the required alternatives', () => {
    const reflector = {
      getAllAndOverride: (key: string) =>
        key === PERMISSIONS_KEY ? [] : key === ANY_PERMISSIONS_KEY
          ? ['merchant:products:write', 'merchant:stores:write']
          : undefined,
    };
    expect(() => new PermissionsGuard(reflector as any).canActivate(makeContext(['admin:users:write']))).toThrow(ForbiddenException);
  });

  it('enforces all-of and any-of requirements together', () => {
    const reflector = {
      getAllAndOverride: (key: string) =>
        key === PERMISSIONS_KEY ? ['merchant:stores:read'] : key === ANY_PERMISSIONS_KEY
          ? ['merchant:products:write', 'merchant:stores:write']
          : undefined,
    };
    expect(new PermissionsGuard(reflector as any).canActivate(makeContext(['merchant:stores:read', 'merchant:stores:write']))).toBe(true);
    expect(() => new PermissionsGuard(reflector as any).canActivate(makeContext(['merchant:stores:write']))).toThrow(ForbiddenException);
  });
});
