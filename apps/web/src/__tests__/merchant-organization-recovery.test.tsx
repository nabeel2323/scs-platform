import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const { api } = vi.hoisted(() => ({
  api: {
    fetchProfile: vi.fn(),
    fetchOrganization: vi.fn(),
    updateOrganization: vi.fn(),
    fetchOrgMembers: vi.fn(),
    addOrgMember: vi.fn(),
    removeOrgMember: vi.fn(),
    lookupOrgMember: vi.fn(),
    fetchRoles: vi.fn(),
    fetchOrgDocuments: vi.fn(),
    presignDocumentDownload: vi.fn(),
    presignDocumentUpload: vi.fn(),
    registerDocument: vi.fn(),
    fetchOrgVerifications: vi.fn(),
    submitVerification: vi.fn(),
    submitOrgUpdateRequest: vi.fn(),
    fetchOrgUpdateRequests: vi.fn(),
    fetchMyStores: vi.fn(),
    fetchStore: vi.fn(),
    updateStore: vi.fn(),
    fetchWarehouses: vi.fn(),
  },
}));

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock('../components/AuthProvider', () => ({
  useAuth: () => ({
    user: { perms: ['merchant:stores:write', 'identity:organizations:write'] },
    loading: false,
  }),
}));
vi.mock('../lib/api', () =>
  Object.fromEntries(
    Object.entries(api).map(([key, fn]) => [key, (...args: unknown[]) => fn(...args)]),
  ),
);
vi.mock('@scs/contracts', () => ({
  DOCUMENT_STATUS_LABELS: {},
  UPDATE_REQUEST_STATUS_LABELS: {},
}));
vi.mock('../components/Shared', () => ({
  LoadingSpinner: () => <div>Loading</div>,
  EmptyState: ({
    title,
    description,
    action,
  }: {
    title: string;
    description?: string;
    action?: React.ReactNode;
  }) => (
    <section>
      <h2>{title}</h2>
      {description ? <p>{description}</p> : null}
      {action}
    </section>
  ),
  ErrorBanner: ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
    <div role="alert">
      <span>{message}</span>
      {onRetry ? <button onClick={onRetry}>Retry</button> : null}
    </div>
  ),
  StatusBadge: ({ status }: { status: string }) => <span>{status}</span>,
  formatDate: (value: string) => value,
}));
vi.mock('@scs/ui-kit', () => ({
  PageHeader: ({ title, subtitle }: { title: string; subtitle?: string }) => (
    <header>
      <h1>{title}</h1>
      {subtitle ? <p>{subtitle}</p> : null}
    </header>
  ),
}));

import MerchantOrganizationPage from '../app/merchant/organization/page';

