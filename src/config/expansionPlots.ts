import { DISTRICT_FOOTPRINTS } from '@/config/cityDistricts';
import type { DistrictId } from '@/lib/api/types';

export interface CustomPlot {
  id: string;
  name: string;
  centerX: number;
  centerZ: number;
  radius: number;
  accentColor: string;
  lightColor: string;
  subtitle: string;
  createdAt: string;
}

export type WorldElementKind =
  | 'tree-spruce'
  | 'tree-oak'
  | 'tree-maple'
  | 'tree-blossom'
  | 'palm'
  | 'lantern'
  | 'fountain'
  | 'boat'
  | 'mosque'
  | 'shaheed_monument'
  | 'torii'
  | 'bazaar'
  | 'plaza-store'
  | 'college'
  | 'playground'
  | 'clock-tower'
  | 'observatory-spire'
  | 'cat'
  | 'dog'
  | 'pigeon'
  | 'cow'
  | 'goat';

export type WorldElementGroup = 'nature' | 'lights' | 'places' | 'companions';

export interface WorldElementCatalogItem {
  kind: WorldElementKind;
  label: string;
  group: WorldElementGroup;
  description: string;
}

export interface PlacedWorldElement {
  id: string;
  kind: WorldElementKind;
  label?: string;
  x: number;
  z: number;
  rotation: number;
  scale: number;
}

export interface UserWorldLayoutData {
  starterPlot?: CustomPlot | null;
  customPlots: CustomPlot[];
  customBridges: PlotBridgeSpec[];
  worldElements: PlacedWorldElement[];
  buildingPositions: Record<string, { x: number; z: number }>;
}

export const DEFAULT_PERSONAL_STARTER_PLOT: CustomPlot = {
  id: 'starter-plot',
  name: 'Origin Plot',
  centerX: 0,
  centerZ: 0,
  radius: 8.5,
  accentColor: '#D6B574',
  lightColor: '#F4C86A',
  subtitle: 'Your blank starting canvas — add plots, bridges, memories & elements anywhere',
  createdAt: '2026-01-01T00:00:00.000Z',
};

export const WORLD_ELEMENT_CATALOG: WorldElementCatalogItem[] = [
  { kind: 'tree-spruce', label: 'Emerald Spruce', group: 'nature', description: 'Tall layered evergreen pine' },
  { kind: 'tree-oak', label: 'Golden Oak', group: 'nature', description: 'Warm amber autumn canopy' },
  { kind: 'tree-maple', label: 'Scarlet Maple', group: 'nature', description: 'Crimson leafed park tree' },
  { kind: 'tree-blossom', label: 'Cherry Blossom', group: 'nature', description: 'Soft pink flowering tree' },
  { kind: 'palm', label: 'Harbor Palm', group: 'nature', description: 'Slender coastal palm tree' },
  { kind: 'lantern', label: 'Street Lantern', group: 'lights', description: 'Interactive warm iron lamp' },
  { kind: 'fountain', label: 'Waterfall Fountain', group: 'lights', description: 'Tiered marble cascading fountain' },
  { kind: 'boat', label: 'Sampan Boat', group: 'lights', description: 'Lantern boat moored beside a shore' },
  { kind: 'mosque', label: 'Neighborhood Mosque', group: 'places', description: 'White dome & tranquil courtyard' },
  { kind: 'shaheed_monument', label: 'Memorial Pillars', group: 'places', description: 'Cultural Shaheed Minar tribute' },
  { kind: 'torii', label: 'Crimson Torii', group: 'places', description: 'Traditional waterfront archway' },
  { kind: 'bazaar', label: 'Tea & Book Stall', group: 'places', description: 'Evening striped awning corner stall' },
  { kind: 'plaza-store', label: 'Corner Cafe Booth', group: 'places', description: 'Cozy warmly lit kiosk' },
  { kind: 'college', label: 'Heritage Hall', group: 'places', description: 'Brick academic courtyard hall' },
  { kind: 'playground', label: 'Park Swings', group: 'places', description: 'Playful neighborhood swing set' },
  { kind: 'clock-tower', label: 'Clock Obelisk', group: 'places', description: 'Limestone clocktower monument' },
  { kind: 'observatory-spire', label: 'Dream Beacon', group: 'places', description: 'Glowing crystal summit spire' },
  { kind: 'cat', label: 'Cat', group: 'companions', description: 'Gentle wandering tabby companion' },
  { kind: 'dog', label: 'Dog', group: 'companions', description: 'Faithful neighborhood hound' },
  { kind: 'pigeon', label: 'Pigeon', group: 'companions', description: 'Harbor dove perched on cobbles' },
  { kind: 'cow', label: 'Cow', group: 'companions', description: 'Calm countryside cow' },
  { kind: 'goat', label: 'Goat', group: 'companions', description: 'Curly-horned garden goat' },
];

