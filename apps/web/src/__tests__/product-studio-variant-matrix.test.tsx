import { describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach } from 'vitest';

vi.mock('../hooks/useProductStudioMessages', () => ({
  useProductStudioMessages: () => (key: string) => key,
}));

import VariantMatrix from '../app/merchant/product-studio/components/VariantMatrix';

const internalId = 'c72e6f41-8a35-4d92-b1e6-1234567890ab';

afterEach(() => cleanup());

const baseProps = {
  enabledCombinations: new Set<string>(),
  onToggleCombination: vi.fn(),
  onToggleAll: vi.fn(),
};

describe('Merchant Product Studio variant dimension labels', () => {
  it('uses a safe fallback instead of displaying an internal attribute UUID', () => {
    render(
      <VariantMatrix
        {...baseProps}
        schema={{
          attributes: [
            {
              attributeDefinitionId: internalId,
              displayOrder: 0,
              definition: {
                id: internalId,
                code: internalId,
                name: internalId,
                nameAr: null,
                type: 'TEXT',
                scope: 'VARIANT',
                unit: null,
                description: null,
              },
              options: [
                {
                  id: 'option-navy',
                  value: 'navy',
                  valueAr: null,
                  label: 'Navy',
                  sortOrder: 0,
                },
              ],
            },
          ],
        } as any}
      />,
    );

    expect(screen.getAllByText('Unnamed attribute').length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toContain(internalId);
  });

  it('preserves a readable attribute name', () => {
    render(
      <VariantMatrix
        {...baseProps}
        schema={{
          attributes: [
            {
              attributeDefinitionId: internalId,
              displayOrder: 0,
              definition: {
                id: internalId,
                code: 'screen-size',
                name: 'Screen size',
                nameAr: null,
                type: 'TEXT',
                scope: 'VARIANT',
                unit: null,
                description: null,
              },
              options: [
                {
                  id: 'option-15',
                  value: '15-inch',
                  valueAr: null,
                  label: '15-inch',
                  sortOrder: 0,
                },
              ],
            },
          ],
        } as any}
      />,
    );

    expect(screen.getAllByText('Screen size').length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toContain(internalId);
  });
});
