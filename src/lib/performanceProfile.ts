import { useSyncExternalStore } from 'react';
import { ASSET_BUDGETS } from '@/config/assetManifest';

export type PerformanceProfileId = 'high' | 'balanced' | 'performance' | 'fallback';

export type WaterQualityMode = 'shader' | 'lite' | 'flat';
export type HdriQualityMode = '2k' | '1k' | 'none';
export type AssetDetailLevel = 'full' | 'core' | 'essential' | 'procedural';

export interface PerformanceProfileSpec {
  id: PerformanceProfileId;
  label: string;
  targetFps: number;
  minDpr: number;
  maxDpr: number;
  antialias: boolean;
  shadows: boolean;
  shadowMapSize: number;
  postProcessing: boolean;
  enableIbl: boolean;
  hdriResolution: HdriQualityMode;
  waterMode: WaterQualityMode;
  maxAnimatedRigs: number;
  maxAnimatedDistance: number;
  /** Update cadence for distant / secondary animation ticks (1 = every frame, 2 = 30Hz, 3 = 20Hz). */
  animationTickDivisor: 1 | 2 | 3;
  maxPointLights: number;
  particleDensityScale: number;
  propDensityScale: number;
  maxTextureAnisotropy: number;
  prefer1kTextures: boolean;
  enablePbrTextures: boolean;
  enableFuturisticDrones: boolean;
  maxFuturisticDrones: number;
  assetDetailLevel: AssetDetailLevel;
  enableBackdropBlur: boolean;
}

export const PERFORMANCE_PROFILES: Record<PerformanceProfileId, PerformanceProfileSpec> = {
  high: {
    id: 'high',
    label: 'High Performance',
    targetFps: 60,
    minDpr: 1.0,
    maxDpr: 1.75,
    antialias: true,
    shadows: true,
    shadowMapSize: 1024,
    postProcessing: true,
    enableIbl: true,
    hdriResolution: '2k',
    waterMode: 'shader',
    maxAnimatedRigs: 40,
    maxAnimatedDistance: 38,
    animationTickDivisor: 1,
    maxPointLights: 8,
    particleDensityScale: 1.0,
    propDensityScale: 1.0,
    maxTextureAnisotropy: 8,
    prefer1kTextures: false,
    enablePbrTextures: true,
    enableFuturisticDrones: true,
    maxFuturisticDrones: 22,
    assetDetailLevel: 'full',
    enableBackdropBlur: true,
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced',
    targetFps: 60,
    minDpr: 0.9,
    maxDpr: 1.4,
    antialias: true,
    shadows: false,
    shadowMapSize: 512,
    postProcessing: false,
    enableIbl: false,
    hdriResolution: 'none',
    waterMode: 'lite',
    maxAnimatedRigs: 6,
    maxAnimatedDistance: 30,
    animationTickDivisor: 1,
    maxPointLights: 5,
    particleDensityScale: 0.65,
    propDensityScale: 0.72,
    maxTextureAnisotropy: 4,
    prefer1kTextures: true,
    enablePbrTextures: false,
    enableFuturisticDrones: true,
    maxFuturisticDrones: 14,
    assetDetailLevel: 'core',
    enableBackdropBlur: true,
  },
  performance: {
    id: 'performance',
    label: 'Performance',
    targetFps: 45,
    minDpr: 0.75,
    maxDpr: 1.15,
    antialias: false,
    shadows: false,
    shadowMapSize: 512,
    postProcessing: false,
    enableIbl: false,
    hdriResolution: 'none',
    waterMode: 'lite',
    maxAnimatedRigs: 4,
    maxAnimatedDistance: 24,
    animationTickDivisor: 2,
    maxPointLights: 3,
    particleDensityScale: 0.35,
    propDensityScale: 0.55,
    maxTextureAnisotropy: 2,
    prefer1kTextures: true,
    enablePbrTextures: false,
    enableFuturisticDrones: true,
    maxFuturisticDrones: 8,
    assetDetailLevel: 'essential',
    enableBackdropBlur: false,
  },
  fallback: {
    id: 'fallback',
    label: 'Fallback',
    targetFps: 30,
    minDpr: 0.45,
    maxDpr: 0.85,
    antialias: false,
    shadows: false,
    shadowMapSize: 512,
    postProcessing: false,
    enableIbl: false,
    hdriResolution: 'none',
    waterMode: 'flat',
    maxAnimatedRigs: 2,
    maxAnimatedDistance: 18,
    animationTickDivisor: 3,
    maxPointLights: 1,
    particleDensityScale: 0.15,
    propDensityScale: 0.35,
    maxTextureAnisotropy: 1,
    prefer1kTextures: true,
    enablePbrTextures: false,
    enableFuturisticDrones: false,
    maxFuturisticDrones: 0,
    assetDetailLevel: 'procedural',
    enableBackdropBlur: false,
  },
};

