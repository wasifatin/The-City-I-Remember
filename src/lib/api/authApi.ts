import { hashString } from '@/lib/cityLayout';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { AuthUser } from '@/lib/api/types';

const LOCAL_AUTH_KEY = 'city_local_auth_v3';
const LINKED_GMAIL_KEY = 'city_linked_owner_gmail_v1';
const LOCKED_GMAIL_ONLY_KEY = 'city_locked_owner_gmail_only_v1';
const AUTH_REDIRECT_PENDING_KEY = 'city_auth_redirect_pending_v1';

export function getCleanOAuthRedirectUrl(): string {
  if (typeof window === 'undefined') return '/';
  return `${window.location.origin}/`;
}

export function markOAuthRedirectPending() {
  if (typeof window === 'undefined') return;
  try {
    if (typeof window.sessionStorage?.setItem === 'function') {
      window.sessionStorage.setItem(AUTH_REDIRECT_PENDING_KEY, '1');
    }
  } catch {
    // Ignore storage errors
  }
}

export function consumeOAuthRedirectPending(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (typeof window.sessionStorage?.getItem !== 'function') return false;
    const pending = window.sessionStorage.getItem(AUTH_REDIRECT_PENDING_KEY) === '1';
    if (pending) window.sessionStorage.removeItem(AUTH_REDIRECT_PENDING_KEY);
    return pending;
  } catch {
    return false;
  }
}

export interface SessionUserLike {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

export interface ProfileRowLike {
  username?: string | null;
  avatar_url?: string | null;
  is_admin?: boolean | null;
  is_blocked?: boolean | null;
}

export function buildSessionAuthUser(
  authUser: SessionUserLike,
  profile?: ProfileRowLike | null
): AuthUser | null {
  const email = (authUser.email ?? '').trim();
  const sessionEmail = email.toLowerCase();
  const locked = getEnvOwnerGmail();
  if (locked && sessionEmail !== locked) {
    return null;
  }

  const meta = authUser.user_metadata ?? {};
  const metaName = [meta.full_name, meta.name, meta.username]
    .find((v): v is string => typeof v === 'string' && v.trim().length > 0)
    ?.trim();
  const emailPrefix = email ? email.split('@')[0] : '';
  const profileName =
    typeof profile?.username === 'string' && profile.username.trim().length > 0
      ? profile.username.trim()
      : null;

  const fallbackName = metaName || emailPrefix || `Resident ${authUser.id.slice(0, 6)}`;
  const username = profileName ?? fallbackName;

  return {
    id: authUser.id,
    email,
    username,
    avatarUrl:
      (typeof profile?.avatar_url === 'string' && profile.avatar_url) ||
      (typeof meta.avatar_url === 'string' ? meta.avatar_url : undefined),
    isAdmin: Boolean(profile?.is_admin) || isEnvAdminEmail(email),
    isBlocked: Boolean(profile?.is_blocked),
    needsDisplayNamePrompt: profileName
      ? profileName.startsWith('Resident ')
      : !metaName && !emailPrefix,
  };
}

function readLocalAuth(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_AUTH_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

function writeLocalAuth(user: AuthUser | null) {
  if (typeof window === 'undefined') return;
  try {
    if (!user) {
      window.localStorage.removeItem(LOCAL_AUTH_KEY);
    } else {
      window.localStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(user));
    }
  } catch {
    // Ignore storage errors
  }
}

export function getEnvOwnerGmail(): string {
  return ((import.meta.env.VITE_OWNER_GMAIL as string | undefined) ?? '').trim().toLowerCase();
}

export function isCloudMultiUserMode(): boolean {
  return Boolean(isSupabaseConfigured && supabase && !getEnvOwnerGmail());
}

export function getLinkedGmail(): string {
  if (isCloudMultiUserMode()) return '';
  const envGmail = getEnvOwnerGmail();
  if (typeof window === 'undefined') return envGmail;
  try {
    return (window.localStorage.getItem(LINKED_GMAIL_KEY) ?? envGmail).trim().toLowerCase();
  } catch {
    return envGmail;
  }
}

export function isGmailLockedOnly(): boolean {
  if (isCloudMultiUserMode()) return false;
  if (getEnvOwnerGmail()) return true;
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(LOCKED_GMAIL_ONLY_KEY) === '1';
  } catch {
    return false;
  }
}

