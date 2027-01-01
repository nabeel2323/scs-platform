import type { RedisService } from '../../common/redis/redis.service';

export const PRODUCT_DETAIL_CACHE_PREFIX = 'product:detail:';

/**
 * Remove both merchant/studio and public product-detail snapshots after a
 * governance transition. The mutation transaction must commit before calling
 * this helper so the next read repopulates the cache from the new status.
 */
export async function invalidateProductDetailCache(
  redis: RedisService,
  productId: string,
): Promise<void> {
  try {
    await Promise.all([
      redis.client.del(PRODUCT_DETAIL_CACHE_PREFIX + productId + ':studio'),
      redis.client.del(PRODUCT_DETAIL_CACHE_PREFIX + productId + ':public'),
      redis.client.del(PRODUCT_DETAIL_CACHE_PREFIX + productId + ':anonymous-public'),
      redis.client.del(PRODUCT_DETAIL_CACHE_PREFIX + productId),
    ]);
  } catch {
    // Cache invalidation is best-effort; the committed DB transition remains authoritative.
  }
}
