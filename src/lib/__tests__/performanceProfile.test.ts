// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import vercelCfg from '../../../vercel.json';
import {
  classifyGpuTier,
  performanceProfile,
  selectProfileForCapabilities,
  type DeviceCapabilitySnapshot,
} from '@/lib/performanceProfile';
import { FpsGovernorEngine } from '@/components/city/AdaptivePerformanceGovernor';
import { qualityTier } from '@/lib/qualityTier';
import { acquireSharedCityTextureSet } from '@/components/city/cityTextures';
import { acquireSharedVariantBuildingBlueprints } from '@/components/city/buildingBlueprints';
import { hasGeneratedAsset } from '@/config/generatedAssets';

const DESKTOP_HIGH_CAP: DeviceCapabilitySnapshot = {
  isMobile: false,
  isTablet: false,
  saveData: false,
  reducedMotion: false,
  hardwareConcurrency: 12,
  deviceMemoryGb: 16,
  hasWebGL2: true,
  hasWebGL1: true,
  rendererString: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0)',
  vendorString: 'Google Inc. (NVIDIA)',
  maxTextureSize: 16384,
  devicePixelRatio: 1,
  viewportWidth: 1920,
  viewportHeight: 1080,
  isSoftwareRenderer: false,
  gpuTier: 'discrete-or-apple',
};