export type BridgeStyle = 'stone' | 'lantern-wood';

export interface PlotBridgeSpec {
  id: string;
  fromPlotId: string;
  toPlotId: string;
  from: [number, number];
  to: [number, number];
  style: BridgeStyle;
}

export interface ExpansionSitePreset {
  id: string;
  defaultName: string;
  centerX: number;
  centerZ: number;
  radius: number;
  defaultBridgeTo: string;
  subtitle: string;
}

export const PLOT_THEME_PALETTES = [
  { id: 'amber', label: 'Warm Amber', accent: '#F4C86A', light: '#F4C86A' },
  { id: 'rose', label: 'Lotus Rose', accent: '#E89D8B', light: '#F0AE9C' },
  { id: 'sage', label: 'Banyan Sage', accent: '#9BBAA8', light: '#B5D0C0' },
  { id: 'lavender', label: 'Evening Lavender', accent: '#A99CC7', light: '#BEB3DB' },
  { id: 'harbor', label: 'Harbor Mist', accent: '#849BAA', light: '#A8BECA' },
] as const;

export const EXPANSION_SITE_PRESETS: ExpansionSitePreset[] = [
  {
    id: 'site-sundarbans-shoal',
    defaultName: 'Sundarbans Shoal',
    centerX: -15.5,
    centerZ: 33.2,
    radius: 5.8,
    defaultBridgeTo: 'grove',
    subtitle: 'Quiet mangroves beside the southern harbor bay',
  },
  {
    id: 'site-lantern-cove',
    defaultName: 'Lantern Cove',
    centerX: 14.5,
    centerZ: 33.2,
    radius: 5.8,
    defaultBridgeTo: 'grove',
    subtitle: 'Floating paper lamps along calm eastern water',
  },
  {
    id: 'site-starlight-pier',
    defaultName: 'Starlight Sanctuary',
    centerX: 0.0,
    centerZ: 44.5,
    radius: 6.0,
    defaultBridgeTo: 'grove',
    subtitle: 'Open-water terrace beneath the deep night sky',
  },
  {
    id: 'site-boalkhali-bend',
    defaultName: 'Boalkhali Riverbend',
    centerX: -28.5,
    centerZ: 31.2,
    radius: 5.4,
    defaultBridgeTo: 'forgotten-station',
    subtitle: 'Wooden tea pier on the western bay horizon',
  },
  {
    id: 'site-monsoon-terrace',
    defaultName: 'Monsoon Terrace',
    centerX: 28.5,
    centerZ: 30.2,
    radius: 5.4,
    defaultBridgeTo: 'dream-district',
    subtitle: 'Rain-washed cobbles overlooking the observatory shore',
  },
  {
    id: 'site-banyan-point',
    defaultName: 'Banyan Point',
    centerX: -16.0,
    centerZ: 45.2,
    radius: 5.4,
    defaultBridgeTo: 'site-sundarbans-shoal',
    subtitle: 'Wide shaded roots looking back toward the lit city',
  },
];

/**
 * Full connected network of arched cobblestone bridges linking every plot
 * (including Memory Plaza and The Grove) so people & cyclists move freely across districts.
 */