export function setLinkedGmailLock(gmail: string | null, lockOnly: boolean) {
  if (typeof window === 'undefined') return;
  try {
    if (gmail) {
      window.localStorage.setItem(LINKED_GMAIL_KEY, gmail.trim().toLowerCase());
    }
    if (lockOnly) {
      window.localStorage.setItem(LOCKED_GMAIL_ONLY_KEY, '1');
    } else {
      window.localStorage.removeItem(LOCKED_GMAIL_ONLY_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function assertAllowedGmail(cleanEmail: string) {
  const locked = isGmailLockedOnly();
  const owner = getLinkedGmail();
  if (locked && owner && cleanEmail !== owner) {
    throw new Error(
      `This city diary is linked exclusively to ${owner}. Please sign in with that Gmail address.`
    );
  }
}

function isEnvAdminEmail(email: string | undefined): boolean {
  if (!email) return false;
  const list = ((import.meta.env.VITE_ADMIN_EMAILS as string | undefined) ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const owner = getEnvOwnerGmail();
  if (owner && email.toLowerCase() === owner) return true;
  return list.includes(email.toLowerCase());
}

export async function hydrateSessionUser(authUser: SessionUserLike): Promise<AuthUser | null> {
  if (!isSupabaseConfigured || !supabase) return readLocalAuth();

  const immediateCheck = buildSessionAuthUser(authUser);
  if (!immediateCheck) {
    await supabase.auth.signOut().catch(() => undefined);
    return null;
  }

  try {
    const { data: profile } = await supabase
      .from('profiles')
      .select('username, avatar_url, is_admin, is_blocked')
      .eq('id', authUser.id)
      .maybeSingle();

    return buildSessionAuthUser(authUser, profile as ProfileRowLike | null);
  } catch {
    return immediateCheck;
  }
}

export async function getCurrentSessionUser(): Promise<AuthUser | null> {
  if (isSupabaseConfigured && supabase) {
    const { data } = await supabase.auth.getSession();
    const authUser = data.session?.user;
    if (!authUser) return null;
    return hydrateSessionUser(authUser);
  }

  return readLocalAuth();
}

export async function sendMagicLinkSignIn(email: string): Promise<{
  mode: 'magic_link' | 'local';
  user?: AuthUser;
  message: string;
}> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  assertAllowedGmail(cleanEmail);

  if (isSupabaseConfigured && supabase) {
    markOAuthRedirectPending();
    const { error } = await supabase.auth.signInWithOtp({
      email: cleanEmail,
      options: { emailRedirectTo: getCleanOAuthRedirectUrl() },
    });
    if (error) throw new Error(error.message);
    return {
      mode: 'magic_link',
      message: 'A quiet lantern link is on its way to your inbox.',
    };
  }

  const localUser: AuthUser = {
    id: `local-${hashString(cleanEmail).toString(36)}`,
    email: cleanEmail,
    username: cleanEmail.split('@')[0],
    isAdmin: cleanEmail.startsWith('admin') || isEnvAdminEmail(cleanEmail),
    needsDisplayNamePrompt: true,
  };
  writeLocalAuth(localUser);
  return {
    mode: 'local',
    user: localUser,
    message: 'Welcome inside. Your local resident session is ready.',
  };
}

export async function startGoogleOAuthSignIn(
  gmailInput?: string,
  options?: { lockToGmailOnly?: boolean }
): Promise<{
  mode: 'oauth' | 'local';
  user?: AuthUser;
}> {
  const requested = gmailInput?.trim().toLowerCase();

  if (requested && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requested)) {
    throw new Error('Please enter a valid Gmail address (for example, yourname@gmail.com).');
  }

  if (isSupabaseConfigured && supabase) {
    if (isCloudMultiUserMode() && typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(LINKED_GMAIL_KEY);
        window.localStorage.removeItem(LOCKED_GMAIL_ONLY_KEY);
      } catch {
        // Ignore storage errors
      }
    } else if (requested) {
      assertAllowedGmail(requested);
      setLinkedGmailLock(requested, Boolean(options?.lockToGmailOnly ?? isGmailLockedOnly()));
    }

    const hintEmail = isCloudMultiUserMode() ? requested : requested || getLinkedGmail();
    markOAuthRedirectPending();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: getCleanOAuthRedirectUrl(),
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
          ...(hintEmail && hintEmail !== 'traveler@local.city' ? { login_hint: hintEmail } : {}),
        },
      },
    });
    if (error) throw new Error(error.message);
    return { mode: 'oauth' };
  }

  const savedLinked = getLinkedGmail();
  if (requested) {
    assertAllowedGmail(requested);
    setLinkedGmailLock(requested, Boolean(options?.lockToGmailOnly ?? isGmailLockedOnly()));
  }

  const effectiveEmail = requested || savedLinked || 'traveler@local.city';

  const isCustomGmail = effectiveEmail !== 'traveler@local.city';
  const localGoogleUser: AuthUser = {
    id: isCustomGmail ? `gmail-${hashString(effectiveEmail).toString(36)}` : 'local-google-resident',
    email: effectiveEmail,
    username: isCustomGmail ? effectiveEmail.split('@')[0] : 'Evening Traveler',
    isAdmin: isEnvAdminEmail(effectiveEmail),
    needsDisplayNamePrompt: !isCustomGmail,
  };
  writeLocalAuth(localGoogleUser);
  return { mode: 'local', user: localGoogleUser };
}

export async function updateProfileDisplayName(
  userId: string,
  displayName: string
): Promise<AuthUser | null> {
  const trimmed = displayName.trim().slice(0, 48);

  if (isSupabaseConfigured && supabase) {
    if (trimmed) {
      const { data: updatedRow, error } = await supabase
        .from('profiles')
        .update({ username: trimmed })
        .eq('id', userId)
        .select('id')
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!updatedRow) {
        const { error: insertErr } = await supabase
          .from('profiles')
          .insert({ id: userId, username: trimmed, is_admin: false });
        if (insertErr) throw new Error(insertErr.message);
      }
    }
    const refreshed = await getCurrentSessionUser();
    if (!refreshed) return null;
    return trimmed
      ? { ...refreshed, username: trimmed, needsDisplayNamePrompt: false }
      : { ...refreshed, needsDisplayNamePrompt: false };
  }

  const current = readLocalAuth();
  if (!current) return null;
  const updated: AuthUser = {
    ...current,
    username: trimmed || current.username,
    needsDisplayNamePrompt: false,
  };
  writeLocalAuth(updated);
  return updated;
}

export async function signOutSession(): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    await supabase.auth.signOut();
  }
  writeLocalAuth(null);
}
