import { Logger } from '@nestjs/common';
import type { RedisService } from '../../common/redis/redis.service';

export const PRODUCT_DETAIL_CACHE_PREFIX = 'product:detail:';

const logger = new Logger('ProductDetailCache');

/**
 * Remove every product-detail snapshot after a governance transition. The
 * mutation transaction must commit before calling this helper so the next
 * successful read repopulates the cache from the new status.
 *
 * Invalidation remains best-effort so a Redis outage cannot turn a committed
 * governance mutation into an apparent failure. A failed delete is no longer
 * silent: the warning is deliberately free of product IDs and Redis error
 * messages, and identifies that stale data may remain until the cache TTL.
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
    logger.warn(
      'Product detail cache invalidation failed; stale product data may remain until cache expiry',
    );
  }
}
