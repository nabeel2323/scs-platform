import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const { fetchCatalogImports, retryCatalogImport } = vi.hoisted(() => ({
  fetchCatalogImports: vi.fn(),
  retryCatalogImport: vi.fn(),
}));

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock('../lib/api', () => ({
  uploadCatalogImport: vi.fn(),
  fetchCatalogImports: (...args: unknown[]) => fetchCatalogImports(...args),
  fetchCatalogImportPreview: vi.fn(),
  executeCatalogImport: vi.fn(),
  retryCatalogImport: (...args: unknown[]) => retryCatalogImport(...args),
  fetchCatalogImportErrors: vi.fn(),
  downloadCatalogTemplate: vi.fn(),
  downloadCatalogImportReport: vi.fn(),
  exportCatalog: vi.fn(),
}));
vi.mock('../hooks/useRequirePerms', () => ({
  useRequirePerms: () => ({ hasAccess: true, missingPerms: [] }),
  AccessDenied: () => <div>Access denied</div>,
}));
vi.mock('@scs/ui-kit', () => ({
  PageHeader: ({ title }: { title: string }) => (
    <header>
      <h1>{title}</h1>
    </header>
  ),
  colors: {
    surface: '#fff',
    border: '#ddd',
    ink: '#111',
    muted: '#888',
    brand: { 500: '#aaa', 700: '#333' },
  },
  typeScale: { h3: {}, bodySm: {}, body: {} },
  radii: { sm: 4, md: 8, lg: 12 },
  shadows: { sm: '' },
}));

import CatalogImportPage from '../app/catalog-import/page';

describe('admin catalog import history recovery', () => {
  beforeEach(() => {
    fetchCatalogImports.mockReset();
    retryCatalogImport.mockReset();
    fetchCatalogImports.mockResolvedValue([]);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });


  it('requires an explicit confirmation before retrying a completed-with-errors import', async () => {
    const confirm = vi.fn().mockReturnValue(false);
    vi.stubGlobal('confirm', confirm);
    fetchCatalogImports.mockResolvedValue([
      {
        id: 'import-1',
        fileName: 'catalog.xlsx',
        status: 'COMPLETED_WITH_ERRORS',
        totalRows: 10,
        createdRows: 7,
        updatedRows: 0,
        errorCount: 2,
        createdAt: '2026-12-27T10:00:00.000Z',
      },
    ]);

    render(<CatalogImportPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Retry import catalog.xlsx after revalidation' }));

    expect(confirm).toHaveBeenCalledWith(
      expect.stringContaining('Previously committed matching entities are classified as unchanged'),
    );
    expect(retryCatalogImport).not.toHaveBeenCalled();
  });

  it('retries only after confirmation and explains the idempotent revalidation behavior', async () => {
    const confirm = vi.fn().mockReturnValue(true);
    vi.stubGlobal('confirm', confirm);
    fetchCatalogImports.mockResolvedValue([
      {
        id: 'import-1',
        fileName: 'catalog.xlsx',
        status: 'COMPLETED_WITH_ERRORS',
        totalRows: 10,
        createdRows: 7,
        updatedRows: 0,
        errorCount: 2,
        createdAt: '2026-12-27T10:00:00.000Z',
      },
    ]);
    retryCatalogImport.mockResolvedValue({
      created: 0,
      updated: 0,
      unchanged: 7,
      rejected: 0,
      skipped: 0,
      errors: [],
      entityBreakdown: {},
      structuredErrors: [],
    });

    render(<CatalogImportPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Retry import catalog.xlsx after revalidation' }));

    await waitFor(() => expect(retryCatalogImport).toHaveBeenCalledWith('import-1'));
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('does not show a successful empty history after a failed import read and retries', async () => {
    fetchCatalogImports
      .mockRejectedValueOnce(new Error('Import history unavailable'))
      .mockResolvedValueOnce([]);

    render(<CatalogImportPage />);

    expect((await screen.findByRole('alert')).textContent).toContain('Import history unavailable');
    expect(screen.queryByText('No imports yet. Upload a workbook to get started.')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Retry imports' }));
    expect(
      await screen.findByText('No imports yet. Upload a workbook to get started.'),
    ).toBeTruthy();
    expect(fetchCatalogImports).toHaveBeenCalledTimes(2);
  });
});