export const BASE_CITY_BRIDGES: PlotBridgeSpec[] = [
  {
    id: 'base-childhood-bonds',
    fromPlotId: 'childhood-lane',
    toPlotId: 'garden-of-bonds',
    from: [-10.0, -15.5],
    to: [-7.0, -16.5],
    style: 'stone',
  },
  {
    id: 'base-bonds-learning',
    fromPlotId: 'garden-of-bonds',
    toPlotId: 'learning-quarter',
    from: [9.5, -14.5],
    to: [13.0, -11.5],
    style: 'stone',
  },
  {
    id: 'base-childhood-station',
    fromPlotId: 'childhood-lane',
    toPlotId: 'forgotten-station',
    from: [-19.5, -4.5],
    to: [-20.0, 2.0],
    style: 'stone',
  },
  {
    id: 'base-station-quiet',
    fromPlotId: 'forgotten-station',
    toPlotId: 'quiet-gardens',
    from: [-11.5, 12.5],
    to: [-8.5, 13.2],
    style: 'stone',
  },
  {
    id: 'base-quiet-dream',
    fromPlotId: 'quiet-gardens',
    toPlotId: 'dream-district',
    from: [7.5, 14.2],
    to: [10.5, 14.8],
    style: 'stone',
  },
  {
    id: 'base-learning-dream',
    fromPlotId: 'learning-quarter',
    toPlotId: 'dream-district',
    from: [19.8, 0.5],
    to: [19.4, 5.5],
    style: 'stone',
  },
  {
    id: 'base-bonds-plaza',
    fromPlotId: 'garden-of-bonds',
    toPlotId: 'plaza',
    from: [0.4, -7.2],
    to: [0.0, -5.2],
    style: 'stone',
  },
  {
    id: 'base-childhood-plaza',
    fromPlotId: 'childhood-lane',
    toPlotId: 'plaza',
    from: [-9.8, -7.8],
    to: [-4.8, -4.6],
    style: 'stone',
  },
  {
    id: 'base-learning-plaza',
    fromPlotId: 'learning-quarter',
    toPlotId: 'plaza',
    from: [10.2, -3.5],
    to: [5.0, -1.2],
    style: 'stone',
  },
  {
    id: 'base-plaza-quiet',
    fromPlotId: 'plaza',
    toPlotId: 'quiet-gardens',
    from: [-0.2, 3.6],
    to: [-0.6, 5.4],
    style: 'stone',
  },
  // Newly added links so Forgotten Station, Dream District, and The Grove connect directly into the plot web!
  {
    id: 'base-station-plaza',
    fromPlotId: 'forgotten-station',
    toPlotId: 'plaza',
    from: [-11.0, 4.8],
    to: [-4.6, 1.4],
    style: 'stone',
  },
  {
    id: 'base-dream-plaza',
    fromPlotId: 'dream-district',
    toPlotId: 'plaza',
    from: [10.6, 6.8],
    to: [4.6, 1.8],
    style: 'stone',
  },
  {
    id: 'base-quiet-grove',
    fromPlotId: 'quiet-gardens',
    toPlotId: 'grove',
    from: [-1.0, 23.6],
    to: [-1.0, 26.2],
    style: 'lantern-wood',
  },
  {
    id: 'base-station-grove',
    fromPlotId: 'forgotten-station',
    toPlotId: 'grove',
    from: [-12.0, 19.6],
    to: [-5.6, 27.6],
    style: 'lantern-wood',
  },
  {
    id: 'base-dream-grove',
    fromPlotId: 'dream-district',
    toPlotId: 'grove',
    from: [10.8, 21.8],
    to: [3.8, 28.0],
    style: 'lantern-wood',
  },
];

export interface PlotAnchorInfo {
  id: string;
  name: string;
  centerX: number;
  centerZ: number;
  radius: number;
}

