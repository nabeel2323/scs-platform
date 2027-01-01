import { describe, expect, it, vi } from 'vitest';
import { invalidateProductDetailCache } from '../../../modules/catalog/catalog-cache';

describe('invalidateProductDetailCache', () => {
  it('invalidates both public and studio snapshots and the legacy key', async () => {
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

  it('does not fail a committed mutation when Redis invalidation fails', async () => {
    const redis = {
      client: { del: vi.fn().mockRejectedValue(new Error('Redis unavailable')) },
    };

    await expect(invalidateProductDetailCache(redis as any, 'product-42')).resolves.toBeUndefined();
  });
});
