// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ASSET_BUDGETS,
  ASSET_MANIFEST_ENTRIES,
  getBuildingAssetId,
  getModelFootprintRadius,
} from '@/config/assetManifest';
import {
  QUALITY_TIER_STORAGE_KEY,
  evaluateRealisticCapability,
  qualityTier,
} from '@/lib/qualityTier';
import {
  ModelErrorBoundary,
  RealModel,
  normalizeModelMetrics,
  resetRealModelCaches,
} from '@/components/city/RealModel';

const memoryStorage = new Map<string, string>();
const storageStub: Storage = {
  get length() {
    return memoryStorage.size;
  },
  clear: () => memoryStorage.clear(),
  getItem: (key) => memoryStorage.get(key) ?? null,
  key: (index) => [...memoryStorage.keys()][index] ?? null,
  removeItem: (key) => {
    memoryStorage.delete(key);
  },
  setItem: (key, value) => {
    memoryStorage.set(key, String(value));
  },
};

describe('Phase A — Asset manifest, quality tier, and RealModel fallback', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', {
      value: storageStub,
      configurable: true,
    });
    resetRealModelCaches();
    window.localStorage.clear();
    qualityTier.setTier('standard', { persist: false });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('defines typed manifest entries with allowed licences and valid paths', () => {
    const disallowed = /\b(cc[- ]by[- ]nc|cc[- ]by[- ]nd|noncommercial|no[- ]?derivatives)\b/i;
    expect(ASSET_MANIFEST_ENTRIES.length).toBeGreaterThanOrEqual(45);

    for (const entry of ASSET_MANIFEST_ENTRIES) {
      expect(entry.path.startsWith('/assets/')).toBe(true);
      expect(entry.maxSizeBytes).toBeGreaterThan(0);
      expect(disallowed.test(entry.license)).toBe(false);
    }

    expect(getBuildingAssetId('house')).toBe('house');
    expect(getBuildingAssetId('college')).toBe('school');
    expect(getBuildingAssetId('shaheed_monument')).toBe('shaheed-minar');
    expect(getBuildingAssetId('unknown-kind')).toBeNull();
    expect(getModelFootprintRadius('house', 0.5)).toBe(0.95);
    expect(ASSET_BUDGETS.maxInitialDownloadBytes).toBe(25 * 1024 * 1024);
  });

  it('evaluates hardware capability and persists quality tier choices', () => {
    const base = {
      isMobile: false,
      saveData: false,
      hardwareConcurrency: 8,
      hasWebGL2: true,
      rendererString: 'NVIDIA GeForce RTX 3060',
    };

    expect(evaluateRealisticCapability(base)).toBe(true);
    expect(evaluateRealisticCapability({ ...base, isMobile: true })).toBe(false);
    expect(evaluateRealisticCapability({ ...base, saveData: true })).toBe(false);
    expect(evaluateRealisticCapability({ ...base, hardwareConcurrency: 2 })).toBe(false);
    expect(evaluateRealisticCapability({ ...base, hasWebGL2: false })).toBe(false);
    expect(
      evaluateRealisticCapability({ ...base, rendererString: 'Google SwiftShader' })
    ).toBe(false);

    qualityTier.setTier('realistic');
    expect(window.localStorage.getItem(QUALITY_TIER_STORAGE_KEY)).toBe('realistic');
    expect(qualityTier.isRealistic()).toBe(true);

    qualityTier.downgrade('Auto-downgraded for test');
    expect(qualityTier.get().tier).toBe('standard');
    expect(qualityTier.get().autoDowngraded).toBe(true);
    expect(qualityTier.get().notice?.text).toContain('Auto-downgraded');
  });

  it('renders fallback on standard tier without probing the network', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(<RealModel id="house" fallback={<span data-testid="fb">procedural house</span>} />);
    expect(screen.getByTestId('fb').textContent).toBe('procedural house');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('falls back and logs exactly one warning when an asset returns SPA HTML fallback', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('<!doctype html><html></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      })
    );
    qualityTier.setTier('realistic', { persist: false });

    const { rerender } = render(
      <RealModel id="house" fallback={<span data-testid="fb">fallback-1</span>} />
    );
    expect(screen.getByTestId('fb').textContent).toBe('fallback-1');

    await waitFor(() => expect(warnSpy).toHaveBeenCalledTimes(1));

    // Re-mounting / re-rendering must not emit duplicate warnings.
    rerender(<RealModel id="house" fallback={<span data-testid="fb">fallback-2</span>} />);
    expect(screen.getByTestId('fb').textContent).toBe('fallback-2');
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it('catches corrupt GLB errors in ModelErrorBoundary and logs a single warning', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const CorruptLoader: React.FC = () => {
      throw new Error('Unexpected end of GLB buffer');
    };

    render(
      <ModelErrorBoundary
        assetId="cafe"
        url="/assets/models/buildings/cafe.glb"
        fallback={<span data-testid="corrupt-fb">procedural cafe</span>}
      >
        <CorruptLoader />
      </ModelErrorBoundary>
    );

    expect(screen.getByTestId('corrupt-fb').textContent).toBe('procedural cafe');
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalled();
  });

  it('normalizes loaded model bounds to targetHeight and groundOffset', () => {
    const box = new THREE.Box3(new THREE.Vector3(-2, 1, -1), new THREE.Vector3(2, 5, 3));
    const m = normalizeModelMetrics(box, { scale: 1, targetHeight: 2, groundOffset: 0.3 });
    expect(m.scaleFactor).toBeCloseTo(0.5);
    expect(m.height).toBeCloseTo(2);
    expect(m.offset[0]).toBeCloseTo(0);
    expect(m.offset[1]).toBeCloseTo(-0.2); // -min.y (1) * 0.5 + 0.3 = -0.2
    expect(m.offset[2]).toBeCloseTo(-0.5); // -center.z (1) * 0.5 = -0.5
    expect(m.radius).toBeCloseTo(1);
  });
});
