import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getAssetEntry } from '@/config/assetManifest';
import type { WeatherCategory } from '@/config/weatherConfig';
import { useQualityTier } from '@/lib/qualityTier';

export type HdriMood = 'day' | 'dusk' | 'night';

const warnedHdri = new Set<string>();
const hdriProbeCache = new Map<string, boolean>();
const hdriProbeInFlight = new Map<string, Promise<boolean>>();

const HDRI_TARGET_INTENSITY: Record<HdriMood, number> = {
  day: 0.62,
  dusk: 0.5,
  night: 0.32,
};

const HDRI_SUN_DIRECTION: Record<HdriMood, [number, number, number]> = {
  day: [34, 48, 28],
  dusk: [42, 16, 22],
  night: [32, 42, 26],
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
  weatherId?: WeatherCategory;
  timeTravelActive?: boolean;
  timeTravelMidYear?: number;
  isMobile?: boolean;
  reducedMotion?: boolean;
}

/**
 * Image-based lighting with automatic Poly Haven HDRI upgrade in "realistic"
 * tier (day/dusk/night, 1k on mobile / 2k on desktop) and smooth cross-fade.
 * Falls back cleanly to Three.js RoomEnvironment when tier is "standard" or
 * HDRI files are not present in public/assets/hdri/.
 */
export const ProceduralEnvironment: React.FC<ProceduralEnvironmentProps> = ({
  isLight,
  weatherId,
  timeTravelActive,
  timeTravelMidYear,
  isMobile = false,
  reducedMotion = false,
}) => {
  const { gl, scene } = useThree();
  const { tier } = useQualityTier();
  const mood = useMemo(
    () => resolveHdriMood({ isLight, weatherId, timeTravelActive, timeTravelMidYear }),
    [isLight, weatherId, timeTravelActive, timeTravelMidYear]
  );

  const [hdriTexture, setHdriTexture] = useState<{ mood: HdriMood; tex: THREE.Texture } | null>(null);
  const pendingSwapRef = useRef<{ mood: HdriMood; tex: THREE.Texture } | null>(null);
  const targetIntensityRef = useRef<number>(isLight ? 0.5 : 0.3);
  const fadeStateRef = useRef<'steady' | 'fade-out' | 'fade-in'>('steady');
  const activeTargetRef = useRef<THREE.WebGLRenderTarget | null>(null);
  const pendingTargetRef = useRef<THREE.WebGLRenderTarget | null>(null);
  const activeMoodRef = useRef<HdriMood | null>(null);

  // Fallback RoomEnvironment when real HDRI file is absent or not yet loaded
  const roomFallbackNeeded = hdriTexture === null;
  useEffect(() => {
    if (!roomFallbackNeeded) return;
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const target = pmrem.fromScene(room, 0.04);
    scene.environment = target.texture;
    scene.environmentIntensity = isLight ? 0.5 : 0.3;
    room.dispose();
    return () => {
      scene.environment = null;
      target.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, isLight, roomFallbackNeeded]);

  // Load Poly Haven HDRI: 2k on desktop Realistic tier, 1k on mobile or Standard tier
  useEffect(() => {
    let cancelled = false;
    const entry = getAssetEntry(`hdri-${mood}`);
    const use1k = isMobile || tier === 'standard';
    const url = use1k && entry.lod?.mobile ? entry.lod.mobile : entry.path;

    const run = async () => {
      const ok = await probeHdriUrl(url, `hdri-${mood}`);
      if (!ok || cancelled) return;

      const loader = new HDRLoader();
      const pmrem = new THREE.PMREMGenerator(gl);
      pmrem.compileEquirectangularShader();
      try {
        const rawHdr = await loader.loadAsync(url);
        if (cancelled) {
          rawHdr.dispose();
          pmrem.dispose();
          return;
        }
        const envTarget = pmrem.fromEquirectangular(rawHdr);
        rawHdr.dispose();
        pmrem.dispose();

        if (activeMoodRef.current !== null && activeMoodRef.current !== mood && !reducedMotion) {
          // Keep old target alive until fade-out finishes, then swap and dispose it.
          pendingTargetRef.current?.dispose();
          pendingTargetRef.current = envTarget;
          pendingSwapRef.current = { mood, tex: envTarget.texture };
          fadeStateRef.current = 'fade-out';
        } else {
          pendingTargetRef.current?.dispose();
          pendingTargetRef.current = null;
          activeTargetRef.current?.dispose();
          activeTargetRef.current = envTarget;
          activeMoodRef.current = mood;
          targetIntensityRef.current = HDRI_TARGET_INTENSITY[mood];
          setHdriTexture({ mood, tex: envTarget.texture });
          fadeStateRef.current = reducedMotion ? 'steady' : 'fade-in';
        }
      } catch {
        pmrem.dispose();
        warnHdriOnce(`hdri-${mood}`, `Failed to decode ${url}; using procedural RoomEnvironment.`);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [gl, tier, mood, isMobile, reducedMotion]);

  useEffect(() => {
    return () => {
      pendingTargetRef.current?.dispose();
      pendingTargetRef.current = null;
      activeTargetRef.current?.dispose();
      activeTargetRef.current = null;
    };
  }, []);

  // Smooth cross-fade of scene.environmentIntensity tuned to ACES Filmic exposure
  useFrame((_, delta) => {
    if (!hdriTexture) return;
    const step = reducedMotion ? 1 : Math.min(1, delta * 2.4);
    const goal =
      tier === 'standard' ? (isLight ? 0.52 : 0.32) : HDRI_TARGET_INTENSITY[mood];

    if (fadeStateRef.current === 'fade-out') {
      scene.environmentIntensity = THREE.MathUtils.lerp(scene.environmentIntensity, 0.04, step * 1.4);
      if (scene.environmentIntensity <= 0.08 && pendingSwapRef.current) {
        const next = pendingSwapRef.current;
        pendingSwapRef.current = null;
        activeTargetRef.current?.dispose();
        activeTargetRef.current = pendingTargetRef.current;
        pendingTargetRef.current = null;
        activeMoodRef.current = next.mood;
        setHdriTexture(next);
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
  });

  // Apply the loaded HDRI PMREM texture directly to scene.environment (avoids drei Environment remounts)
  useEffect(() => {
    if (!hdriTexture) return;
    scene.environment = hdriTexture.tex;
    scene.environmentIntensity = targetIntensityRef.current;
    return () => {
      if (scene.environment === hdriTexture.tex) {
        scene.environment = null;
      }
    };
  }, [scene, hdriTexture]);

  return null;
};
