import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { DatabaseService } from '../../common/database/database.service';
import { CatalogService } from './catalog.service';
import { CatalogOfferService } from './catalog.offer.service';

/** Anonymous buyer read surface; merchant/admin routes stay JWT-protected. */
@Controller('public')
export class PublicCatalogController {
  constructor(
    private readonly catalogService: CatalogService,
    private readonly offerService: CatalogOfferService,
    private readonly db: DatabaseService,
  ) {}

  @Get('products/:id')
  getProduct(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalogService.getPublicProductDetail(id);
  }

  @Get('products/:id/variant-matrix')
  getVariantMatrix(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalogService.getPublicVariantMatrix(id);
  }

  @Get('products/:id/offers')
  listOffers(@Param('id', ParseUUIDPipe) id: string) {
    return this.db.withActorContext({ actorKind: 'anonymous' }, async () => {
      await this.catalogService.assertPublicProductVisible(id);
      return this.offerService.listOffersForProduct(id);
    });
  }

  @Get('products/:id/offers/ranked')
  listRankedOffers(@Param('id', ParseUUIDPipe) id: string) {
    return this.db.withActorContext({ actorKind: 'anonymous' }, async () => {
      await this.catalogService.assertPublicProductVisible(id);
      return this.offerService.listOffersForProductRanked(id);
    });
  }
}
