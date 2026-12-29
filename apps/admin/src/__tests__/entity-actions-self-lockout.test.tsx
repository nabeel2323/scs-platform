import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const { getUser, adminRequest } = vi.hoisted(() => ({
  getUser: vi.fn(),
  adminRequest: vi.fn(),
}));

vi.mock('next/navigation', () => ({ usePathname: () => '/en/users' }));
vi.mock('../lib/auth', () => ({ getUser: () => getUser() }));
vi.mock('../lib/api', () => ({ adminRequest: (...args: unknown[]) => adminRequest(...args) }));
vi.mock('../hooks/useRequirePerms', () => ({
  useRequirePerms: () => ({ hasAccess: true }),
}));
vi.mock('../components/RecordFields', () => ({
  ErrorNotice: ({ message }: { message: string }) =>
    message ? <div role="alert">{message}</div> : null,
  RecordFields: () => null,
  textValue: (value: unknown) => String(value ?? '—'),
}));

import { UserStatusActions } from '../components/EntityActions';

describe('Admin user status actions', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('does not offer suspend or deactivate actions for the signed-in administrator', () => {
    getUser.mockReturnValue({ id: 'admin-1' });

    render(
      <UserStatusActions
        record={{ id: 'admin-1', status: 'ACTIVE' }}
        onDone={vi.fn()}
      />,
    );

    expect(screen.getByRole('note').textContent).toBe(
      'This is your current account; status changes are disabled.',
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(adminRequest).not.toHaveBeenCalled();
  });

  it('keeps status actions available for another user', () => {
    getUser.mockReturnValue({ id: 'admin-1' });

    render(
      <UserStatusActions
        record={{ id: 'user-2', status: 'ACTIVE' }}
        onDone={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Suspend' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Deactivate' })).toBeTruthy();
  });
});
