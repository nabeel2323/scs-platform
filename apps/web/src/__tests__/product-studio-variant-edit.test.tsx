import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('next/navigation', () => ({
  usePathname: () => '/en/merchant/product-studio',
}));

vi.mock('../app/merchant/product-studio/steps/StepIdentity', () => ({
  StepCard: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section><h2>{title}</h2>{children}</section>
  ),
}));
vi.mock('../app/merchant/product-studio/components/VariantMatrix', () => ({ default: () => null }));

import StepVariants from '../app/merchant/product-studio/steps/StepVariants';

const variant = {
  id: 'variant-1',
  productId: 'product-1',
  sku: 'SKU-001',
  title: 'Blue Large',
  titleAr: null,
  barcode: null,
  unit: 'PCS',
  weightGrams: 250,
  isActive: true,
  updatedAt: '2026-12-06T00:00:00.000Z',
};

const variantSchemaState = {
  productTypeSchema: {
    attributes: [{
      attributeDefinitionId: 'attribute-color',
      definition: {
        id: 'attribute-color',
        code: 'color',
        name: 'Color',
        nameAr: null,
        type: 'TEXT',
        scope: 'VARIANT',
        unit: null,
        description: null,
      },
      options: [],
    }],
  },
} as any;

describe('Product Studio merchant variant editing', () => {
  const onSaveVariant = vi.fn();
  const onSaveVariantAttributes = vi.fn();

  beforeEach(() => {
    onSaveVariant.mockReset().mockResolvedValue(true);
    onSaveVariantAttributes.mockReset().mockResolvedValue(true);
  });

  afterEach(() => cleanup());

  it('saves scalar fields and typed values through the edit handlers', async () => {
    render(
      <StepVariants
        state={variantSchemaState}
        setState={vi.fn() as any}
        existingVariants={[variant]}
        editMode
        variantAttributeValues={{ 'variant-1': { 'attribute-color': 'blue' } }}
        onSaveVariant={onSaveVariant}
        onSaveVariantAttributes={onSaveVariantAttributes}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Blue XL' } });
    fireEvent.change(screen.getByLabelText('Color'), { target: { value: 'navy' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save variant' }));

    await waitFor(() => expect(onSaveVariant).toHaveBeenCalledWith(
      'variant-1',
      expect.objectContaining({ title: 'Blue XL', isActive: true }),
      variant.updatedAt,
      { 'attribute-color': 'navy' },
    ));
    expect(onSaveVariantAttributes).not.toHaveBeenCalled();
  });

  it('keeps the editor open when the atomic variant update fails', async () => {
    onSaveVariant.mockResolvedValue(false);
    render(
      <StepVariants
        state={variantSchemaState}
        setState={vi.fn() as any}
        existingVariants={[variant]}
        editMode
        variantAttributeValues={{ 'variant-1': { 'attribute-color': 'blue' } }}
        onSaveVariant={onSaveVariant}
        onSaveVariantAttributes={onSaveVariantAttributes}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save variant' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Variant details and typed attributes were not saved');
    expect(screen.getByRole('button', { name: 'Save variant' })).toBeTruthy();
    expect(onSaveVariantAttributes).not.toHaveBeenCalled();
  });
});


describe('merchant variant attribute labels', () => {
  const labelSaveVariant = vi.fn();
  const labelSaveVariantAttributes = vi.fn();

  beforeEach(() => {
    labelSaveVariant.mockReset().mockResolvedValue(true);
    labelSaveVariantAttributes.mockReset().mockResolvedValue(true);
  });

  it('does not expose an internal attribute UUID when creating a variant without a display label', () => {
    const internalId = 'b43f1c82-5e72-4b91-8d3a-1234567890ab';
    const state = {
      ...variantSchemaState,
      productTypeSchema: {
        attributes: [{
          attributeDefinitionId: internalId,
          definition: { id: internalId, code: internalId, name: '', type: 'TEXT', scope: 'VARIANT' },
          options: [],
        }],
      },
    } as any;

    render(
      <StepVariants
        state={state}
        setState={vi.fn() as any}
        existingVariants={[]}
        editMode
        onCreateVariant={vi.fn().mockResolvedValue(variant)}
        onSaveVariantAttributes={labelSaveVariantAttributes}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Add variant' }));
    expect(screen.getByLabelText('Unnamed attribute')).toBeTruthy();
    expect(document.body.textContent).not.toContain(internalId);
  });

  it('does not expose an internal attribute UUID when editing a variant without a display label', () => {
    const internalId = 'a19c7d30-4b62-4f81-9c25-0987654321ab';
    const state = {
      ...variantSchemaState,
      productTypeSchema: {
        attributes: [{
          attributeDefinitionId: internalId,
          definition: { id: internalId, code: internalId, name: '', type: 'TEXT', scope: 'VARIANT' },
          options: [],
        }],
      },
    } as any;

    render(
      <StepVariants
        state={state}
        setState={vi.fn() as any}
        existingVariants={[variant]}
        editMode
        variantAttributeValues={{ 'variant-1': { [internalId]: 'blue' } }}
        onSaveVariant={labelSaveVariant}
        onSaveVariantAttributes={labelSaveVariantAttributes}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Unnamed attribute')).toBeTruthy();
    expect(document.body.textContent).not.toContain(internalId);
  });
});
