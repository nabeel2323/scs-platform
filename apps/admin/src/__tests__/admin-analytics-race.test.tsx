import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const { fetchAnalyticsEvents, fetchAnalyticsActivity, fetchDataQualityMetrics, route } = vi.hoisted(() => ({
  fetchAnalyticsEvents: vi.fn(),
  fetchAnalyticsActivity: vi.fn(),
  fetchDataQualityMetrics: vi.fn(),
  route: { pathname: '/en/analytics' },
}));

vi.mock('next/navigation', () => ({ usePathname: () => route.pathname }));
vi.mock('../lib/api', () => ({
  fetchAnalyticsEvents: (...args: unknown[]) => fetchAnalyticsEvents(...args),
  fetchAnalyticsActivity: (...args: unknown[]) => fetchAnalyticsActivity(...args),
  fetchDataQualityMetrics: (...args: unknown[]) => fetchDataQualityMetrics(...args),
}));
vi.mock('../hooks/useRequirePerms', () => ({ useRequirePerms: () => ({ hasAccess: true }) }));
vi.mock('../components/detail', () => ({
  AdminDetailSection: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  ),
  AdminLoadingSkeleton: () => <div role="status">Loading analytics</div>,
  formatDate: () => 'Today',
}));

import AnalyticsPage from '../app/analytics/page';
import DataQualityPage from '../app/data-quality/page';

const oldEvent = { eventType: 'old-event', count: 2 };
const newEvent = { eventType: 'new-event', count: 5 };

describe('admin analytics request ordering and recovery', () => {
  beforeEach(() => {
    route.pathname = '/en/analytics';
    fetchAnalyticsEvents.mockReset();
    fetchAnalyticsActivity.mockReset();
    fetchDataQualityMetrics.mockReset();
    fetchAnalyticsEvents.mockResolvedValue([newEvent]);
    fetchAnalyticsActivity.mockResolvedValue([]);
    fetchDataQualityMetrics.mockResolvedValue({
      totalProducts: 100,
      missingImages: 4,
      missingDescription: 3,
      missingCategory: 2,
      missingBrand: 1,
      orphanedVariants: 0,
      incompleteOffers: 5,
    });
  });
  afterEach(() => cleanup());

  it('ignores an older date-range response after a newer range has loaded', async () => {
    let resolveFirst!: (value: Array<typeof oldEvent>) => void;
    const first = new Promise<Array<typeof oldEvent>>((resolve) => {
      resolveFirst = resolve;
    });
    fetchAnalyticsEvents.mockImplementationOnce(() => first).mockResolvedValueOnce([newEvent]);

    const { container } = render(<AnalyticsPage />);
    await waitFor(() => expect(fetchAnalyticsEvents).toHaveBeenCalledTimes(1));
    const fromInput = container.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(fromInput, { target: { value: '2026-10-01' } });

    await waitFor(() => expect(fetchAnalyticsEvents).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('new-event')).toBeTruthy();

    await act(async () => {
      resolveFirst([oldEvent]);
    });
    expect(screen.queryByText('old-event')).toBeNull();
    expect(screen.getByText('new-event')).toBeTruthy();
  });

  it('exposes a retry action after the event-count read fails', async () => {
    fetchAnalyticsEvents
      .mockRejectedValueOnce(new Error('Analytics events unavailable'))
      .mockResolvedValueOnce([newEvent]);

    render(<AnalyticsPage />);
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Analytics events unavailable',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry events' }));
    expect(await screen.findByText('new-event')).toBeTruthy();
  });
  it('renders Arabic analytics labels and RTL metadata from the route locale', async () => {
    route.pathname = '/ar/analytics';
    fetchAnalyticsEvents.mockResolvedValue([{ eventType: 'search_performed', count: '6' }]);

    render(<AnalyticsPage />);

    expect(await screen.findByRole('heading', { name: 'التحليلات' })).toBeTruthy();
    expect(document.querySelector('main[lang="ar"][dir="rtl"]')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'عدد الأحداث' })).toBeTruthy();
    expect(screen.getByText(/أنواع الأحداث/)).toBeTruthy();
  });

  it('renders Arabic data-quality metrics and RTL metadata', async () => {
    route.pathname = '/ar/data-quality';

    render(<DataQualityPage />);

    expect(await screen.findByRole('heading', { name: 'جودة البيانات' })).toBeTruthy();
    expect(document.querySelector('main[lang="ar"][dir="rtl"]')).toBeTruthy();
    expect(screen.getByText('صور مفقودة')).toBeTruthy();
    expect(screen.getByText('منتجات لا تحتوي على أي صور أو وسائط')).toBeTruthy();
    expect(screen.getAllByText(/المنتجات/).length).toBeGreaterThan(0);
  });

  it('sums PostgreSQL bigint string counts numerically instead of concatenating them', async () => {
    fetchAnalyticsEvents.mockResolvedValue([
      { eventType: 'search_performed', count: '6' },
      { eventType: 'product_viewed', count: '2' },
      { eventType: 'filter_used', count: '1' },
    ]);

    render(<AnalyticsPage />);

    expect(await screen.findByText(/3 event types · 9 total events/)).toBeTruthy();
    expect(screen.getByText('6')).toBeTruthy();
  });

});
