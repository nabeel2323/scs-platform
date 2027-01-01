import { GUARDS_METADATA } from '@nestjs/common/constants';
import { describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { PublicCatalogController } from '../../../modules/catalog/public-catalog.controller';

function makeController() {
  const catalogService = {
    getPublicProductDetail: vi.fn().mockResolvedValue({ id: 'product-a' }),
    getPublicVariantMatrix: vi.fn().mockResolvedValue({ dimensions: [], combinations: [] }),
    assertPublicProductVisible: vi.fn().mockResolvedValue(undefined),
  };
  const offerService = {
    listOffersForProduct: vi.fn().mockResolvedValue([{ id: 'offer-a' }]),
    listOffersForProductRanked: vi.fn().mockResolvedValue([{ offerId: 'offer-a' }]),
  };
  const db = {
    withActorContext: vi.fn(async (_actor: unknown, operation: () => Promise<unknown>) => operation()),
  };
  return {
    controller: new PublicCatalogController(catalogService as any, offerService as any, db as any),
    catalogService, offerService, db,
  };
}

describe('PublicCatalogController', () => {
  it('does not attach the JWT guard to anonymous buyer routes', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, PublicCatalogController) ?? [];
    expect(guards).not.toContain(JwtAuthGuard);
  });

  it('serves product and variant matrix through the public service boundary', async () => {
    const h = makeController();
    await expect(h.controller.getProduct('product-a')).resolves.toEqual({ id: 'product-a' });
    await h.controller.getVariantMatrix('product-a');
    expect(h.catalogService.getPublicProductDetail).toHaveBeenCalledWith('product-a');
    expect(h.catalogService.getPublicVariantMatrix).toHaveBeenCalledWith('product-a');
  });

  it('scopes offers and ranked offers to the anonymous DB actor and checks product visibility', async () => {
    const h = makeController();
    await h.controller.listOffers('product-a');
    await h.controller.listRankedOffers('product-a');
    expect(h.db.withActorContext).toHaveBeenNthCalledWith(1, { actorKind: 'anonymous' }, expect.any(Function));
    expect(h.db.withActorContext).toHaveBeenNthCalledWith(2, { actorKind: 'anonymous' }, expect.any(Function));
    expect(h.catalogService.assertPublicProductVisible).toHaveBeenCalledTimes(2);
    expect(h.offerService.listOffersForProduct).toHaveBeenCalledWith('product-a');
    expect(h.offerService.listOffersForProductRanked).toHaveBeenCalledWith('product-a');
  });
});