export interface DeviceCapabilitySnapshot {
  isMobile: boolean;
  isTablet: boolean;
  saveData: boolean;
  reducedMotion: boolean;
  hardwareConcurrency: number;
  deviceMemoryGb: number | null;
  hasWebGL2: boolean;
  hasWebGL1: boolean;
  rendererString: string;
  vendorString: string;
  maxTextureSize: number;
  devicePixelRatio: number;
  viewportWidth: number;
  viewportHeight: number;
  isSoftwareRenderer: boolean;
  gpuTier: 'discrete-or-apple' | 'integrated' | 'low-end' | 'software';
}

export interface AdaptiveRuntimeState {
  detectedProfile: PerformanceProfileId;
  activeProfile: PerformanceProfileId;
  spec: PerformanceProfileSpec;
  capabilities: DeviceCapabilitySnapshot;
  currentDpr: number;
  currentFps: number;
  averageFrameMs: number;
  autoAdjustedCount: number;
  autoDowngraded: boolean;
}

const SOFTWARE_RENDERER_RE = /swiftshader|llvmpipe|software|warp|basic render/i;
const HIGH_END_GPU_RE =
  /rtx|gtx\s*(?:10[678]|16|20|30|40|50)|radeon\s*rx|radeon\s*pro|vega\s*(?:56|64)|apple\s*m\d|apple\s*gpu|intel.*arc|quadro|tesla|geforce|adreno\s*(?:7|8)/i;
const WEAK_GPU_RE =
  /intel.*(?:hd(?:\s*graphics)?\s*(?:2|3|4|5)\d{2,3}|uhd(?:\s*graphics)?\s*6\d0|celeron|pentium|atom)|mali-[gt][1-6]|powervr|adreno\s*[345]|vivante/i;

export function classifyGpuTier(
  rendererString: string,
  hasWebGL2: boolean
): DeviceCapabilitySnapshot['gpuTier'] {
  if (!hasWebGL2 || SOFTWARE_RENDERER_RE.test(rendererString)) {
    return !hasWebGL2 ? 'low-end' : 'software';
  }
  if (HIGH_END_GPU_RE.test(rendererString)) {
    return 'discrete-or-apple';
  }
  if (WEAK_GPU_RE.test(rendererString)) {
    return 'low-end';
  }
  return 'integrated';
}

export function detectDeviceCapabilities(): DeviceCapabilitySnapshot {
  if (typeof window === 'undefined') {
    return {
      isMobile: false,
      isTablet: false,
      saveData: false,
      reducedMotion: false,
      hardwareConcurrency: 8,
      deviceMemoryGb: 8,
      hasWebGL2: true,
      hasWebGL1: true,
      rendererString: '',
      vendorString: '',
      maxTextureSize: 8192,
      devicePixelRatio: 1,
      viewportWidth: 1280,
      viewportHeight: 800,
      isSoftwareRenderer: false,
      gpuTier: 'integrated',
    };
  }

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const vw = window.innerWidth || window.screen?.width || 1280;
  const vh = window.innerHeight || window.screen?.height || 800;
  const coarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const touchPhoneUa = /Android.*Mobile|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const tabletUa = /iPad|Android(?!.*Mobile)|Tablet/i.test(ua);
  const isMobile = touchPhoneUa || (vw < 768 && coarsePointer);
  const isTablet = !isMobile && (tabletUa || (coarsePointer && vw >= 768 && vw <= 1280));

  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  const saveData = Boolean(nav.connection?.saveData);
  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hardwareConcurrency = nav.hardwareConcurrency ?? 4;
  const deviceMemoryGb = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;
  const devicePixelRatio = Math.max(1, window.devicePixelRatio || 1);

  let hasWebGL2 = false;
  let hasWebGL1 = false;
  let rendererString = '';
  let vendorString = '';
  let maxTextureSize = 4096;

  try {
    const canvas = document.createElement('canvas');
    const gl2 = canvas.getContext('webgl2', { powerPreference: 'high-performance' });
    const gl = gl2 ?? canvas.getContext('webgl');
    if (gl) {
      hasWebGL2 = Boolean(gl2);
      hasWebGL1 = true;
      const texLimit = gl.getParameter(gl.MAX_TEXTURE_SIZE);
      if (typeof texLimit === 'number' && texLimit > 0) {
        maxTextureSize = texLimit;
      }
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        rendererString = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '');
        vendorString = String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) ?? '');
      } else {
        rendererString = String(gl.getParameter(gl.RENDERER) ?? '');
      }
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    hasWebGL2 = false;
    hasWebGL1 = false;
  }

  const isSoftwareRenderer = SOFTWARE_RENDERER_RE.test(rendererString);
  const gpuTier = classifyGpuTier(rendererString, hasWebGL2);

  return {
    isMobile,
    isTablet,
    saveData,
    reducedMotion,
    hardwareConcurrency,
    deviceMemoryGb,
    hasWebGL2,
    hasWebGL1,
    rendererString,
    vendorString,
    maxTextureSize,
    devicePixelRatio,
    viewportWidth: vw,
    viewportHeight: vh,
    isSoftwareRenderer,
    gpuTier,
  };
}

