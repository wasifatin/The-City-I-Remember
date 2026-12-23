import { DISTRICT_FOOTPRINTS } from '@/config/cityDistricts';
import {
  BASE_CITY_BRIDGES,
  computeBridgeDeckY,
  type CustomPlot,
  type PlotBridgeSpec,
} from '@/config/expansionPlots';
import { resolveSceneItemTransform, type SceneItemTransform } from '@/config/worldElementsRegistry';
import {
  CULTURAL_SHOWCASE_SLOTS,
  LAMP_OFFSETS,
  LEARNING_ADDON_BUILDINGS,
  PLAZA_STORE_SLOTS,
  TREE_OFFSETS,
} from '@/components/city/worldColliders';
import { CAR_VARIANT_LABELS, generateStreetProps } from '@/components/city/streetProps';
import type { CityBuilding, CityLandmark, District } from '@/lib/api/types';

export interface ShowcaseTreeSpec {
  id: string;
  x: number;
  z: number;
  species: 0 | 1 | 2;
  scale: number;
  phase: number;
}

export interface ShowcaseLanternSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  variant: 0 | 1 | 2;
}

export interface DraggableSceneItemSpec {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  rotation: number;
  scale: number;
  radius: number;
  height: number;
}

export const SHOWCASE_DOCKS: ReadonlyArray<{ id: string; x: number; z: number; rot: number }> = [
  { id: 'dock-0', x: -11.2, z: 4.5, rot: 0.15 },
  { id: 'dock-1', x: -7.6, z: 17.5, rot: -0.2 },
  { id: 'dock-2', x: 9.8, z: 17.8, rot: 0.3 },
];

export const SHOWCASE_BOATS: ReadonlyArray<{
  id: string;
  pos: [number, number];
  rot: number;
  driftAmp: number;
  phase: number;
}> = [
  { id: 'boat-0', pos: [-5.6, 4.8], rot: 0.4, driftAmp: 0.35, phase: 0 },
  { id: 'boat-1', pos: [4.8, 6.2], rot: -0.6, driftAmp: 0.28, phase: 1.4 },
  { id: 'boat-2', pos: [-11.8, 22.8], rot: 0.85, driftAmp: 0.45, phase: 2.2 },
  { id: 'boat-3', pos: [11.5, 22.4], rot: -0.45, driftAmp: 0.4, phase: 3.1 },
  { id: 'boat-4', pos: [-29.0, 2.5], rot: 1.2, driftAmp: 0.35, phase: 4.3 },
];

export const SHOWCASE_STATION_STOPS: ReadonlyArray<{
  id: string;
  label: string;
  pos: [number, number];
  rotY: number;
}> = [
  { id: 'west', label: 'Harbor West Station', pos: [-35.2, 12.2], rotY: Math.PI / 2 },
  { id: 'north', label: 'North Harbor Station', pos: [1.0, -32.4], rotY: 0 },
  { id: 'east', label: 'Learning East Station', pos: [36.0, -9.0], rotY: -Math.PI / 2 },
  { id: 'south-east', label: 'Dream Harbor Station', pos: [34.4, 15.0], rotY: -Math.PI / 2 },
];

