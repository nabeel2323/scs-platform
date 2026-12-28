import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LocaleSwitcher } from '../components/LocaleSwitcher';
import { isAuthenticated } from '../lib/auth';
import { updateProfile } from '../lib/buyer-api';

const navigation = vi.hoisted(() => ({ push: vi.fn() }));
const route = vi.hoisted(() => ({ pathname: '/ar/account' }));

vi.mock('next/navigation', () => ({
  useRouter: () => navigation,
  usePathname: () => route.pathname,
}));
vi.mock('../lib/auth', () => ({ isAuthenticated: vi.fn() }));
vi.mock('../lib/buyer-api', () => ({ updateProfile: vi.fn() }));

const mockedAuthenticated = vi.mocked(isAuthenticated);
const mockedUpdateProfile = vi.mocked(updateProfile);

describe('web locale preference switcher', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    route.pathname = '/ar/account';
    document.cookie = 'scs_locale=; Max-Age=0; Path=/';
    mockedAuthenticated.mockReturnValue(false);
    mockedUpdateProfile.mockResolvedValue({ locale: 'en' } as Awaited<ReturnType<typeof updateProfile>>);
  });
  afterEach(() => cleanup());

  it('stores a guest preference in a cookie and preserves the current route', async () => {
    render(<LocaleSwitcher />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'en' } });

    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/en/account'));
    expect(document.cookie).toContain('scs_locale=en');
    expect(mockedUpdateProfile).not.toHaveBeenCalled();
  });

  it('persists an authenticated preference before changing the route', async () => {
    mockedAuthenticated.mockReturnValue(true);
    render(<LocaleSwitcher />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'en' } });

    await waitFor(() => expect(mockedUpdateProfile).toHaveBeenCalledWith({ locale: 'en' }));
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/en/account'));
    expect(document.cookie).toContain('scs_locale=en');
  });

  it('keeps the current route and reports a failed account preference save', async () => {
    mockedAuthenticated.mockReturnValue(true);
    mockedUpdateProfile.mockRejectedValue(new Error('offline'));
    render(<LocaleSwitcher />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'en' } });

    expect((await screen.findByRole('alert')).textContent).toContain('تعذر حفظ تفضيل اللغة');
    expect(navigation.push).not.toHaveBeenCalled();
    expect(document.cookie).not.toContain('scs_locale=en');
  });
});
