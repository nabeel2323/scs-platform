import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const { adminRequest, downloadCatalogImportReport } = vi.hoisted(() => ({
  adminRequest: vi.fn(),
  downloadCatalogImportReport: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'import-1' }),
}));
vi.mock('../lib/api', () => ({
  adminRequest: (...args: unknown[]) => adminRequest(...args),
  downloadCatalogImportReport: (...args: unknown[]) => downloadCatalogImportReport(...args),
}));
vi.mock('../hooks/useRequirePerms', () => ({
  useRequirePerms: () => ({ hasAccess: true, missingPerms: [] }),
}));
vi.mock('../components/detail', () => ({
  AdminDetailHeader: ({ title }: { title: string }) => (
    <header>
      <h1>{title}</h1>
    </header>
  ),
  AdminDetailTabs: ({
    tabs,
    activeKey,
    onChange,
  }: {
    tabs: { key: string; label: string }[];
    activeKey: string;
    onChange: (key: string) => void;
  }) => (
    <nav>
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          aria-pressed={activeKey === tab.key}
          onClick={() => onChange(tab.key)}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  ),
  AdminDetailSection: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  ),
  AdminKeyValueGrid: ({
    items,
  }: {
    items: { key: string; label: string; value: React.ReactNode }[];
  }) => (
    <dl>
      {items.map((item) => (
        <div key={item.key}>
          <dt>{item.label}</dt>
          <dd data-testid={`value-${item.key}`}>{item.value}</dd>
        </div>
      ))}
    </dl>
  ),
  AdminStatusBadge: ({ status }: { status: string }) => <span>{status}</span>,
  AdminCopyButton: () => null,
  AdminRelatedTable: ({ data }: { data: Record<string, unknown>[] }) => (
    <div data-testid="issue-table">{data.length} issue rows</div>
  ),
  AdminLoadingSkeleton: () => <div role="status">Loading import detail</div>,
  AdminErrorState: ({
    title,
    message,
    onRetry,
  }: {
    title: string;
    message: string;
    onRetry: () => void;
  }) => (
    <div role="alert">
      <strong>{title}</strong>
      <span>{message}</span>
      <button type="button" onClick={onRetry}>Retry issue details</button>
    </div>
  ),
  AdminEmptyState: ({ title, description }: { title: string; description: string }) => (
    <div>
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
  ),
  formatDate: () => 'Today',
}));

import ImportJobDetailPage from '../app/catalog-import/[id]/page';

const completedImport = {
  id: 'import-1',
  fileName: 'catalog-expanded.xlsx',
  fileSize: 1024,
  importType: 'FULL_CATALOG',
  status: 'COMPLETED_WITH_ERRORS',
  totalRows: 9761,
  processedRows: 9761,
  createdRows: 7772,
  updatedRows: 0,
  unchangedRows: 0,
  rejectedRows: 4,
  skippedRows: 1985,
  errorCount: 4,
  warningCount: 0,
  createdAt: '2026-12-27T10:00:00.000Z',
  startedAt: '2026-12-27T10:01:00.000Z',
  completedAt: '2026-12-27T10:03:00.000Z',
};

describe('admin catalog import detail accounting', () => {
  beforeEach(() => {
    adminRequest.mockReset();
    downloadCatalogImportReport.mockReset().mockResolvedValue(undefined);
    adminRequest.mockImplementation((path: string) => {
      if (path.endsWith('/errors')) return Promise.resolve([]);
      return Promise.resolve(completedImport);
    });
  });

  afterEach(() => cleanup());

  it('shows skipped rows and separates row outcomes from validation diagnostics', async () => {
    render(<ImportJobDetailPage />);

    expect(await screen.findByRole('heading', { name: 'Import: catalog-expanded.xlsx' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Summary' }));

    expect(screen.getByText('Skipped')).toBeTruthy();
    expect(screen.getByTestId('value-skippedRows').textContent).toBe('1,985');
    expect(screen.getByTestId('value-classifiedRows').textContent).toBe('9,761');
    expect(screen.getByTestId('value-unprocessedRows').textContent).toBe('0');
    expect(screen.getByTestId('value-outcomeAccounting').textContent).toContain(
      'All 9,761 rows have a recorded outcome.',
    );
    expect(screen.getByText('Validation errors')).toBeTruthy();
    expect(screen.getByTestId('value-errorCount').textContent).toBe('4');
  });

  it('flags a mismatch instead of displaying no errors when issue records are absent', async () => {
    render(<ImportJobDetailPage />);

    expect(await screen.findByRole('heading', { name: 'Import: catalog-expanded.xlsx' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Execution Issues' }));

    const warning = await screen.findByRole('alert');
    expect(warning.textContent).toContain('4 validation errors');
    expect(warning.textContent).toContain('no persisted records');
    expect(screen.queryByText('No recorded issue details')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Download issue report' }));
    await waitFor(() => expect(downloadCatalogImportReport).toHaveBeenCalledWith('import-1'));
  });

  it('reports rows that were processed without a classified outcome', async () => {
    adminRequest.mockResolvedValue({
      ...completedImport,
      skippedRows: 0,
    });

    render(<ImportJobDetailPage />);
    expect(await screen.findByRole('heading', { name: 'Import: catalog-expanded.xlsx' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Summary' }));

    expect(screen.getByTestId('value-outcomeAccounting').textContent).toContain(
      '1,985 processed rows have no outcome',
    );
  });
});
