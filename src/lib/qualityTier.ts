import { useSyncExternalStore } from 'react';

export type QualityTier = 'standard' | 'realistic';

export interface QualityTierState {
  tier: QualityTier;
  isMobile: boolean;
  /** True when the current session auto-downgraded from realistic to standard. */
  autoDowngraded: boolean;
  /** Optional one-line explanation shown in a toast after toggle or auto-downgrade. */
  notice: { text: string; nonce: number } | null;
}

export const QUALITY_TIER_STORAGE_KEY = 'city_quality_tier';

const LOW_END_GPU_PATTERN =
  /swiftshader|llvmpipe|software|mesa|intel.*(gma|hd graphics [234]|hd graphics 500|hd graphics 510)|adreno\s*[234]|adreno\s*50[0-9]|mali-[234t]|powervr/i;

export interface CapabilityProbeInput {
  isMobile: boolean;
  saveData: boolean;
  hardwareConcurrency: number;
  hasWebGL2: boolean;
  rendererString: string;
}

/** Pure helper so unit tests can verify capability heuristics deterministically. */
export function evaluateRealisticCapability(input: CapabilityProbeInput): boolean {
  if (input.isMobile) return false;
  if (input.saveData) return false;
  if (!input.hasWebGL2) return false;
  if (input.hardwareConcurrency < 4) return false;
  if (input.rendererString && LOW_END_GPU_PATTERN.test(input.rendererString)) return false;
  return true;
}

function detectIsMobile(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    (window.matchMedia?.('(max-width: 767px)').matches ?? false) ||
    (window.matchMedia?.('(pointer: coarse)').matches ?? false)
  );
}

function detectCapability(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const isMobile = detectIsMobile();
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  const saveData = Boolean(nav.connection?.saveData);
  const hardwareConcurrency = navigator.hardwareConcurrency ?? 0;

  if (isMobile || saveData || hardwareConcurrency < 4) {
    return false;
  }

  let hasWebGL2 = false;
  let rendererString = '';
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (gl) {
      hasWebGL2 = true;
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        rendererString = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '');
      }
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    hasWebGL2 = false;
  }

  return evaluateRealisticCapability({
    isMobile,
    saveData,
    hardwareConcurrency,
    hasWebGL2,
    rendererString,
  });
}

function readSavedTier(): QualityTier | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(QUALITY_TIER_STORAGE_KEY);
    if (raw === 'standard' || raw === 'realistic') return raw;
  } catch {
    /* storage unavailable */
  }
  return null;
}

function initialTierState(): QualityTierState {
  const isMobile = detectIsMobile();
  const saved = readSavedTier();
  const tier: QualityTier = saved ?? (detectCapability() ? 'realistic' : 'standard');
  return {
    tier,
    isMobile,
    autoDowngraded: false,
    notice: null,
  };
}

let state: QualityTierState = initialTierState();
const listeners = new Set<() => void>();

function commit(next: QualityTierState) {
  state = next;
  listeners.forEach((l) => l());
}

export const qualityTier = {
  get: (): QualityTierState => state,
  isRealistic: (): boolean => state.tier === 'realistic',
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  setTier(tier: QualityTier, opts: { persist?: boolean; noticeText?: string } = {}) {
    const { persist = true, noticeText } = opts;
    if (persist && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(QUALITY_TIER_STORAGE_KEY, tier);
      } catch {
        /* ignore */
      }
    }
    commit({
      ...state,
      tier,
      autoDowngraded: false,
      notice: noticeText ? { text: noticeText, nonce: Date.now() } : state.notice,
    });
  },
  toggle() {
    const next: QualityTier = state.tier === 'realistic' ? 'standard' : 'realistic';
    qualityTier.setTier(next, {
      persist: true,
      noticeText:
        next === 'realistic'
          ? 'Realistic mode on — real assets load automatically when available.'
          : 'Standard mode on — lightweight procedural city active.',
    });
  },
  downgrade(reason = 'Switched to Standard graphics to keep frame rate smooth.') {
    if (state.tier === 'standard') return;
    commit({
      ...state,
      tier: 'standard',
      autoDowngraded: true,
      notice: { text: reason, nonce: Date.now() },
    });
  },
  clearNotice() {
    if (!state.notice) return;
    commit({ ...state, notice: null });
  },
  /** Test helper to re-evaluate initial state after changing mocks/localStorage. */
  resetForTests() {
    commit(initialTierState());
  },
};

export function useQualityTier(): QualityTierState {
  return useSyncExternalStore(qualityTier.subscribe, qualityTier.get, qualityTier.get);
}