const organization = {
  id: 'org-1',
  type: 'RETAILER',
  name: 'Example Organization',
  legalName: null,
  taxId: null,
  country: 'SA',
  verificationStatus: 'PENDING',
  inviteCode: null,
  isActive: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('merchant organization auxiliary read recovery', () => {
  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    api.fetchProfile.mockResolvedValue({
      activeOrgId: organization.id,
      organizations: [{ ...organization, membershipStatus: 'ACTIVE' }],
    });
    api.fetchOrganization.mockResolvedValue(organization);
    api.fetchOrgMembers.mockResolvedValue([]);
    api.fetchOrgDocuments.mockResolvedValue([]);
    api.fetchOrgVerifications.mockResolvedValue([]);
    api.submitVerification.mockResolvedValue({ id: 'new-request' });
    api.fetchOrgUpdateRequests.mockResolvedValue([]);
    api.fetchMyStores.mockResolvedValue([]);
    api.fetchRoles.mockResolvedValue([]);
  });

  afterEach(() => cleanup());

  it('edits the organization country using the complete ISO country list', async () => {
    api.fetchOrganization.mockResolvedValue(organization);
    api.updateOrganization.mockResolvedValue({ ...organization, country: 'NL' });
    render(<MerchantOrganizationPage />);

    const country = await screen.findByLabelText('Organization country');
    const businessType = screen.getByLabelText('Organization business type');
    // Wait for the async organization hydration effect to finish before editing.
    await waitFor(() => expect((country as HTMLSelectElement).value).toBe('SA'));
    fireEvent.change(country, { target: { value: 'NL' } });
    fireEvent.change(businessType, { target: { value: 'WHOLESALER' } });
    await waitFor(() => expect((country as HTMLSelectElement).value).toBe('NL'));
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(await screen.findByText('Organization details updated successfully')).toBeTruthy();
    expect(api.updateOrganization).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({ country: 'NL', type: 'WHOLESALER' }),
    );
    expect(screen.getByRole('option', { name: /Netherlands/ })).toBeTruthy();
  });

  it('surfaces a failed verification-history read and recovers through Retry', async () => {
    api.fetchOrgVerifications
      .mockRejectedValueOnce(new Error('Verification history unavailable'))
      .mockResolvedValueOnce([]);

    render(<MerchantOrganizationPage />);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Verification history unavailable',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Example Organization')).toBeTruthy();
    expect(api.fetchOrgVerifications).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Verification history unavailable')).toBeNull();
  });

  it('lets a merchant resubmit the same store after an admin requests corrections', async () => {
    const store = {
      id: 'store-1', orgId: 'org-1', displayName: 'Example Store',
      description: null, currency: 'SAR', locale: 'en', address: {},
    };
    api.fetchMyStores.mockResolvedValue([{ id: 'store-1' }]);
    api.fetchStore.mockResolvedValue(store);
    api.fetchWarehouses.mockResolvedValue([]);
    api.fetchOrgVerifications
      .mockResolvedValueOnce([{
        id: 'request-1', storeId: 'store-1', orgId: 'org-1',
        status: 'REJECTED', decisionNotes: 'Please upload the current registration certificate.',
        rejectionReasons: ['Expired commercial registration'], submittedAt: '2026-12-01T10:00:00Z', reviewedAt: '2026-12-01T11:00:00Z',
      }])
      .mockResolvedValueOnce([{
        id: 'request-2', storeId: 'store-1', orgId: 'org-1',
        status: 'SUBMITTED', decisionNotes: null, rejectionReasons: [],
        submittedAt: '2026-12-02T10:00:00Z', reviewedAt: null,
      }]);
    api.fetchOrganization.mockResolvedValue({ ...organization, verificationStatus: 'PENDING' });

    render(<MerchantOrganizationPage />);
    expect(await screen.findByText('Expired commercial registration')).toBeTruthy();
    expect(screen.getAllByText('Expired commercial registration')).toHaveLength(1);
    fireEvent.click(await screen.findByRole('button', { name: 'Resubmit for verification' }));

    expect(await screen.findByText('Your updated verification request has been submitted.')).toBeTruthy();
    expect(api.submitVerification).toHaveBeenCalledWith('store-1');
    expect(api.fetchOrgVerifications).toHaveBeenCalledTimes(2);
  });



  it('keeps deactivated organizations read-only for store/document writes while preserving document reads', async () => {
    const store = {
      id: 'store-1', orgId: 'org-1', displayName: 'Example Store',
      description: null, currency: 'SAR', locale: 'en', address: {},
    };
    api.fetchProfile.mockResolvedValue({
      activeOrgId: organization.id,
      organizations: [{ ...organization, isActive: false, membershipStatus: 'ACTIVE' }],
    });
    api.fetchMyStores.mockResolvedValue([{ id: store.id }]);
    api.fetchStore.mockResolvedValue(store);
    api.fetchWarehouses.mockResolvedValue([]);
    api.fetchOrgDocuments.mockResolvedValue([{
      id: 'doc-1', orgId: 'org-1', storeId: null, docType: 'COMMERCIAL_REG',
      fileName: 'registration.pdf', mimeType: 'application/pdf', fileSize: 1024,
      verificationStatus: 'PENDING', uploadedBy: 'user-1', reviewedBy: null,
      reviewedAt: null, rejectionReason: null, expiresAt: null,
      createdAt: '2026-12-01T10:00:00.000Z',
    }]);

    render(<MerchantOrganizationPage />);

    expect(await screen.findByText('Organization Deactivated')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '+ Upload Document' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save Store Info' })).toBeNull();
    expect(await screen.findByRole('button', { name: 'Download registration.pdf' })).toBeTruthy();
  });

  it('does not silently treat a failed update-request read as an empty history', async () => {
    api.fetchOrgUpdateRequests.mockRejectedValueOnce(new Error('Update requests unavailable'));

    render(<MerchantOrganizationPage />);

    expect((await screen.findByRole('alert')).textContent).toContain('Update requests unavailable');
    expect(screen.queryByText('Update Requests')).toBeTruthy();
    expect(screen.queryByText('No update requests')).toBeNull();
  });

  it('sends explicit empty strings when clearing optional organization legal details', async () => {
    const orgWithLegalDetails = {
      ...organization,
      legalName: 'Old Legal Name',
      taxId: 'OLD-TAX-ID',
    };
    api.fetchOrganization.mockResolvedValue(orgWithLegalDetails);
    api.updateOrganization.mockResolvedValue({
      ...orgWithLegalDetails,
      legalName: '',
      taxId: '',
    });

    render(<MerchantOrganizationPage />);

    fireEvent.change(await screen.findByLabelText('Legal name'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Tax ID'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    await screen.findByText('Organization details updated successfully');
    expect(api.updateOrganization).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({ legalName: '', taxId: '' }),
    );
  });

  it('removes cleared city, street and postal code from the embedded store editor payload', async () => {
    const store = {
      id: 'store-1',
      orgId: 'org-1',
      displayName: 'Example Store',
      description: 'Store description',
      currency: 'SAR',
      locale: 'en',
      address: { country: 'SA', city: 'Riyadh', street: 'Old Street', zip: '12345' },
    };
    api.fetchMyStores.mockResolvedValue([{ id: store.id }]);
    api.fetchStore.mockResolvedValue(store);
    api.fetchWarehouses.mockResolvedValue([]);
    api.updateStore.mockResolvedValue({ ...store, address: { country: 'SA' } });

    render(<MerchantOrganizationPage />);

    fireEvent.change(await screen.findByLabelText('Street'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('City'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('ZIP code'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Store Info' }));

    await screen.findByText('Store information updated successfully');
    const payload = api.updateStore.mock.calls[0]?.[1] as { address: Record<string, unknown> } | undefined;
    if (!payload) throw new Error('Expected the store update payload');
    expect(payload.address).not.toHaveProperty('street');
    expect(payload.address).not.toHaveProperty('city');
    expect(payload.address).not.toHaveProperty('zip');
    expect(payload.address).toHaveProperty('country', 'SA');
  });


  it('round-trips the complete embedded store profile and preserves unrelated address metadata', async () => {
    const store = {
      id: 'store-1',
      orgId: 'org-1',
      displayName: 'Example Store',
      description: 'Store description',
      currency: 'SYP',
      locale: 'ar',
      timezone: 'Asia/Damascus',
      logoUrl: 'https://example.test/logo.png',
      coverUrl: 'https://example.test/cover.png',
      address: {
        country: 'SY', city: 'Damascus', street: 'Old Street', zip: '12345',
        region: 'Damascus Governorate', district: 'Old City', building: '12',
        addressLine2: 'Floor 2', phone: '+963111111111',
        email: 'store@example.test', website: 'https://store.example.test',
        legacyMetadata: 'keep-me',
      },
    };
    api.fetchMyStores.mockResolvedValue([{ id: store.id }]);
    api.fetchStore.mockResolvedValue(store);
    api.fetchWarehouses.mockResolvedValue([]);
    api.updateStore.mockImplementation(async (_id, payload) => ({ ...store, ...payload }));

    render(<MerchantOrganizationPage />);

    expect((await screen.findByLabelText('Store timezone') as HTMLInputElement).value).toBe('Asia/Damascus');
    expect((screen.getByLabelText('Store logo URL') as HTMLInputElement).value).toBe(store.logoUrl);
    expect((screen.getByLabelText('Store cover image URL') as HTMLInputElement).value).toBe(store.coverUrl);
    fireEvent.change(screen.getByLabelText('Region or state'), { target: { value: 'Aleppo' } });
    fireEvent.change(screen.getByLabelText('District'), { target: { value: 'New District' } });
    fireEvent.change(screen.getByLabelText('Building'), { target: { value: '24' } });
    fireEvent.change(screen.getByLabelText('Address line 2'), { target: { value: 'Suite 4' } });
    fireEvent.change(screen.getByLabelText('Store contact phone'), { target: { value: '+963222222222' } });
    fireEvent.change(screen.getByLabelText('Store contact email'), { target: { value: 'new@example.test' } });
    fireEvent.change(screen.getByLabelText('Store website'), { target: { value: 'https://new.example.test' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Store Info' }));

    await screen.findByText('Store information updated successfully');
    const payload = api.updateStore.mock.calls[0]?.[1] as {
      timezone: string; logoUrl: string; coverUrl: string; address: Record<string, unknown>;
    } | undefined;
    if (!payload) throw new Error('Expected the store update payload');
    expect(payload).toMatchObject({
      timezone: 'Asia/Damascus',
      logoUrl: store.logoUrl,
      coverUrl: store.coverUrl,
    });
    expect(payload.address).toMatchObject({
      country: 'SY', region: 'Aleppo', district: 'New District', building: '24',
      addressLine2: 'Suite 4', phone: '+963222222222',
      email: 'new@example.test', website: 'https://new.example.test',
      legacyMetadata: 'keep-me',
    });
  });

  it('shows country and business type in merchant update-request history', async () => {
    api.fetchOrganization.mockResolvedValue({
      ...organization,
      verificationStatus: 'VERIFIED',
    });
    api.fetchOrgUpdateRequests.mockResolvedValue([{
      id: 'request-1',
      orgId: 'org-1',
      requestedBy: 'user-1',
      payload: { country: 'NL', type: 'WHOLESALER' },
      status: 'PENDING',
      decisionNotes: null,
      decidedBy: null,
      decidedAt: null,
      createdAt: '2026-12-09T10:00:00.000Z',
    }]);

    render(<MerchantOrganizationPage />);

    expect(await screen.findByText(/Country: NL/)).toBeTruthy();
    expect(screen.getByText(/Business type: WHOLESALER/)).toBeTruthy();
  });

  it('does not silently treat a failed store-directory read as missing store data', async () => {
    api.fetchMyStores.mockRejectedValueOnce(new Error('Store directory unavailable'));

    render(<MerchantOrganizationPage />);

    expect((await screen.findByRole('alert')).textContent).toContain('Store directory unavailable');
  });
});