export function computeShowcaseTreesAndLanterns(
  districts: District[],
  _customPlots: CustomPlot[],
  customBridges: PlotBridgeSpec[],
  buildings: CityBuilding[],
  sceneTransforms?: Record<string, SceneItemTransform>
): { trees: ShowcaseTreeSpec[]; lanterns: ShowcaseLanternSpec[] } {
  const mainDistricts = districts.filter((d) => d.id !== 'grove');
  const allBridges = [...BASE_CITY_BRIDGES, ...customBridges];
  const rawTrees: ShowcaseTreeSpec[] = [];
  const lanternList: ShowcaseLanternSpec[] = [];
  let lIdx = 0;
  let tIdx = 0;

  const pushLamp = (
    x: number,
    z: number,
    y = 0.285,
    rotationY = 0,
    variant: 0 | 1 | 2 = 0,
    minDist = 2.0
  ) => {
    for (const ex of lanternList) {
      if (Math.hypot(ex.x - x, ex.z - z) < minDist) return;
    }
    const id = `lantern-${lIdx}`;
    const tf = resolveSceneItemTransform(sceneTransforms, id, x, z, rotationY, 1);
    lanternList.push({
      id,
      x: tf.x,
      y,
      z: tf.z,
      rotationY: tf.rotation,
      variant,
    });
    lIdx += 1;
  };

  mainDistricts.forEach((d, dIndex) => {
    const fp = DISTRICT_FOOTPRINTS[d.id];
    if (!fp) return;

    TREE_OFFSETS.forEach(([ox, oz], i) => {
      let species: 0 | 1 | 2 = ((dIndex + i) % 3) as 0 | 1 | 2;
      if (d.id === 'quiet-gardens' || d.id === 'childhood-lane') {
        species = i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : 2;
      } else if (d.id === 'learning-quarter') {
        species = i % 2 === 0 ? 1 : 2;
      }
      const id = `tree-${tIdx}`;
      tIdx += 1;
      const defaultScale = 0.88 + ((dIndex + i) % 3) * 0.16;
      const tf = resolveSceneItemTransform(
        sceneTransforms,
        id,
        fp.centerX + ox,
        fp.centerZ + oz,
        0,
        defaultScale
      );
      rawTrees.push({
        id,
        x: tf.x,
        z: tf.z,
        species,
        scale: tf.scale,
        phase: (dIndex * 1.3 + i * 0.85) % (Math.PI * 2),
      });
    });

    LAMP_OFFSETS.forEach(([lx, lz], i) => {
      pushLamp(
        fp.centerX + lx,
        fp.centerZ + lz,
        0.285,
        (dIndex + i) * 0.4,
        ((dIndex + i) % 3) as 0 | 1 | 2,
        1.8
      );
    });
  });

  // Central Memory Plaza perimeter lamps
  const plazaLanternCoords: [number, number, 0 | 1 | 2][] = [
    [-4.2, -4.6, 1],
    [4.2, -4.6, 1],
    [-4.4, 2.5, 0],
    [4.4, 2.5, 0],
    [-2.1, 2.7, 2],
    [2.1, 2.7, 2],
  ];
  plazaLanternCoords.forEach(([lx, lz, v]) => {
    pushLamp(lx, lz, 0.285, 0, v, 1.6);
  });

  // Moscow street lamps lining both sides of every bridge
  allBridges.forEach((b, bIdx) => {
    const dx = b.to[0] - b.from[0];
    const dz = b.to[1] - b.from[1];
    const len = Math.max(0.5, Math.hypot(dx, dz));
    const angle = Math.atan2(dx, dz);
    const nx = dz / len;
    const nz = -dx / len;
    const stations =
      b.style === 'lantern-wood'
        ? [0.02, 0.98]
        : len > 6.5
          ? [0.05, 0.5, 0.95]
          : [0.05, 0.95];
    const latOffset = b.style === 'lantern-wood' ? 1.18 : 0.92;
    stations.forEach((f, sIdx) => {
      const px = b.from[0] + dx * f;
      const pz = b.from[1] + dz * f;
      const py = computeBridgeDeckY(b.from, b.to, f);
      [-latOffset, latOffset].forEach((side) => {
        pushLamp(
          px + nx * side,
          pz + nz * side,
          py - 0.04,
          angle,
          ((bIdx + sIdx) % 3) as 0 | 1 | 2,
          1.15
        );
      });
    });
  });

  // Moscow street lamps in front of buildings
  const frontTypes = new Set(['house', 'cafe', 'bazaar', 'station', 'garden', 'school', 'college']);
  buildings.forEach((b, idx) => {
    if (!frontTypes.has(b.buildingType)) return;
    const frontDist =
      b.buildingType === 'station' ? 2.15 : b.buildingType === 'house' ? 1.85 : 1.7;
    const fx = Math.sin(b.rotationY);
    const fz = Math.cos(b.rotationY);
    const rx = fz;
    const rz = -fx;
    const lx = b.posX + fx * frontDist + rx * (b.buildingType === 'station' ? 0.95 : 0.72);
    const lz = b.posZ + fz * frontDist + rz * (b.buildingType === 'station' ? 0.95 : 0.72);
    const insideBuilding = buildings.some((o) => Math.hypot(o.posX - lx, o.posZ - lz) < 1.25);
    if (insideBuilding) return;
    pushLamp(lx, lz, 0.285, b.rotationY, (idx % 3) as 0 | 1 | 2, 2.1);
  });

  return { trees: rawTrees, lanterns: lanternList };
}

