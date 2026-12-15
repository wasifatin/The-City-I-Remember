// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const { signInWithOAuthMock } = vi.hoisted(() => ({
  signInWithOAuthMock: vi.fn().mockResolvedValue({ data: { url: 'https://accounts.google.com' }, error: null }),
}));

vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      signInWithOAuth: signInWithOAuthMock,
      signInWithOtp: vi.fn().mockResolvedValue({ error: null }),
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      signOut: vi.fn().mockResolvedValue({ error: null }),
    },
  },
}));

vi.mock('@/context/CityContext', () => ({
  useCity: () => ({
    authModalOpen: true,
    closeAuthModal: vi.fn(),
    user: null,
    completeAuthSignIn: vi.fn(),
    updateDisplayName: vi.fn(),
  }),
}));

import { AuthModal } from '@/components/auth/AuthModal';
import {
  getLinkedGmail,
  isCloudMultiUserMode,
  isGmailLockedOnly,
  startGoogleOAuthSignIn,
} from '@/lib/api/authApi';

beforeEach(() => {
  const map = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    key(i: number) {
      return Array.from(map.keys())[i] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
  };
  Object.defineProperty(window, 'localStorage', { value: mockStorage, configurable: true, writable: true });
  signInWithOAuthMock.mockClear();
});

afterEach(() => {
  cleanup();
});

describe('Cloud multi-user Google sign-in', () => {
  it('ignores stale localStorage lock keys and starts Google OAuth without prefilled Gmail', async () => {
    window.localStorage.setItem('city_linked_owner_gmail_v1', 'owner@gmail.com');
    window.localStorage.setItem('city_locked_owner_gmail_only_v1', '1');

    expect(isCloudMultiUserMode()).toBe(true);
    expect(getLinkedGmail()).toBe('');
    expect(isGmailLockedOnly()).toBe(false);

    await startGoogleOAuthSignIn();

    expect(signInWithOAuthMock).toHaveBeenCalledTimes(1);
    const callArg = signInWithOAuthMock.mock.calls[0][0];
    expect(callArg.provider).toBe('google');
    expect(callArg.options.queryParams.prompt).toBe('select_account');
    expect(callArg.options.queryParams.login_hint).toBeUndefined();
    expect(window.localStorage.getItem('city_linked_owner_gmail_v1')).toBeNull();
    expect(window.localStorage.getItem('city_locked_owner_gmail_only_v1')).toBeNull();
  });

  it('renders open Google sign-in UI without private vault lock or prefilled owner Gmail', async () => {
    window.localStorage.setItem('city_linked_owner_gmail_v1', 'owner@gmail.com');
    window.localStorage.setItem('city_locked_owner_gmail_only_v1', '1');

    render(<AuthModal />);

    expect(screen.queryByText(/Private vault locked/i)).toBeNull();
    expect(screen.queryByLabelText(/Link your Gmail account/i)).toBeNull();
    expect(screen.queryByText(/Only allow this Gmail on this browser/i)).toBeNull();

    const googleBtn = screen.getByRole('button', { name: /Continue with Google/i });
    fireEvent.click(googleBtn);

    await waitFor(() => {
      expect(signInWithOAuthMock).toHaveBeenCalledTimes(1);
    });
    expect(signInWithOAuthMock.mock.calls[0][0].options.queryParams.login_hint).toBeUndefined();
  });
});
