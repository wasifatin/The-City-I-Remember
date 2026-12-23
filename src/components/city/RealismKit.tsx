import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getAssetEntry } from '@/config/assetManifest';
import {
  environmentStore,
  getEnvironmentPreset,
  type EnvironmentPresetId,
} from '@/config/environmentPresets';
import type { WeatherCategory } from '@/config/weatherConfig';
import { usePerformanceProfile } from '@/lib/performanceProfile';
import { useQualityTier } from '@/lib/qualityTier';

export type HdriMood = 'day' | 'dusk' | 'night';

const MAX_CACHED_PMREM = 2;

const warnedHdri = new Set<string>();
const hdriProbeCache = new Map<string, boolean>();
const hdriProbeInFlight = new Map<string, Promise<boolean>>();

const HDRI_SUN_DIRECTION: Record<HdriMood, [number, number, number]> = {
  day: [34, 48, 28],
  dusk: [42, 16, 22],
  night: [30, 40, 24],
};

function warnHdriOnce(key: string, message: string) {
  if (warnedHdri.has(key)) return;
  warnedHdri.add(key);
  console.warn(`[RealismKit:${key}] ${message}`);
}

export function resolveHdriMood(opts: {
  isLight: boolean;
  weatherId?: WeatherCategory;
  timeTravelActive?: boolean;
  timeTravelMidYear?: number;
}): HdriMood {
  const isWarmMood = opts.weatherId === 'nostalgia' || opts.weatherId === 'hope';
  if (opts.isLight) {
    return isWarmMood ? 'dusk' : 'day';
  }
  if (isWarmMood || (opts.timeTravelActive && (opts.timeTravelMidYear ?? 2026) < 2005)) {
    return 'dusk';
  }
  return 'night';
}

export function getSunDirectionForHdri(mood: HdriMood): [number, number, number] {
  return HDRI_SUN_DIRECTION[mood];
}

export async function probeHdriUrl(url: string, moodKey: string): Promise<boolean> {
  if (hdriProbeCache.has(url)) return hdriProbeCache.get(url) ?? false;
  if (hdriProbeInFlight.has(url)) return hdriProbeInFlight.get(url)!;

  const task = (async () => {
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Range: 'bytes=0-15' },
        cache: 'no-store',
      });
      if (!res.ok) {
        hdriProbeCache.set(url, false);
        warnHdriOnce(moodKey, `HDRI missing (${res.status}) at ${url}; using procedural RoomEnvironment.`);
        return false;
      }
      const ct = (res.headers.get('content-type') ?? '').toLowerCase();
      if (ct.includes('text/html')) {
        hdriProbeCache.set(url, false);
        warnHdriOnce(moodKey, `No HDRI at ${url} (HTML fallback); using procedural RoomEnvironment.`);
        return false;
      }
      const buf = await res.arrayBuffer();
      const head = new TextDecoder().decode(new Uint8Array(buf.slice(0, 12)));
      const valid = head.startsWith('#?RADIANCE') || head.startsWith('#?RGBE');
      hdriProbeCache.set(url, valid);
      if (!valid) {
        warnHdriOnce(moodKey, `Invalid HDR header at ${url}; using procedural RoomEnvironment.`);
      }
      return valid;
    } catch {
      hdriProbeCache.set(url, false);
      warnHdriOnce(moodKey, `Unable to fetch ${url}; using procedural RoomEnvironment.`);
      return false;
    } finally {
      hdriProbeInFlight.delete(url);
    }
  })();

  hdriProbeInFlight.set(url, task);
  return task;
}

export function resetHdriCaches() {
  warnedHdri.clear();
  hdriProbeCache.clear();
  hdriProbeInFlight.clear();
}

export interface ProceduralEnvironmentProps {
  isLight: boolean;
  presetId?: EnvironmentPresetId;
  weatherId?: WeatherCategory;
  timeTravelActive?: boolean;
  timeTravelMidYear?: number;
  isMobile?: boolean;
  reducedMotion?: boolean;
  enabled?: boolean;
}

