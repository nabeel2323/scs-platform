import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { fetchProductTypes, useProductStudio, useAuth } = vi.hoisted(() => ({
  fetchProductTypes: vi.fn(),
  useProductStudio: vi.fn(),
  useAuth: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/en/merchant/product-studio',
}));
vi.mock('@scs/ui-kit', () => ({
  PageHeader: ({ title, subtitle, actions }: { title: string; subtitle: string; actions?: React.ReactNode }) => (
    <header>
      <h1>{title}</h1>
      <p>{subtitle}</p>
      {actions}
    </header>
  ),
}));
vi.mock('../hooks/useProductStudio', () => ({
  useProductStudio: () => useProductStudio(),
  STEPS: [
    { key: 'identity', label: 'Identity', num: 1 },
    { key: 'specifications', label: 'Specifications', num: 2 },
    { key: 'variants', label: 'Variants', num: 3 },
    { key: 'offer', label: 'Offer', num: 4 },
    { key: 'media', label: 'Media', num: 5 },
    { key: 'review', label: 'Review', num: 6 },
  ],
}));
vi.mock('../lib/buyer-api', () => ({
  fetchProductTypes: (...args: unknown[]) => fetchProductTypes(...args),
}));
vi.mock('../components/AuthProvider', () => ({
  useAuth: () => useAuth(),
}));
vi.mock('../app/merchant/product-studio/components/ProgressIndicator', () => ({
  default: () => null,
}));
vi.mock('../app/merchant/product-studio/steps/StepIdentity', () => ({
  default: ({ productTypes, productTypesLoading }: { productTypes: { id: string; name: string }[]; productTypesLoading: boolean }) => (
    <div>
      {productTypesLoading ? 'Loading product types' : 'Product types loaded'}
      {productTypes.map((item) => <span key={item.id}>{item.name}</span>)}
    </div>
  ),
}));
vi.mock('../app/merchant/product-studio/steps/StepSpecifications', () => ({ default: () => null }));
vi.mock('../app/merchant/product-studio/steps/StepVariants', () => ({ default: () => null }));
vi.mock('../app/merchant/product-studio/steps/StepOffer', () => ({ default: () => null }));
vi.mock('../app/merchant/product-studio/steps/StepMedia', () => ({ default: () => null }));
vi.mock('../app/merchant/product-studio/steps/StepReview', () => ({ default: () => null }));

import ProductStudioPage from '../app/merchant/product-studio/page';

describe('Product Studio published product type refresh', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('refreshes published product types when the merchant returns to the tab', async () => {
    fetchProductTypes
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'type-new', name: 'Newly published type' }]);
    useAuth.mockReturnValue({ user: { perms: [] } });
    useProductStudio.mockReturnValue({
      step: 'identity',
      setStep: vi.fn(),
      stepIndex: 0,
      state: { basePriceMinor: 0, productId: null, title: '', storeId: '' },
      setState: vi.fn(),
      stores: [],
      categories: [],
      brands: [],
      error: '',
      setError: vi.fn(),
      saving: false,
      isDirty: false,
      success: '',
      goNext: vi.fn(),
      goPrev: vi.fn(),
      handleSaveProduct: vi.fn(),
      completeness: vi.fn(() => 0),
      canonicalMatches: [],
      canonicalSearchResults: [],
      searchCanonical: vi.fn(),
      searchCanonicalFreeText: vi.fn(),
      existingVariants: [],
      loadExistingVariants: vi.fn(),
    });

    render(<ProductStudioPage />);
    expect(await screen.findByText('Product types loaded')).toBeTruthy();
    expect(fetchProductTypes).toHaveBeenCalledTimes(1);

    fireEvent.focus(window);

    expect(await screen.findByText('Newly published type')).toBeTruthy();
    expect(fetchProductTypes).toHaveBeenCalledTimes(2);
  });
});
