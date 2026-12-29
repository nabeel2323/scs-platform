import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import StepMedia from '../app/merchant/product-studio/steps/StepMedia';
import { type StudioState } from '../hooks/useProductStudio';

vi.mock('next/navigation', () => ({
  usePathname: () => '/en/merchant/product-studio',
}));

const initialState = {
  useExistingProductId: null,
  mediaItems: [
    { id: 'media-1', storageKey: 'key-1', url: 'https://cdn.example/1.jpg', altText: 'Front', isPrimary: true },
    { id: 'media-2', storageKey: 'key-2', url: 'https://cdn.example/2.jpg', altText: 'Back', isPrimary: false },
  ],
} as unknown as StudioState;

function Harness(props: {
  onAddMedia: (url: string, altText?: string) => Promise<boolean>;
  onUpdateMedia: (id: string, input: { altText?: string | null; altTextAr?: string | null }) => Promise<boolean>;
  onRemoveMedia: (id: string) => Promise<boolean>;
  onReorderMedia: (ids: string[]) => Promise<boolean>;
}) {
  const [state, setState] = useState(initialState);
  return (
    <StepMedia
      state={state}
      setState={setState}
      editMode
      productId="product-1"
      existingMedia={[]}
      {...props}
    />
  );
}

afterEach(() => cleanup());

describe('Product Studio edit media persistence', () => {
  const callbacks = () => ({
    onAddMedia: vi.fn().mockResolvedValue(true),
    onUpdateMedia: vi.fn().mockResolvedValue(true),
    onRemoveMedia: vi.fn().mockResolvedValue(true),
    onReorderMedia: vi.fn().mockResolvedValue(true),
  });

  it('persists URL additions through the product media API callback', async () => {
    const cb = callbacks();
    render(<Harness {...cb} />);
    const input = screen.getByPlaceholderText('https://example.com/image.jpg');
    fireEvent.change(input, { target: { value: 'https://cdn.example/new.jpg' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(cb.onAddMedia).toHaveBeenCalledWith('https://cdn.example/new.jpg', ''));
  });

  it('persists alt text when the field loses focus', async () => {
    const cb = callbacks();
    render(<Harness {...cb} />);
    const input = screen.getAllByPlaceholderText('Alt text')[0]!;
    fireEvent.change(input, { target: { value: 'Updated front view' } });
    fireEvent.blur(input);
    await waitFor(() => expect(cb.onUpdateMedia).toHaveBeenCalledWith('media-1', { altText: 'Updated front view' }));
  });

  it('restores the last persisted alt text when the API update fails', async () => {
    const cb = callbacks();
    cb.onUpdateMedia.mockResolvedValue(false);
    render(<Harness {...cb} />);
    const input = screen.getAllByPlaceholderText('Alt text')[0] as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Unsaved alt text' } });
    fireEvent.blur(input);

    await waitFor(() => expect(input.value).toBe('Front'));
    expect(cb.onUpdateMedia).toHaveBeenCalledWith('media-1', { altText: 'Unsaved alt text' });
  });

  it('removes by persistent media ID instead of URL or storage key', async () => {
    const cb = callbacks();
    render(<Harness {...cb} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove image 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    await waitFor(() => expect(cb.onRemoveMedia).toHaveBeenCalledWith('media-1'));
  });

  it('persists the complete ordered list when moving an image', async () => {
    const cb = callbacks();
    render(<Harness {...cb} />);
    fireEvent.click(screen.getByRole('button', { name: 'Move image 2 up' }));
    await waitFor(() => expect(cb.onReorderMedia).toHaveBeenCalledWith(['media-2', 'media-1']));
  });
});
