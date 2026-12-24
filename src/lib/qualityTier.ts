import { useSyncExternalStore } from 'react';
import {
  performanceProfile,
  type PerformanceProfileId,
} from '@/lib/performanceProfile';

export type QualityTier = 'standard' | 'realistic';

export interface QualityTierState {
  tier: QualityTier;
  profile: PerformanceProfileId;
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
  return performanceProfile.get().capabilities.isMobile;
}

function detectCapability(): boolean {
  const cap = performanceProfile.get().capabilities;
  return evaluateRealisticCapability({
    isMobile: cap.isMobile,
    saveData: cap.saveData,
    hardwareConcurrency: cap.hardwareConcurrency,
    hasWebGL2: cap.hasWebGL2,
    rendererString: cap.rendererString,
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
  const perf = performanceProfile.get();
  const isMobile = detectIsMobile();
  const saved = readSavedTier();
  let tier: QualityTier;
  let profile: PerformanceProfileId = perf.detectedProfile;

  if (saved === 'realistic' && detectCapability() && perf.detectedProfile !== 'fallback') {
    tier = 'realistic';
    profile = 'high';
    performanceProfile.setProfile('high', { autoDowngraded: false });
  } else if (saved === 'standard') {
    tier = 'standard';
    profile = perf.detectedProfile === 'high' ? 'balanced' : perf.detectedProfile;
    performanceProfile.setProfile(profile, { autoDowngraded: false });
  } else {
    const realisticCapable = detectCapability();
    tier = perf.detectedProfile === 'high' && realisticCapable ? 'realistic' : 'standard';
    profile = perf.detectedProfile;
  }

  return {
    tier,
    profile,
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
    const detected = performanceProfile.get().detectedProfile;
    const nextProfile: PerformanceProfileId =
      tier === 'realistic' ? 'high' : detected === 'high' ? 'balanced' : detected;
    performanceProfile.setProfile(nextProfile, { autoDowngraded: false });
    commit({
      ...state,
      tier,
      profile: nextProfile,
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
    if (state.tier === 'standard') {
      const stepped = performanceProfile.stepDown();
      if (stepped && stepped !== state.profile) {
        commit({
          ...state,
          profile: stepped,
          autoDowngraded: true,
        });
      }
      return;
    }
    const stepped = performanceProfile.stepDown() ?? 'balanced';
    commit({
      ...state,
      tier: 'standard',
      profile: stepped,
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
    performanceProfile.resetForTests();
    commit(initialTierState());
  },
};

export function useQualityTier(): QualityTierState {
  return useSyncExternalStore(qualityTier.subscribe, qualityTier.get, qualityTier.get);
}
