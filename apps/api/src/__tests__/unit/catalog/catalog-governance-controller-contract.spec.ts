import { describe, expect, it, vi } from 'vitest';
import { HttpStatus, NotFoundException, RequestMethod } from '@nestjs/common';
import { HTTP_CODE_METADATA, METHOD_METADATA } from '@nestjs/common/constants';
import { CatalogController } from '../../../modules/catalog/catalog.controller';

const user = {
  sub: 'merchant-user',
  role: 'MERCHANT_OWNER',
  activeOrg: 'org-a',
} as any;

function makeController(product: { storeId: string } | null = { storeId: 'store-a' }) {
  const query = {
    products: { findFirst: vi.fn().mockResolvedValue(product) },
    stores: { findFirst: vi.fn().mockResolvedValue({ orgId: 'org-a' }) },
    organizationMembers: { findFirst: vi.fn().mockResolvedValue({ id: 'org-member' }) },
    organizations: { findFirst: vi.fn().mockResolvedValue({ id: 'org-a', isActive: true }) },
    storeMembers: { findFirst: vi.fn().mockResolvedValue({ id: 'store-member' }) },
  };
  const db = { db: { query } };
  const governance = {
    submitProduct: vi.fn().mockResolvedValue({ status: 'SUBMITTED' }),
    withdrawProduct: vi.fn().mockResolvedValue({ status: 'DRAFT' }),
    publishProduct: vi.fn().mockResolvedValue({ status: 'PUBLISHED' }),
    unpublishProduct: vi.fn().mockResolvedValue({ status: 'APPROVED' }),
  };
  const controller = new CatalogController(
    {} as any, {} as any, {} as any, {} as any, db as any, {} as any, governance as any,
  );
  return { controller, query, governance };
}

const actions = [
  ['submitProduct', 'submitProduct'],
  ['withdrawProduct', 'withdrawProduct'],
  ['publishProduct', 'publishProduct'],
  ['unpublishProduct', 'unpublishProduct'],
] as const;

describe('CatalogController merchant product governance request contract', () => {
  it.each(actions)('%s accepts the Web client empty POST and derives store scope from the product', async (endpoint, serviceMethod) => {
    const { controller, governance, query } = makeController();
    await (controller as any)[endpoint](user, 'product-a');

    expect(query.products.findFirst).toHaveBeenCalledOnce();
    expect(query.storeMembers.findFirst).toHaveBeenCalledOnce();
    expect(governance[serviceMethod]).toHaveBeenCalledWith({
      productId: 'product-a',
      storeId: 'store-a',
      actorUserId: user.sub,
      actorRole: user.role,
      clientUpdatedAt: undefined,
    });
  });

  it('does not trust a client-supplied storeId when resolving governance ownership', async () => {
    const { controller, governance } = makeController();
    await (controller as any).submitProduct(user, 'product-a', {
      storeId: 'attacker-selected-sibling-store',
      updatedAt: '2026-12-27T00:00:00.000Z',
    });
    expect(governance.submitProduct).toHaveBeenCalledWith(expect.objectContaining({
      storeId: 'store-a',
      clientUpdatedAt: '2026-12-27T00:00:00.000Z',
    }));
  });

  it('rejects a product without a merchant-owned store', async () => {
    const { controller, governance } = makeController({ storeId: '' });
    await expect((controller as any).submitProduct(user, 'canonical-product'))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(governance.submitProduct).not.toHaveBeenCalled();
  });
});

describe('CatalogController merchant publish/unpublish HTTP contract', () => {
  it.each(['publishProduct', 'unpublishProduct'] as const)(
    '%s is an explicit HTTP 200 POST route',
    (methodName) => {
      const handler = CatalogController.prototype[methodName];
      expect(Reflect.getMetadata(METHOD_METADATA, handler)).toBe(RequestMethod.POST);
      expect(Reflect.getMetadata(HTTP_CODE_METADATA, handler)).toBe(HttpStatus.OK);
    },
  );
});
