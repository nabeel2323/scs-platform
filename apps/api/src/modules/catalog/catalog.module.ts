import { Module } from '@nestjs/common';
import { CatalogController } from './catalog.controller';
import { CatalogTaxonomyController } from './catalog.taxonomy.controller';
import { CatalogOfferController } from './catalog.offer.controller';
import { CatalogRequestsController } from './catalog.requests.controller';
import { PublicCatalogController } from './public-catalog.controller';
import { CatalogService } from './catalog.service';
import { CatalogTaxonomyService } from './catalog.taxonomy.service';
import { CatalogOfferService } from './catalog.offer.service';
import { CatalogRequestsService } from './catalog.requests.service';
import { SearchService } from './search.service';
import { ConditionalRulesService } from './conditional-rules.service';
import { MerchantXlsxParserService } from './merchant-xlsx-parser.service';
import { ImportValidationService } from './import-validation.service';
import { ProductGovernanceService } from './product-governance.service';
import { CatalogPricingLookupService } from './catalog-pricing-lookup.service';
import { CatalogReviewLookupService } from './catalog-review-lookup.service';
import { TenantDatabaseContextInterceptor } from '../../common/database/tenant-database-context.interceptor';
import { AuditModule } from '../audit/index';

@Module({
  imports: [AuditModule],
  controllers: [
    CatalogController,
    CatalogTaxonomyController,
    CatalogOfferController,
    CatalogRequestsController,
    PublicCatalogController,
  ],
  providers: [
    CatalogService,
    CatalogTaxonomyService,
    CatalogOfferService,
    CatalogRequestsService,
    SearchService,
    ConditionalRulesService,
    MerchantXlsxParserService,
    ImportValidationService,
    ProductGovernanceService,
    CatalogPricingLookupService,
    CatalogReviewLookupService,
    TenantDatabaseContextInterceptor,
  ],
  exports: [
    CatalogService,
    CatalogTaxonomyService,
    CatalogOfferService,
    CatalogRequestsService,
    SearchService,
    ConditionalRulesService,
    MerchantXlsxParserService,
    ImportValidationService,
    ProductGovernanceService,
    CatalogPricingLookupService,
    CatalogReviewLookupService,
  ],
})
export class CatalogModule {}