/**
 * Pure heuristic selecting High Performance / Balanced / Performance / Fallback
 * from detected device hardware and browser capabilities.
 */
export function selectProfileForCapabilities(cap: DeviceCapabilitySnapshot): PerformanceProfileId {
  if (
    !cap.hasWebGL2 ||
    cap.isSoftwareRenderer ||
    cap.saveData ||
    cap.maxTextureSize < 4096 ||
    cap.hardwareConcurrency <= 2 ||
    (cap.deviceMemoryGb !== null && cap.deviceMemoryGb <= 2)
  ) {
    return 'fallback';
  }

  if (
    cap.isMobile ||
    cap.gpuTier === 'low-end' ||
    (cap.deviceMemoryGb !== null && cap.deviceMemoryGb <= 4 && cap.hardwareConcurrency <= 4) ||
    cap.hardwareConcurrency < 4
  ) {
    return 'performance';
  }

  const highMemDesktop =
    cap.deviceMemoryGb === null
      ? cap.hardwareConcurrency >= 8
      : cap.deviceMemoryGb >= 16 && cap.hardwareConcurrency >= 8;
  const desktopSize = cap.viewportWidth >= 1024 && !cap.isTablet;

  if (
    desktopSize &&
    !cap.reducedMotion &&
    (cap.gpuTier === 'discrete-or-apple' ||
      (cap.gpuTier === 'integrated' && highMemDesktop && cap.maxTextureSize >= 16384))
  ) {
    return 'high';
  }

  if (desktopSize && cap.hardwareConcurrency >= 4 && cap.gpuTier === 'integrated') {
    return 'balanced';
  }

  if (cap.isTablet) {
    return cap.gpuTier === 'discrete-or-apple' ? 'balanced' : 'performance';
  }

  return 'balanced';
}

const PROFILE_ORDER: PerformanceProfileId[] = ['high', 'balanced', 'performance', 'fallback'];

function buildSpec(profileId: PerformanceProfileId, cap: DeviceCapabilitySnapshot): PerformanceProfileSpec {
  const base = PERFORMANCE_PROFILES[profileId];
  const dpr = Math.max(1, cap.devicePixelRatio || 1);
  // Clamp maxDpr cleanly to hardware pixel density so we never supersample needlessly,
  // while scaling down cleanly on dense mobile screens.
  const maxDpr = Math.max(base.minDpr, Math.min(base.maxDpr, dpr));
  return {
    ...base,
    antialias: base.antialias && !cap.isMobile && maxDpr <= 1.6,
    maxDpr,
  };
}

function initialRuntimeState(): AdaptiveRuntimeState {
  const cap = detectDeviceCapabilities();
  const detected = selectProfileForCapabilities(cap);
  const spec = buildSpec(detected, cap);
  return {
    detectedProfile: detected,
    activeProfile: detected,
    spec,
    capabilities: cap,
    currentDpr: spec.maxDpr,
    currentFps: spec.targetFps,
    averageFrameMs: 1000 / spec.targetFps,
    autoAdjustedCount: 0,
    autoDowngraded: false,
  };
}

let runtimeState: AdaptiveRuntimeState = initialRuntimeState();
const runtimeListeners = new Set<() => void>();

function syncDomAttribute(state: AdaptiveRuntimeState) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-perf-profile', state.activeProfile);
  root.setAttribute('data-blur-mode', state.spec.enableBackdropBlur ? 'full' : 'lite');
}

syncDomAttribute(runtimeState);

// Keep the React snapshot stable when only diagnostic samples change.
let renderSnapshot = runtimeState;
function commitRuntime(next: AdaptiveRuntimeState) {
  renderSnapshot = next;
  runtimeState = next;
  syncDomAttribute(next);
  runtimeListeners.forEach((fn) => fn());
}

