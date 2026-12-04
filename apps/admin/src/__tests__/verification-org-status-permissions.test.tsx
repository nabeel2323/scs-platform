import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  perms: [] as string[],
  orgIsActive: true,
  fetchVerificationRequest: vi.fn(),
  fetchVerificationDocuments: vi.fn(),
  deactivateAdminOrganization: vi.fn(),
  reviewVerification: vi.fn(),
  presignDocumentDownload: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'request-1' }),
}));

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('../lib/auth', () => ({
  getUser: () => ({ id: 'admin-1', role: 'ADMIN', perms: mocks.perms }),
}));

vi.mock('../lib/api', () => ({
  fetchVerificationRequest: mocks.fetchVerificationRequest,
  fetchVerificationDocuments: mocks.fetchVerificationDocuments,
  deactivateAdminOrganization: mocks.deactivateAdminOrganization,
  reviewVerification: mocks.reviewVerification,
  presignDocumentDownload: mocks.presignDocumentDownload,
}));

vi.mock('@scs/ui-kit', () => ({
  PageHeader: ({ title, actions }: { title: string; actions?: React.ReactNode }) => (
    <header>
      <h1>{title}</h1>
      {actions}
    </header>
  ),
  Button: ({ children, onClick, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button onClick={onClick} {...props}>
      {children}
    </button>
  ),
  Card: ({ children }: { children: React.ReactNode }) => <section>{children}</section>,
  Modal: ({
    open,
    title,
    footer,
    children,
  }: {
    open: boolean;
    title: string;
    footer?: React.ReactNode;
    children: React.ReactNode;
  }) =>
    open ? (
      <div role="dialog">
        <h2>{title}</h2>
        {children}
        {footer}
      </div>
    ) : null,
  BreadcrumbDark: () => null,
  colors: {
    err: '#b00',
    errBg: '#fee',
    okBg: '#efe',
    ok: '#080',
    brand: { DEFAULT: '#123', 700: '#123' },
    muted: '#666',
  },
  typeScale: { body: {} },
  radii: { sm: 4 },
  shadows: {},
  transitions: {},
}));

import VerificationReviewPage from '../app/verification/[id]/page';

const READ = 'admin:merchants:read';
const REVIEW = 'merchant:verification:review';
const ORG_WRITE = 'admin:users:write';

beforeEach(() => {
  mocks.perms = [READ, REVIEW, ORG_WRITE];
  mocks.orgIsActive = true;
  mocks.fetchVerificationRequest.mockReset().mockImplementation(async () => ({
    id: 'request-1',
    storeId: 'store-1',
    status: 'SUBMITTED',
    org: {
      id: 'org-1', name: 'Example Org', legalName: 'Example Trading LLC',
      taxId: '123456789', country: 'SA', type: 'WHOLESALER',
      verificationStatus: 'PENDING', isActive: mocks.orgIsActive,
    },
    decisionNotes: null,
    resolvedAt: null,
    store: {
      id: 'store-1', orgId: 'org-1', displayName: 'Example Store', slug: 'example-store',
      status: 'ACTIVE', verificationStatus: 'PENDING', currency: 'SAR', locale: 'en',
      timezone: 'UTC', createdAt: '2026-11-01T00:00:00.000Z', address: null, description: null,
    },
  }));
  mocks.fetchVerificationDocuments.mockReset().mockResolvedValue([
    {
      id: 'org-doc-1',
      orgId: 'org-1',
      storeId: null,
      docType: 'COMMERCIAL_REG',
      fileName: 'legal-registration.pdf',
      mimeType: 'application/pdf',
      fileSize: 2048,
      storageKey: 'docs/org-1/org/legal-registration.pdf',
      verificationStatus: 'PENDING',
      uploadedBy: 'merchant-1',
      createdAt: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'store-doc-1',
      orgId: 'org-1',
      storeId: 'store-1',
      docType: 'TAX_CERT',
      fileName: 'store-tax.pdf',
      mimeType: 'application/pdf',
      fileSize: 1024,
      storageKey: 'docs/org-1/store-1/store-tax.pdf',
      verificationStatus: 'PENDING',
      uploadedBy: 'merchant-1',
      createdAt: '2026-12-01T11:00:00.000Z',
    },
  ]);
  mocks.deactivateAdminOrganization.mockReset().mockResolvedValue({});
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Verification organization status action permissions', () => {
  it('shows the legal organization identity required for review', async () => {
    render(<VerificationReviewPage />);
    expect(await screen.findByText('Legal Organization Details')).toBeTruthy();
    expect(screen.getByText('Example Trading LLC')).toBeTruthy();
    expect(screen.getByText('123456789')).toBeTruthy();
    expect(screen.getByText(/legal-registration\.pdf/)).toBeTruthy();
    expect(screen.getByText('Organization-wide document')).toBeTruthy();
    expect(screen.getByText('Document for this store')).toBeTruthy();
    expect(screen.queryByText('Document for another store · store-2')).toBeNull();
    expect(screen.getByText('WHOLESALER')).toBeTruthy();
    expect(screen.getByText('SA')).toBeTruthy();
  });


  it('keeps request details read-only for users with queue-read permission only', async () => {
    mocks.perms = [READ];
    render(<VerificationReviewPage />);

    expect(await screen.findByText('Legal Organization Details')).toBeTruthy();
    expect(screen.getByText('Example Trading LLC')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Decision' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Submit Decision' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Download' })).toBeNull();
  });

  it('rechecks admin:users:write before deactivating after permission loss', async () => {
    const { rerender } = render(<VerificationReviewPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Deactivate Merchant' }));
    expect(screen.getByRole('dialog')).toBeTruthy();

    mocks.perms = [READ, REVIEW];
    rerender(<VerificationReviewPage />);

    fireEvent.click(screen.getByRole('button', { name: /^Deactivate$/ }));
    await waitFor(() => expect(mocks.deactivateAdminOrganization).not.toHaveBeenCalled());
  });

  it('rechecks admin:users:write before reactivating after permission loss', async () => {
    mocks.orgIsActive = false;
    const { rerender } = render(<VerificationReviewPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Reactivate Merchant' }));
    expect(screen.getByRole('dialog')).toBeTruthy();

    mocks.perms = [READ, REVIEW];
    rerender(<VerificationReviewPage />);

    fireEvent.click(screen.getByRole('button', { name: /^Reactivate$/ }));
    await waitFor(() => expect(mocks.deactivateAdminOrganization).not.toHaveBeenCalled());
  });
});