export function getAllPlotAnchors(customPlots: CustomPlot[]): PlotAnchorInfo[] {
  const districtLabels: Record<DistrictId, string> = {
    'childhood-lane': 'Childhood Lane',
    'garden-of-bonds': 'The Garden of Bonds',
    'learning-quarter': 'The Learning Quarter',
    'forgotten-station': 'The Forgotten Station',
    'dream-district': 'The Dream District',
    'quiet-gardens': 'The Quiet Gardens',
    grove: 'The Grove',
  };

  const base: PlotAnchorInfo[] = [
    { id: 'plaza', name: 'Memory Plaza (Center)', centerX: 0, centerZ: -1, radius: 4.8 },
    ...Object.values(DISTRICT_FOOTPRINTS).map((fp) => ({
      id: fp.id,
      name: districtLabels[fp.id],
      centerX: fp.centerX,
      centerZ: fp.centerZ,
      radius: fp.radius,
    })),
  ];

  const extras: PlotAnchorInfo[] = customPlots.map((p) => ({
    id: p.id,
    name: p.name,
    centerX: p.centerX,
    centerZ: p.centerZ,
    radius: p.radius,
  }));

  return [...base, ...extras];
}

export function computeBridgeEndpoints(
  a: PlotAnchorInfo,
  b: PlotAnchorInfo
): { from: [number, number]; to: [number, number] } {
  const dx = b.centerX - a.centerX;
  const dz = b.centerZ - a.centerZ;
  const dist = Math.max(0.1, Math.hypot(dx, dz));
  const ux = dx / dist;
  const uz = dz / dist;
  const insetA = Math.max(1.5, a.radius - 0.55);
  const insetB = Math.max(1.5, b.radius - 0.55);
  return {
    from: [Number((a.centerX + ux * insetA).toFixed(2)), Number((a.centerZ + uz * insetA).toFixed(2))],
    to: [Number((b.centerX - ux * insetB).toFixed(2)), Number((b.centerZ - uz * insetB).toFixed(2))],
  };
}

export function getPersonalPlotAnchors(
  starterPlot: CustomPlot,
  customPlots: CustomPlot[]
): PlotAnchorInfo[] {
  return [starterPlot, ...customPlots].map((p) => ({
    id: p.id,
    name: p.name,
    centerX: p.centerX,
    centerZ: p.centerZ,
    radius: p.radius,
  }));
}

export function suggestNextMindmapPlotPosition(
  starterPlot: CustomPlot,
  customPlots: CustomPlot[]
): { centerX: number; centerZ: number } {
  const existing = [starterPlot, ...customPlots];
  const count = customPlots.length;
  const ring = Math.floor(count / 6) + 1;
  const dist = 20 + (ring - 1) * 14;
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const angle = (count * 2.39996 + attempt * 0.45) % (Math.PI * 2);
    const cx = Number((starterPlot.centerX + Math.cos(angle) * dist).toFixed(1));
    const cz = Number((starterPlot.centerZ + Math.sin(angle) * dist).toFixed(1));
    const overlaps = existing.some(
      (p) => Math.hypot(p.centerX - cx, p.centerZ - cz) < p.radius + 7.5
    );
    if (!overlaps) return { centerX: cx, centerZ: cz };
  }
  return {
    centerX: Number((starterPlot.centerX + (count + 1) * 18).toFixed(1)),
    centerZ: starterPlot.centerZ,
  };
}

export function syncBridgeEndpoints(
  bridges: PlotBridgeSpec[],
  anchors: PlotAnchorInfo[]
): PlotBridgeSpec[] {
  return bridges.map((br) => {
    const a = anchors.find((p) => p.id === br.fromPlotId);
    const b = anchors.find((p) => p.id === br.toPlotId);
    if (!a || !b) return br;
    const ep = computeBridgeEndpoints(a, b);
    return { ...br, from: ep.from, to: ep.to };
  });
}

/**
 * Computes vertical arch elevation y(f) along a bridge span [from -> to] so people & cyclists
 * follow the curved stone bridge camber cleanly without clipping into the deck.
 */
export function computeBridgeDeckY(from: [number, number], to: [number, number], f: number): number {
  const span = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const archLift = Math.min(0.42, Math.max(0.16, span * 0.045));
  return 0.29 + Math.sin(Math.PI * Math.max(0, Math.min(1, f))) * archLift;
}
