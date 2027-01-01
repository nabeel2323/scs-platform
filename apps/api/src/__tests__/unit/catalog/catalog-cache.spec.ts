import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { invalidateProductDetailCache } from '../../../modules/catalog/catalog-cache';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('invalidateProductDetailCache', () => {
  it('invalidates studio, public, anonymous-public and legacy snapshots', async () => {
    const redis = {
      client: { del: vi.fn().mockResolvedValue(1) },
    };

    await invalidateProductDetailCache(redis as any, 'product-42');

    expect(redis.client.del).toHaveBeenCalledTimes(4);
    expect(redis.client.del).toHaveBeenNthCalledWith(1, 'product:detail:product-42:studio');
    expect(redis.client.del).toHaveBeenNthCalledWith(2, 'product:detail:product-42:public');
    expect(redis.client.del).toHaveBeenNthCalledWith(3, 'product:detail:product-42:anonymous-public');
    expect(redis.client.del).toHaveBeenNthCalledWith(4, 'product:detail:product-42');
  });

  it('keeps a committed mutation non-blocking but emits a sanitized warning when Redis fails', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const redis = {
      client: { del: vi.fn().mockRejectedValue(new Error('Redis unavailable for product-42')) },
    };

    await expect(invalidateProductDetailCache(redis as any, 'product-42')).resolves.toBeUndefined();

    expect(redis.client.del).toHaveBeenCalledTimes(4);
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.[0]).toContain('stale product data may remain until cache expiry');
    expect(warn.mock.calls[0]?.[0]).not.toContain('product-42');
    expect(warn.mock.calls[0]?.[0]).not.toContain('Redis unavailable');
  });
});
