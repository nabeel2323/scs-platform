import { afterEach, describe, expect, it, vi } from 'vitest';

const { notFound } = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next/navigation', () => ({ notFound }));
vi.mock('../app/products/[id]/ProductDetailClient', () => ({
  default: () => <div>Product detail</div>,
}));

import ProductPage from '../app/products/[id]/page';

describe('buyer product page HTTP status', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('returns a framework 404 when the product API returns 404', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ status: 404, ok: false }),
    );

    await expect(ProductPage({ params: { id: 'missing-product' } })).rejects.toThrow(
      'NEXT_NOT_FOUND',
    );
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3000/v1/public/products/missing-product',
      { cache: 'no-store' },
    );
    expect(notFound).toHaveBeenCalledOnce();
  });

  it('does not turn a transient API failure into a product 404', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ status: 503, ok: false }),
    );

    const result = await ProductPage({ params: { id: 'product-1' } });
    expect(result).toBeTruthy();
    expect(notFound).not.toHaveBeenCalled();
  });
});
