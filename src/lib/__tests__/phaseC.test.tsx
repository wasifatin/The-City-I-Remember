// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ASSET_MANIFEST } from '@/config/assetManifest';
import { DEFAULT_PERSONAL_STARTER_PLOT } from '@/config/expansionPlots';
import { buildWalkArea } from '@/components/city/walkableMap';
import { generateStreetProps } from '@/components/city/streetProps';
import { useAssetAvailable } from '@/components/city/RealModel';
import { qualityTier } from '@/lib/qualityTier';
import type { CityBuilding } from '@/lib/api/types';

function makeBuilding(overrides: Partial<CityBuilding>): CityBuilding {
  return {
    id: 'b-1',
    memoryId: 'm-1',
    buildingType: 'house',
    districtId: 'childhood-lane',
    posX: 0,
    posZ: 0,
    rotationY: 0,
    scale: 1,
    title: 'Test House',
    eventYear: 2020,
    privacy: 'public',
    status: 'approved',
    kind: 'memory',
    ...overrides,
  } as CityBuilding;
}

describe('Phase C — Manifest footprints, street props, and per-asset swapping', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('uses manifest footprint radii in walkableMap when useManifestFootprints is enabled', () => {
    const buildings = [
      makeBuilding({ id: 'b-house', memoryId: 'm-house', buildingType: 'house', posX: 0, posZ: 0 }),
      makeBuilding({ id: 'b-station', memoryId: 'm-station', buildingType: 'station', posX: 8, posZ: 0 }),
    ];
    const area = buildWalkArea({
      personal: true,
      starterPlot: DEFAULT_PERSONAL_STARTER_PLOT,
      customPlots: [],
      customBridges: [],
      buildings,
      worldElements: [
        { id: 't1', kind: 'tree-spruce', x: -3, z: 0, rotation: 0, scale: 1 },
        { id: 'bench1', kind: 'bench' as never, x: 3, z: 0, rotation: 0, scale: 1 },
      ],
      useManifestFootprints: true,
    });

    const houseCollider = area.colliders.find((c) => c.x === 0 && c.z === 0);
    const stationCollider = area.colliders.find((c) => c.x === 8 && c.z === 0);
    const pineCollider = area.colliders.find((c) => c.x === -3 && c.z === 0);
    const benchCollider = area.colliders.find((c) => c.x === 3 && c.z === 0);

    expect(houseCollider?.r).toBeCloseTo(ASSET_MANIFEST.house.footprintRadius * 0.95 + 0.08, 4);
    expect(stationCollider?.r).toBeCloseTo(ASSET_MANIFEST.station.footprintRadius * 0.95 + 0.08, 4);
    expect(pineCollider?.r).toBeCloseTo(ASSET_MANIFEST['tree-pine'].footprintRadius, 4);
    expect(benchCollider?.r).toBeCloseTo(ASSET_MANIFEST.bench.footprintRadius, 4);
  });

  it('generates deterministic 4-variant car slots, street props, and vegetation instances', () => {
    const props = generateStreetProps();
    expect(props.cars.length).toBeGreaterThan(0);
    const variants = new Set(props.cars.map((c) => c.variant));
    for (const v of variants) {
      expect([0, 1, 2, 3]).toContain(v);
    }
    expect(props.benches.length).toBeGreaterThan(0);
    expect(props.bins.length).toBeGreaterThan(0);
    expect(props.hydrants.length).toBeGreaterThan(0);
    expect(props.fences.length).toBeGreaterThan(0);
    expect(props.bushes.length).toBeGreaterThan(0);
    expect(props.flowers.length).toBeGreaterThan(0);
    expect(props.rocks.length).toBeGreaterThan(0);
  });

  it('reports unavailable with zero fetch calls on standard tier via useAssetAvailable', () => {
    qualityTier.setTier('standard', { persist: false });
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const Probe: React.FC = () => {
      const state = useAssetAvailable('house');
      return <span data-testid="avail">{`${state.high}:${state.low}:${state.checked}`}</span>;
    };

    render(<Probe />);
    expect(screen.getByTestId('avail').textContent).toBe('false:false:true');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
