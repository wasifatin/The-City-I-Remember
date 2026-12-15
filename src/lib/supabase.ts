import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// Repair any stale double-hash OAuth callback URL (e.g. ?error=...#error=...#access_token=...)
// before GoTrueClient parses window.location during initialization.
if (typeof window !== 'undefined' && typeof window.history?.replaceState === 'function') {
  try {
    const hash = window.location.hash;
    const search = window.location.search;
    const tokenIdx = hash.indexOf('#access_token=');
    if (tokenIdx >= 0 && (tokenIdx > 0 || search.includes('error='))) {
      const cleanTokenHash = hash.slice(tokenIdx);
      const url = new URL(window.location.href);
      for (const k of ['error', 'error_code', 'error_description', 'sb']) {
        url.searchParams.delete(k);
      }
      const nextSearch = url.searchParams.toString();
      const nextUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${cleanTokenHash}`;
      window.history.replaceState({}, '', nextUrl);
    }
  } catch {
    // Ignore history cleanup errors
  }
}

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('http') &&
    supabaseAnonKey.length > 10
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;