/**
 * Collects every draggable showcase landmark, structure, station, boat, tree, street lamp,
 * garden chair/table set, and parked car so Free Drag Mode lets the user move ANY element.
 */
export function collectDraggableSceneItems(opts: {
  districts: District[];
  customPlots: CustomPlot[];
  customBridges: PlotBridgeSpec[];
  buildings: CityBuilding[];
  landmarks: CityLandmark[];
  sceneTransforms?: Record<string, SceneItemTransform>;
}): DraggableSceneItemSpec[] {
  const tfMap = opts.sceneTransforms;
  const items: DraggableSceneItemSpec[] = [];

  const pushItem = (
    id: string,
    label: string,
    dx: number,
    dz: number,
    optsSpec: { y?: number; rot?: number; scale?: number; radius?: number; height?: number } = {}
  ) => {
    const tf = resolveSceneItemTransform(
      tfMap,
      id,
      dx,
      dz,
      optsSpec.rot ?? 0,
      optsSpec.scale ?? 1
    );
    items.push({
      id,
      label,
      x: tf.x,
      y: optsSpec.y ?? 0.3,
      z: tf.z,
      rotation: tf.rotation,
      scale: tf.scale,
      radius: optsSpec.radius ?? 0.75,
      height: optsSpec.height ?? 1.4,
    });
  };

  // Cultural landmarks (Mosque, Shaheed Minar, Heritage College)
  const cultureNames: Record<string, string> = {
    mosque: 'Neighborhood Mosque',
    shaheed_monument: 'Central Shaheed Minar',
    college: 'Heritage College',
  };
  for (const c of CULTURAL_SHOWCASE_SLOTS) {
    pushItem(`culture-${c.key}`, cultureNames[c.key] ?? c.key, c.pos[0], c.pos[2], {
      rot: c.rotY,
      scale: c.scale,
      radius: c.key === 'shaheed_monument' ? 1.55 : 1.35,
      height: 2.1,
    });
  }

  // Plaza structures (Fountain, Torii Gate, Corner Stores, Harbor Sandbar, Ghat)
  pushItem('plaza-fountain', 'Plaza Waterfall Fountain', 0, -1.4, { radius: 1.75, height: 2.2 });
  pushItem('plaza-torii', 'Harbor Torii Gate', 0, 2.8, { radius: 1.25, height: 1.6 });
  for (const st of PLAZA_STORE_SLOTS) {
    pushItem(st.id, st.id === 'plaza-store-west' ? 'Plaza Tea & Book Stall' : 'Plaza Corner Cafe', st.x, st.z - 1, {
      rot: st.rotY,
      radius: 1.05,
      height: 1.5,
    });
  }
  pushItem('sandbar-palm', 'Harbor Sandbar Palm', -0.5, 6.2, { y: 0.18, radius: 1.3, height: 2.2 });
  pushItem('ghat-harbor', 'Riverside Brick Ghat', -1.0, 2.8, { y: 0.16, radius: 1.35, height: 0.8 });

  // District Centerpieces & Landmarks
  const childhoodFp = DISTRICT_FOOTPRINTS['childhood-lane'];
  const bondsFp = DISTRICT_FOOTPRINTS['garden-of-bonds'];
  const learningFp = DISTRICT_FOOTPRINTS['learning-quarter'];
  const dreamFp = DISTRICT_FOOTPRINTS['dream-district'];
  const quietFp = DISTRICT_FOOTPRINTS['quiet-gardens'];
  const groveFp = DISTRICT_FOOTPRINTS.grove;

  pushItem('childhood-playset', 'Playground Playset', childhoodFp.centerX, childhoodFp.centerZ, {
    radius: 1.8,
    height: 2.1,
  });
  pushItem('bonds-arbor', 'Garden Blossom Arbor', bondsFp.centerX, bondsFp.centerZ, {
    radius: 1.4,
    height: 1.8,
  });
  pushItem('learning-obelisk', 'Learning Clock Obelisk', learningFp.centerX, learningFp.centerZ, {
    radius: 0.72,
    height: 2.1,
  });
  pushItem('dream-statue', 'Dream Classical Statue', dreamFp.centerX, dreamFp.centerZ, {
    radius: 1.6,
    height: 2.4,
  });
  pushItem('quiet-fountain', 'Quiet Gardens Fountain', quietFp.centerX, quietFp.centerZ, {
    radius: 1.8,
    height: 2.2,
  });
  pushItem('grove-tree', 'Sanctuary Memory Tree', groveFp.centerX, groveFp.centerZ, {
    radius: 1.25,
    height: 2.8,
  });

  // Docks, Moored Boats & Sholashahar Rail Stations
  for (const d of SHOWCASE_DOCKS) {
    pushItem(d.id, 'Wooden Harbor Dock', d.x, d.z, { y: 0.2, rot: d.rot, radius: 1.15, height: 0.7 });
  }
  for (const b of SHOWCASE_BOATS) {
    pushItem(b.id, 'Moored Wooden Boat', b.pos[0], b.pos[1], {
      y: 0.1,
      rot: b.rot,
      radius: 0.85,
      height: 0.8,
    });
  }
  for (const st of SHOWCASE_STATION_STOPS) {
    pushItem(`station-${st.id}`, st.label, st.pos[0], st.pos[1], {
      y: 0.32,
      rot: st.rotY,
      radius: 2.4,
      height: 1.9,
    });
  }

  // Learning Quarter Addon Buildings & Annual Landmarks
  for (const a of LEARNING_ADDON_BUILDINGS) {
    pushItem(a.id, 'Learning Quarter Hall', a.posX, a.posZ, {
      rot: a.rotationY,
      scale: a.scale,
      radius: 1.35,
      height: 2.1,
    });
  }
  for (const lm of opts.landmarks) {
    pushItem(`landmark-${lm.id}`, lm.title, lm.posX, lm.posZ, { radius: 1.25, height: 2.6 });
  }

  // All District Trees & Moscow Street Lamps
  const { trees, lanterns } = computeShowcaseTreesAndLanterns(
    opts.districts,
    opts.customPlots,
    opts.customBridges,
    opts.buildings,
    tfMap
  );
  trees.forEach((tr) => {
    items.push({
      id: tr.id,
      label: tr.species === 2 ? 'Heritage Old Tree' : tr.species === 1 ? 'Golden Oak Tree' : 'Emerald Spruce Tree',
      x: tr.x,
      y: 0.3,
      z: tr.z,
      rotation: 0,
      scale: tr.scale,
      radius: 0.56,
      height: 2.2,
    });
  });
  lanterns.forEach((lp) => {
    items.push({
      id: lp.id,
      label: 'Moscow Street Lamp',
      x: lp.x,
      y: lp.y,
      z: lp.z,
      rotation: lp.rotationY,
      scale: 1,
      radius: 0.42,
      height: 1.6,
    });
  });

  // Garden Wooden Chair & Table Sets & Parked Zhiguli Cars
  const { benches, cars } = generateStreetProps();
  benches.forEach((b, idx) => {
    pushItem(`garden-table-${idx}`, 'Garden Chair & Table', b.x, b.z, {
      rot: b.yaw,
      radius: 0.65,
      height: 0.85,
    });
  });
  cars.forEach((c, idx) => {
    pushItem(`car-parked-${idx}`, CAR_VARIANT_LABELS[c.variant], c.x, c.z, {
      rot: c.yaw,
      radius: 0.88,
      height: 0.85,
    });
  });

  return items;
}