interface ActiveEnvState {
  cacheKey: string;
  url: string;
  label: string;
  rotationY: number;
  tex: THREE.Texture;
}

/**
 * Location-aware HDRI environment lighting with:
 * - Lazy loading of only the active HDR environment
 * - LRU PMREM cache (at most 2 targets in GPU memory at once)
 * - Correct orientation (scene.environmentRotation.y) & smooth intensity cross-fade
 * - Graceful RoomEnvironment fallback when offline, missing, or invalid
 */
export const ProceduralEnvironment: React.FC<ProceduralEnvironmentProps> = ({
  isLight,
  presetId = 'city-default',
  weatherId,
  timeTravelActive,
  timeTravelMidYear,
  isMobile = false,
  reducedMotion = false,
  enabled = true,
}) => {
  const { gl, scene } = useThree();
  const { tier } = useQualityTier();
  const perf = usePerformanceProfile();
  const iblEnabled = enabled && perf.spec.enableIbl;
  const preset = useMemo(() => getEnvironmentPreset(presetId), [presetId]);
  const mood = useMemo(
    () => resolveHdriMood({ isLight, weatherId, timeTravelActive, timeTravelMidYear }),
    [isLight, weatherId, timeTravelActive, timeTravelMidYear]
  );

  // Target HDRI asset URL & friendly label
  const targetSpec = useMemo(() => {
    const use1k = isMobile || perf.spec.hdriResolution === '1k' || tier === 'standard';
    if (preset.hdriAssetId) {
      const entry = getAssetEntry(preset.hdriAssetId);
      const url = use1k && entry.lod?.mobile ? entry.lod.mobile : entry.path;
      return {
        key: `${presetId}:${url}`,
        url,
        label: preset.name,
        rotationY: preset.rotationY,
      };
    }
    const entry = getAssetEntry(`hdri-${mood}`);
    const url = use1k && entry.lod?.mobile ? entry.lod.mobile : entry.path;
    return {
      key: `city-default-${mood}:${url}`,
      url,
      label: `Harbor ${mood === 'day' ? 'Day' : mood === 'dusk' ? 'Dusk' : 'Night'}`,
      rotationY: preset.rotationY,
    };
  }, [preset, presetId, mood, isMobile, tier, perf.spec.hdriResolution]);

  const targetIntensity = useMemo(() => {
    const lighting = isLight ? preset.day : preset.night;
    if (tier === 'standard' && presetId === 'city-default') {
      return isLight ? 0.56 : 0.34;
    }
    return lighting.envIntensity;
  }, [preset, presetId, isLight, tier]);

  const [activeEnv, setActiveEnv] = useState<ActiveEnvState | null>(null);

  // LRU cache mapping URL -> PMREM render target (max 2 live GPU targets)
  const pmremCacheRef = useRef<Map<string, THREE.WebGLRenderTarget>>(new Map());
  const pendingSwapRef = useRef<ActiveEnvState | null>(null);
  const fadeStateRef = useRef<'steady' | 'fade-out' | 'fade-in'>('steady');
  const activeKeyRef = useRef<string | null>(null);
  const targetRotationRef = useRef<number>(preset.rotationY);
  const targetIntensityRef = useRef<number>(targetIntensity);

  targetRotationRef.current = preset.rotationY;
  targetIntensityRef.current = targetIntensity;

  // Fallback RoomEnvironment while HDRI is absent or loading initially (skipped when IBL disabled on low-end tiers)
  const roomFallbackNeeded = iblEnabled && activeEnv === null;
  useEffect(() => {
    if (!iblEnabled) {
      scene.environment = null;
      return;
    }
    if (!roomFallbackNeeded) return;
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const target = pmrem.fromScene(room, 0.04);
    scene.environment = target.texture;
    scene.environmentIntensity = isLight ? 0.52 : 0.32;
    room.dispose();
    return () => {
      if (scene.environment === target.texture) {
        scene.environment = null;
      }
      target.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, isLight, roomFallbackNeeded, iblEnabled]);

  // Apply loaded HDRI PMREM texture & orientation cleanly
  useEffect(() => {
    if (!iblEnabled || !activeEnv) return;
    scene.environment = activeEnv.tex;
    if ('environmentRotation' in scene && scene.environmentRotation instanceof THREE.Euler) {
      scene.environmentRotation.y = activeEnv.rotationY;
    }
    return () => {
      if (scene.environment === activeEnv.tex) {
        scene.environment = null;
      }
    };
  }, [scene, activeEnv, iblEnabled]);

  // Dispose LRU cache on unmount
  useEffect(() => {
    const cache = pmremCacheRef.current;
    return () => {
      cache.forEach((rt) => rt.dispose());
      cache.clear();
    };
  }, []);

  // Lazy-load the active HDRI environment on demand (skip while hidden behind non-3D routes or when IBL disabled)
  useEffect(() => {
    if (!iblEnabled) return;
    if (activeKeyRef.current === targetSpec.key) {
      environmentStore.setLoaded(targetSpec.label, null);
      return;
    }

    let cancelled = false;
    const abortController = new AbortController();
    const cache = pmremCacheRef.current;

    const applyEnvTarget = (envTarget: THREE.WebGLRenderTarget) => {
      const next: ActiveEnvState = {
        cacheKey: targetSpec.key,
        url: targetSpec.url,
        label: targetSpec.label,
        rotationY: targetSpec.rotationY,
        tex: envTarget.texture,
      };
      if (activeKeyRef.current !== null && activeKeyRef.current !== targetSpec.key && !reducedMotion) {
        pendingSwapRef.current = next;
        fadeStateRef.current = 'fade-out';
      } else {
        pendingSwapRef.current = null;
        activeKeyRef.current = next.cacheKey;
        setActiveEnv(next);
        fadeStateRef.current = reducedMotion ? 'steady' : 'fade-in';
      }
      environmentStore.setLoaded(next.label, null);
    };

    const cached = cache.get(targetSpec.url);
    if (cached) {
      // Refresh LRU insertion order
      cache.delete(targetSpec.url);
      cache.set(targetSpec.url, cached);
      applyEnvTarget(cached);
      return;
    }

    const run = async () => {
      if (hdriProbeCache.get(targetSpec.url) === false) {
        if (!cancelled) {
          environmentStore.setLoaded('Procedural fallback', `Using procedural lighting (${targetSpec.label} unavailable)`);
        }
        return;
      }

      environmentStore.setLoading(presetId);
      let pmrem: THREE.PMREMGenerator | null = null;
      let rawHdr: THREE.DataTexture | null = null;
      try {
        // Fetch once and parse directly to avoid Range 206 cache reuse and the missing
        // return after onError in Three.js r183 DataTextureLoader.load().
        const res = await fetch(targetSpec.url, { signal: abortController.signal });
        if (!res.ok) {
          hdriProbeCache.set(targetSpec.url, false);
          warnHdriOnce(presetId, `HDRI missing (${res.status}) at ${targetSpec.url}; using procedural RoomEnvironment.`);
          if (!cancelled) {
            environmentStore.setLoaded('Procedural fallback', `Using procedural lighting (${targetSpec.label} unavailable)`);
          }
          return;
        }
        const ct = (res.headers.get('content-type') ?? '').toLowerCase();
        if (ct.includes('text/html')) {
          hdriProbeCache.set(targetSpec.url, false);
          warnHdriOnce(presetId, `No HDRI at ${targetSpec.url} (HTML fallback); using procedural RoomEnvironment.`);
          if (!cancelled) {
            environmentStore.setLoaded('Procedural fallback', `Using procedural lighting (${targetSpec.label} unavailable)`);
          }
          return;
        }
        const buf = await res.arrayBuffer();
        if (cancelled) return;

        const head = new TextDecoder().decode(new Uint8Array(buf, 0, Math.min(12, buf.byteLength)));
        if (!head.startsWith('#?RADIANCE') && !head.startsWith('#?RGBE')) {
          hdriProbeCache.set(targetSpec.url, false);
          warnHdriOnce(presetId, `Invalid HDR header at ${targetSpec.url}; using procedural RoomEnvironment.`);
          environmentStore.setLoaded('Procedural fallback', `Using procedural lighting (${targetSpec.label} unavailable)`);
          return;
        }
        hdriProbeCache.set(targetSpec.url, true);

        const loader = new HDRLoader();
        const texData = loader.parse(buf);
        if (!texData || !texData.data) {
          throw new Error('Empty HDR texture payload');
        }
        rawHdr = new THREE.DataTexture(
          texData.data,
          texData.width,
          texData.height,
          THREE.RGBAFormat,
          texData.type
        );
        rawHdr.colorSpace = THREE.LinearSRGBColorSpace;
        rawHdr.minFilter = THREE.LinearFilter;
        rawHdr.magFilter = THREE.LinearFilter;
        rawHdr.generateMipmaps = false;
        rawHdr.flipY = true;
        rawHdr.needsUpdate = true;

        if (cancelled) return;

        pmrem = new THREE.PMREMGenerator(gl);
        pmrem.compileEquirectangularShader();
        const envTarget = pmrem.fromEquirectangular(rawHdr);

        // Evict oldest PMREM render target if exceeding budget (never evict the currently visible one)
        if (cache.size >= MAX_CACHED_PMREM) {
          for (const [oldUrl, oldTarget] of cache.entries()) {
            if (oldTarget.texture === scene.environment) continue;
            oldTarget.dispose();
            cache.delete(oldUrl);
            if (cache.size < MAX_CACHED_PMREM) break;
          }
        }
        cache.set(targetSpec.url, envTarget);
        applyEnvTarget(envTarget);
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) return;
        warnHdriOnce(presetId, `Failed to decode ${targetSpec.url}; using procedural RoomEnvironment.`);
        environmentStore.setLoaded('Procedural fallback', `Could not decode ${targetSpec.label}`);
      } finally {
        rawHdr?.dispose();
        pmrem?.dispose();
      }
    };

    void run();
    return () => {
      cancelled = true;
      abortController.abort();
    };
  }, [gl, scene, presetId, targetSpec, reducedMotion, enabled]);

  // Smooth cross-fade & rotation interpolation (zero sudden flashes)
  useFrame((_, delta) => {
    if (!activeEnv) return;
    const step = reducedMotion ? 1 : Math.min(1, delta * 2.2);
    const goal = targetIntensityRef.current;

    if (fadeStateRef.current === 'fade-out') {
      scene.environmentIntensity = THREE.MathUtils.lerp(scene.environmentIntensity, 0.05, step * 1.45);
      if (scene.environmentIntensity <= 0.1 && pendingSwapRef.current) {
        const next = pendingSwapRef.current;
        pendingSwapRef.current = null;
        activeKeyRef.current = next.cacheKey;
        setActiveEnv(next);
        fadeStateRef.current = 'fade-in';
      }
    } else if (fadeStateRef.current === 'fade-in') {
      scene.environmentIntensity = THREE.MathUtils.lerp(scene.environmentIntensity, goal, step);
      if (Math.abs(scene.environmentIntensity - goal) < 0.01) {
        scene.environmentIntensity = goal;
        fadeStateRef.current = 'steady';
      }
    } else if (Math.abs(scene.environmentIntensity - goal) > 0.005) {
      scene.environmentIntensity = THREE.MathUtils.lerp(scene.environmentIntensity, goal, step);
    }

    if ('environmentRotation' in scene && scene.environmentRotation instanceof THREE.Euler) {
      scene.environmentRotation.y = THREE.MathUtils.lerp(
        scene.environmentRotation.y,
        targetRotationRef.current,
        step
      );
    }
  });

  return null;
};