export const performanceProfile = {
  get: (): AdaptiveRuntimeState => runtimeState,
  subscribe: (fn: () => void) => {
    runtimeListeners.add(fn);
    return () => {
      runtimeListeners.delete(fn);
    };
  },
  setProfile(profileId: PerformanceProfileId, opts: { autoDowngraded?: boolean } = {}) {
    const spec = buildSpec(profileId, runtimeState.capabilities);
    const nextDpr = Math.min(spec.maxDpr, Math.max(spec.minDpr, runtimeState.currentDpr || spec.maxDpr));
    if (
      runtimeState.activeProfile === profileId &&
      runtimeState.currentDpr === nextDpr &&
      runtimeState.autoDowngraded === Boolean(opts.autoDowngraded)
    ) {
      return;
    }
    commitRuntime({
      ...runtimeState,
      activeProfile: profileId,
      spec,
      currentDpr: nextDpr,
      autoAdjustedCount: runtimeState.autoAdjustedCount + 1,
      autoDowngraded: Boolean(opts.autoDowngraded),
    });
  },
  stepDown(): PerformanceProfileId | null {
    const idx = PROFILE_ORDER.indexOf(runtimeState.activeProfile);
    if (idx < 0 || idx >= PROFILE_ORDER.length - 1) return null;
    const nextId = PROFILE_ORDER[idx + 1];
    this.setProfile(nextId, { autoDowngraded: true });
    return nextId;
  },
  stepUp(): PerformanceProfileId | null {
    const idx = PROFILE_ORDER.indexOf(runtimeState.activeProfile);
    const minCeilingIdx = PROFILE_ORDER.indexOf(runtimeState.detectedProfile);
    if (idx <= Math.max(0, minCeilingIdx)) return null;
    const nextId = PROFILE_ORDER[idx - 1];
    this.setProfile(nextId, { autoDowngraded: nextId !== runtimeState.detectedProfile });
    return nextId;
  },
  setDynamicDpr(dpr: number) {
    const clamped = Number(
      Math.max(runtimeState.spec.minDpr, Math.min(runtimeState.spec.maxDpr, dpr)).toFixed(2)
    );
    if (Math.abs(clamped - runtimeState.currentDpr) < 0.04) return;
    commitRuntime({
      ...runtimeState,
      currentDpr: clamped,
    });
  },
  reportFrameSample(avgMs: number, fps: number) {
    if (!Number.isFinite(avgMs) || avgMs <= 0) return;
    // Update metrics sparingly if difference is significant to keep store overhead tiny.
    const fpsRounded = Math.round(fps);
    const msRounded = Number(avgMs.toFixed(1));
    if (
      Math.abs(fpsRounded - runtimeState.currentFps) < 2 &&
      Math.abs(msRounded - runtimeState.averageFrameMs) < 1.5
    ) {
      return;
    }
    // Telemetry is polled by diagnostics. Don't re-render every scene subscriber.
    runtimeState = { ...runtimeState, currentFps: fpsRounded, averageFrameMs: msRounded };
  },
  refreshViewportMetrics() {
    if (typeof window === 'undefined') return;
    const vw = window.innerWidth || runtimeState.capabilities.viewportWidth;
    const vh = window.innerHeight || runtimeState.capabilities.viewportHeight;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const cap: DeviceCapabilitySnapshot = {
      ...runtimeState.capabilities,
      viewportWidth: vw,
      viewportHeight: vh,
      devicePixelRatio: dpr,
    };
    const spec = buildSpec(runtimeState.activeProfile, cap);
    const clampedDpr = Math.min(spec.maxDpr, Math.max(spec.minDpr, runtimeState.currentDpr));
    commitRuntime({
      ...runtimeState,
      capabilities: cap,
      spec,
      currentDpr: clampedDpr,
    });
  },
  resetForTests() {
    const initial = initialRuntimeState();
    commitRuntime(initial);
  },
  /** Exposed for AdaptiveDprGovernor hysteresis logic */
  constants: {
    downgradeFrameMs: ASSET_BUDGETS.downgradeFrameMsThreshold,
    downgradeSustainedMs: ASSET_BUDGETS.downgradeSustainedMs,
    upgradeSustainedMs: 9000,
  },
};

export function usePerformanceProfile(): AdaptiveRuntimeState {
  return useSyncExternalStore(
    performanceProfile.subscribe,
    () => renderSnapshot,
    () => renderSnapshot
  );
}