describe('Adaptive Performance Profile Engine & Vercel Asset Checks', () => {
  beforeEach(() => {
    window.localStorage?.clear?.();
    qualityTier.resetForTests();
  });

  it('classifies GPU strings accurately into discrete, integrated, low-end, and software tiers', () => {
    expect(classifyGpuTier('ANGLE (NVIDIA GeForce RTX 4070)', true)).toBe('discrete-or-apple');
    expect(classifyGpuTier('Apple M2 Pro', true)).toBe('discrete-or-apple');
    expect(classifyGpuTier('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)', true)).toBe('integrated');
    expect(classifyGpuTier('ANGLE (Intel, Intel(R) UHD Graphics 620)', true)).toBe('low-end');
    expect(classifyGpuTier('Google SwiftShader', true)).toBe('software');
    expect(classifyGpuTier('Any GPU', false)).toBe('low-end');
  });

  it('assigns High Performance, Balanced, Performance, and Fallback profiles automatically', () => {
    expect(selectProfileForCapabilities(DESKTOP_HIGH_CAP)).toBe('high');

    expect(
      selectProfileForCapabilities({
        ...DESKTOP_HIGH_CAP,
        hardwareConcurrency: 6,
        deviceMemoryGb: 8,
        rendererString: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)',
        gpuTier: 'integrated',
        viewportWidth: 1366,
        viewportHeight: 768,
      })
    ).toBe('balanced');

    expect(
      selectProfileForCapabilities({
        ...DESKTOP_HIGH_CAP,
        isMobile: true,
        hardwareConcurrency: 8,
        deviceMemoryGb: 4,
        gpuTier: 'integrated',
        viewportWidth: 390,
        viewportHeight: 844,
      })
    ).toBe('performance');

    expect(
      selectProfileForCapabilities({
        ...DESKTOP_HIGH_CAP,
        hardwareConcurrency: 4,
        deviceMemoryGb: 4,
        rendererString: 'ANGLE (Intel, Intel(R) UHD Graphics 620)',
        gpuTier: 'low-end',
      })
    ).toBe('performance');

    expect(
      selectProfileForCapabilities({
        ...DESKTOP_HIGH_CAP,
        isSoftwareRenderer: true,
        gpuTier: 'software',
      })
    ).toBe('fallback');

    expect(
      selectProfileForCapabilities({
        ...DESKTOP_HIGH_CAP,
        hardwareConcurrency: 2,
        deviceMemoryGb: 2,
      })
    ).toBe('fallback');

    expect(
      selectProfileForCapabilities({
        ...DESKTOP_HIGH_CAP,
        saveData: true,
      })
    ).toBe('fallback');
  });

  it('synchronizes DPR clamping and viewport metrics across screen sizes', () => {
    performanceProfile.setProfile('high');
    performanceProfile.setDynamicDpr(5);
    expect(performanceProfile.get().currentDpr).toBeLessThanOrEqual(
      performanceProfile.get().spec.maxDpr
    );
    performanceProfile.setDynamicDpr(0.1);
    expect(performanceProfile.get().currentDpr).toBeGreaterThanOrEqual(
      performanceProfile.get().spec.minDpr
    );
  });

  it('applies hysteresis FPS management: ignores pause spikes, scales DPR before profile step-down, and recovers cleanly', () => {
    const engine = new FpsGovernorEngine(60);
    engine.reset(0, 60);

    // Tab-resume pause spike (> 250ms) should never trigger a downgrade
    const spike = engine.step({
      deltaMs: 1200,
      nowMs: 4000,
      profileId: 'high',
      detectedProfileId: 'high',
      currentDpr: 1.5,
      minDpr: 1.0,
      maxDpr: 1.75,
      targetFps: 60,
    });
    expect(spike.action).toBe('none');

    // Feed sustained 30ms frames past warmup (2.5s): should first reduce DPR at ~1.5s slow window
    let now = 3000;
    let dprReduced = false;
    for (let i = 0; i < 60; i++) {
      now += 50;
      const res = engine.step({
        deltaMs: 32,
        nowMs: now,
        profileId: 'high',
        detectedProfileId: 'high',
        currentDpr: 1.5,
        minDpr: 1.0,
        maxDpr: 1.75,
        targetFps: 60,
      });
      if (res.action === 'dpr-down') {
        dprReduced = true;
        break;
      }
    }
    expect(dprReduced).toBe(true);

    // Once DPR is at minDpr and slow frames persist >= 3s, should step down profile
    let steppedDown = false;
    for (let i = 0; i < 120; i++) {
      now += 50;
      const res = engine.step({
        deltaMs: 34,
        nowMs: now,
        profileId: 'high',
        detectedProfileId: 'high',
        currentDpr: 1.0,
        minDpr: 1.0,
        maxDpr: 1.75,
        targetFps: 60,
      });
      if (res.action === 'profile-down') {
        steppedDown = true;
        break;
      }
    }
    expect(steppedDown).toBe(true);

    // After sustained fast 12ms frames past cooldown, should restore quality cleanly
    let steppedUp = false;
    for (let i = 0; i < 600; i++) {
      now += 50;
      const res = engine.step({
        deltaMs: 12,
        nowMs: now,
        profileId: 'balanced',
        detectedProfileId: 'high',
        currentDpr: 1.4,
        minDpr: 0.9,
        maxDpr: 1.4,
        targetFps: 60,
      });
      if (res.action === 'profile-up') {
        steppedUp = true;
        break;
      }
    }
    expect(steppedUp).toBe(true);
  });

  it('ref-counts shared variant building blueprints so consumers share one GPU geometry set', () => {
    const a = acquireSharedVariantBuildingBlueprints();
    const b = acquireSharedVariantBuildingBlueprints();
    expect(a.blueprints).toBe(b.blueprints);

    const disposeSpy = vi.spyOn(a.blueprints.house.walls, 'dispose');
    a.release();
    expect(disposeSpy).not.toHaveBeenCalled();
    b.release();
    expect(disposeSpy).toHaveBeenCalledTimes(1);
    disposeSpy.mockRestore();

    // City textures cleanly handle null in jsdom headless canvas without crashing
    const tx = acquireSharedCityTextureSet();
    expect(() => tx.release()).not.toThrow();
  });

  it('tracks generated bundle assets accurately to avoid doomed production fallback probes', () => {
    expect(hasGeneratedAsset('/assets/textures/brick/color.webp')).toBe(true);
    expect(hasGeneratedAsset('/assets/models/props/fountain-water.glb')).toBe(true);
    expect(hasGeneratedAsset('/assets/textures/brick/color.ktx2')).toBe(false);
    expect(hasGeneratedAsset('/assets/models/buildings/lighthouse.glb')).toBe(false);
  });

  it('permits WASM decoders and GLB blob object URLs in Vercel Content-Security-Policy', () => {
    const cfg = vercelCfg as { headers?: Array<{ headers?: Array<{ key: string; value: string }> }> };
    const cspHeader = cfg.headers
      ?.flatMap((rule) => rule.headers ?? [])
      .find((h) => h.key === 'Content-Security-Policy')?.value;
    expect(cspHeader).toBeTruthy();
    expect(cspHeader).toContain("'wasm-unsafe-eval'");
    expect(cspHeader).toMatch(/worker-src[^;]*blob:/);
    expect(cspHeader).toMatch(/connect-src[^;]*blob:/);
  });
});
