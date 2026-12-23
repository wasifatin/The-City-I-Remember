// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAssetEntry } from '@/config/assetManifest';
import {
  ENVIRONMENT_PRESET_LIST,
  ENVIRONMENT_STORAGE_KEY,
  emitCameraHeading,
  environmentStore,
  getEnvironmentPreset,
  getLocalTimeTheme,
  resolveEnvironmentPresetId,
  subscribeCameraHeading,
} from '@/config/environmentPresets';

const memStorage = new Map<string, string>();
const storageStub: Storage = {
  get length() {
    return memStorage.size;
  },
  clear: () => memStorage.clear(),
  getItem: (k) => memStorage.get(k) ?? null,
  key: (i) => [...memStorage.keys()][i] ?? null,
  removeItem: (k) => {
    memStorage.delete(k);
  },
  setItem: (k, v) => {
    memStorage.set(k, String(v));
  },
};

describe('Environment presets, HDRI mapping, local-time theme & compass bus', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', {
      value: storageStub,
      configurable: true,
    });
    window.localStorage.clear();
    environmentStore.setSelection('auto', false);
  });

  it('registers all three uploaded HDRIs in the manifest with CC0 license and valid paths', () => {
    const cobblestone = getAssetEntry('hdri-cobblestone-street-night');
    const heritage = getAssetEntry('hdri-ladybrand-heritage-house');
    const garden = getAssetEntry('hdri-symmetrical-garden');

    expect(cobblestone.path).toBe('/assets/hdri/cobblestone-street-night-2k.hdr');
    expect(heritage.path).toBe('/assets/hdri/ladybrand-heritage-house-2k.hdr');
    expect(garden.path).toBe('/assets/hdri/symmetrical-garden-02-2k.hdr');

    for (const e of [cobblestone, heritage, garden]) {
      expect(e.license).toBe('CC0');
      expect(e.lod?.mobile).toMatch(/\.hdr$/);
    }

    expect(ENVIRONMENT_PRESET_LIST.length).toBe(4);
    for (const preset of ENVIRONMENT_PRESET_LIST) {
      expect(preset.day.exposure).toBeGreaterThan(0.5);
      expect(preset.night.exposure).toBeGreaterThan(0.5);
      expect(preset.day.sunIntensity).toBeGreaterThan(preset.night.sunIntensity);
      expect(preset.night.bloomIntensity).toBeGreaterThan(preset.day.bloomIntensity);
    }
  });

  it('locks all districts and overrides to Harbor Overview (city-default)', () => {
    expect(resolveEnvironmentPresetId('auto', null, 'light')).toBe('city-default');
    expect(resolveEnvironmentPresetId('auto', 'forgotten-station', 'dark')).toBe('city-default');
    expect(resolveEnvironmentPresetId('auto', 'learning-quarter', 'light')).toBe('city-default');
    expect(resolveEnvironmentPresetId('auto', 'quiet-gardens', 'light')).toBe('city-default');
    expect(resolveEnvironmentPresetId('auto', 'garden-of-bonds', 'dark')).toBe('city-default');
    expect(resolveEnvironmentPresetId('auto', 'childhood-lane', 'light')).toBe('city-default');
    expect(resolveEnvironmentPresetId('auto', 'childhood-lane', 'dark')).toBe('city-default');
    expect(resolveEnvironmentPresetId('symmetrical-garden', 'forgotten-station', 'dark')).toBe(
      'city-default'
    );
    expect(getEnvironmentPreset('city-default').name).toBe('Harbor Overview');
  });

  it('persists locked Harbor Overview selection and tracks loading/loaded state cleanly', () => {
    environmentStore.setSelection('cobblestone-street-night');
    expect(window.localStorage.getItem(ENVIRONMENT_STORAGE_KEY)).toBe('city-default');
    expect(environmentStore.get().selection).toBe('city-default');

    environmentStore.setLoading('city-default');
    expect(environmentStore.get().loadingPresetId).toBe('city-default');

    environmentStore.setLoaded('Harbor Overview', null);
    expect(environmentStore.get().loadingPresetId).toBeNull();
    expect(environmentStore.get().loadedLabel).toBe('Harbor Overview');
  });

  it('resolves local-time theme deterministically and broadcasts compass heading', () => {
    expect(getLocalTimeTheme(new Date(2026, 0, 1, 9, 0))).toBe('light');
    expect(getLocalTimeTheme(new Date(2026, 0, 1, 18, 59))).toBe('light');
    expect(getLocalTimeTheme(new Date(2026, 0, 1, 19, 0))).toBe('dark');
    expect(getLocalTimeTheme(new Date(2026, 0, 1, 5, 59))).toBe('dark');

    const spy = vi.fn();
    const unsub = subscribeCameraHeading(spy);
    emitCameraHeading(45);
    expect(spy).toHaveBeenLastCalledWith(45);
    emitCameraHeading(-30);
    expect(spy).toHaveBeenLastCalledWith(330);
    unsub();
  });
});
