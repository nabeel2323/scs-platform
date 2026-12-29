import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const { api, auth, router } = vi.hoisted(() => ({
  api: {
    fetchProfile: vi.fn(), updateProfile: vi.fn(), createOrganization: vi.fn(),
    joinOrganization: vi.fn(), createStore: vi.fn(), fetchStore: vi.fn(),
    fetchWarehouses: vi.fn(), fetchOrgDocuments: vi.fn(), fetchOrgVerifications: vi.fn(),
    createWarehouse: vi.fn(), registerDocument: vi.fn(), presignDocumentUpload: vi.fn(),
    createDocumentUploadIdempotencyKey: vi.fn(), resolveDocumentMimeType: vi.fn(),
    submitVerification: vi.fn(), fetchOnboardingCheckpoint: vi.fn(), saveOnboardingCheckpoint: vi.fn(),
  },
  auth: { getUser: vi.fn(), switchOrg: vi.fn(), getSession: vi.fn() },
  router: { push: vi.fn() },
}));

vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}));
vi.mock('../lib/api', () =>
  Object.fromEntries(Object.entries(api).map(([key, fn]) => [key, (...args: unknown[]) => fn(...args)])),
);
vi.mock('../lib/auth', () => ({
  getUser: (...args: unknown[]) => auth.getUser(...args),
  switchOrg: (...args: unknown[]) => auth.switchOrg(...args),
  getSession: (...args: unknown[]) => auth.getSession(...args),
}));
vi.mock('@scs/ui-kit', () => ({
  PageHeader: ({ title, subtitle }: { title: string; subtitle?: string }) => <header><h1>{title}</h1>{subtitle ? <p>{subtitle}</p> : null}</header>,
}));

import MerchantRegistrationPage from '../app/merchant/register/page';
import MerchantOnboardingPage from '../app/merchant/onboard/page';

const profile = {
  id: 'user-1', fullName: 'New User', email: null, activeOrgId: 'org-1',
  organizations: [{ id: 'org-1', name: 'Example Org', membershipStatus: 'ACTIVE' }],
};
const emptyCheckpoint = { orgId: null, stage: 'PROFILE', resourceIds: {}, operationKeys: {} };

describe('merchant onboarding checkpoint recovery', () => {
  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    Object.values(auth).forEach((fn) => fn.mockReset());
    router.push.mockReset();
    api.fetchProfile.mockResolvedValue(profile);
    api.saveOnboardingCheckpoint.mockImplementation(async (value: Record<string, unknown>) => ({
      ...value, resourceIds: value['resourceIds'] || {}, operationKeys: value['operationKeys'] || {},
    }));
    auth.getUser.mockReturnValue({ fullName: 'New User' });
    auth.switchOrg.mockResolvedValue(undefined);
    auth.getSession.mockReturnValue({ activeOrgId: 'org-1' });
  });
  afterEach(() => cleanup());

  it('blocks registration mutations until a failed checkpoint read is retried', async () => {
    api.fetchOnboardingCheckpoint.mockRejectedValueOnce(new Error('Checkpoint service unavailable'))
      .mockResolvedValueOnce(emptyCheckpoint);
    render(<MerchantRegistrationPage />);
    expect((await screen.findByRole('alert')).textContent).toContain('Checkpoint service unavailable');
    const next = screen.getByRole('button', { name: /Next/ }) as HTMLButtonElement;
    expect(next.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Retry progress recovery' }));
    await waitFor(() => expect((screen.getByRole('button', { name: /Next/ }) as HTMLButtonElement).disabled).toBe(false));
    expect(api.fetchOnboardingCheckpoint).toHaveBeenCalledTimes(2);
    expect(api.createOrganization).not.toHaveBeenCalled();
  });

  it('blocks returning-merchant mutations until the active-org checkpoint is restored', async () => {
    api.fetchOnboardingCheckpoint.mockRejectedValueOnce(new Error('Checkpoint service unavailable'))
      .mockResolvedValueOnce({ ...emptyCheckpoint, orgId: 'org-1' });
    render(<MerchantOnboardingPage />);
    expect((await screen.findByRole('alert')).textContent).toContain('Checkpoint service unavailable');
    const next = screen.getByRole('button', { name: /Next/ }) as HTMLButtonElement;
    expect(next.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Retry progress recovery' }));
    await waitFor(() => expect((screen.getByRole('button', { name: /Next/ }) as HTMLButtonElement).disabled).toBe(false));
    expect(api.fetchOnboardingCheckpoint).toHaveBeenCalledTimes(2);
    expect(api.createStore).not.toHaveBeenCalled();
  });


  it('does not continue registration when switching to the checkpoint organization fails', async () => {
    api.fetchOnboardingCheckpoint
      .mockResolvedValueOnce({
        orgId: 'org-2',
        stage: 'STORE',
        resourceIds: { organizationId: 'org-2' },
        operationKeys: { store: '8b7b6f1a-34f0-4b79-9d8b-1e5b7d4a9c01' },
      })
      .mockResolvedValueOnce({
        orgId: 'org-2',
        stage: 'STORE',
        resourceIds: { organizationId: 'org-2' },
        operationKeys: { store: '8b7b6f1a-34f0-4b79-9d8b-1e5b7d4a9c01' },
      });
    auth.switchOrg.mockRejectedValueOnce(new Error('Organization switch unavailable'))
      .mockResolvedValueOnce(undefined);

    render(<MerchantRegistrationPage />);
    expect((await screen.findByRole('alert')).textContent).toContain('Organization switch unavailable');
    expect((screen.getByRole('button', { name: /Next/ }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Retry progress recovery' }));
    await waitFor(() => expect((screen.getByRole('button', { name: /Next/ }) as HTMLButtonElement).disabled).toBe(false));
    expect(auth.switchOrg).toHaveBeenCalledTimes(2);
  });

  it('binds a first-time returning-merchant checkpoint to the active organization', async () => {
    api.fetchOnboardingCheckpoint.mockResolvedValueOnce(emptyCheckpoint);
    render(<MerchantOnboardingPage />);
    await waitFor(() => expect(api.saveOnboardingCheckpoint).toHaveBeenCalledWith({
      flowType: 'ONBOARD', stage: 'PROFILE', orgId: 'org-1',
    }));
    await waitFor(() => expect((screen.getByRole('button', { name: /Next/ }) as HTMLButtonElement).disabled).toBe(false));
  });
});
