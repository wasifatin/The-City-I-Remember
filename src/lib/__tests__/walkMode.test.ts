import { describe, expect, it } from 'vitest';
import {
  BASE_CITY_BRIDGES,
  DEFAULT_PERSONAL_STARTER_PLOT,
  computeBridgeDeckY,
} from '@/config/expansionPlots';
import {
  GROUND_Y,
  buildWalkArea,
  groundHeightAt,
  isClearOfColliders,
  isWalkable,
} from '@/components/city/walkableMap';

describe('walkableMap', () => {
  it('makes Memory Plaza and every base city bridge continuously walkable', () => {
    const area = buildWalkArea({
      personal: false,
      customPlots: [],
      customBridges: [],
      buildings: [],
      worldElements: [],
    });

    // Memory Plaza walkable area & central fountain collider
    expect(isWalkable(area, 0, 1.8)).toBe(true);
    expect(isWalkable(area, -4.5, -4.5)).toBe(true);
    expect(isWalkable(area, 4.5, 2.8)).toBe(true);
    expect(isClearOfColliders(area, 0, -1.4, 0.14)).toBe(false);
    expect(isClearOfColliders(area, 0, -1.4 + 2.0, 0.14)).toBe(false); // blocks outer basin rim

    // Every base bridge is walkable end-to-end and raises ground height along its arch
    for (const bridge of BASE_CITY_BRIDGES) {
      for (const f of [0, 0.25, 0.5, 0.75, 1]) {
        const x = bridge.from[0] + (bridge.to[0] - bridge.from[0]) * f;
        const z = bridge.from[1] + (bridge.to[1] - bridge.from[1]) * f;
        expect(isWalkable(area, x, z), `${bridge.id} @ f=${f}`).toBe(true);
      }
      const midX = (bridge.from[0] + bridge.to[0]) / 2;
      const midZ = (bridge.from[1] + bridge.to[1]) / 2;
      expect(groundHeightAt(area, midX, midZ)).toBeCloseTo(
        computeBridgeDeckY(bridge.from, bridge.to, 0.5),
        4
      );
      expect(groundHeightAt(area, midX, midZ)).toBeGreaterThanOrEqual(GROUND_Y);
    }
  });

  it('keeps personal world walk area isolated to starter plot, custom plots, and custom bridges', () => {
    const area = buildWalkArea({
      personal: true,
      starterPlot: DEFAULT_PERSONAL_STARTER_PLOT,
      customPlots: [],
      customBridges: [],
      buildings: [],
      worldElements: [{ id: 'f1', kind: 'fountain', x: 2, z: 0, rotation: 0, scale: 1 }],
    });

    expect(isWalkable(area, 0, 0)).toBe(true);
    expect(isWalkable(area, -19, -15)).toBe(false); // demo Childhood Lane excluded
    expect(isClearOfColliders(area, 2, 0, 0.14)).toBe(false); // placed fountain blocks walk
    expect(area.bridges).toHaveLength(0);
  });
});
