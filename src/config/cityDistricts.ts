import type { District, DistrictId } from '@/lib/api/types';

export interface DistrictFootprint {
  id: DistrictId;
  centerX: number;
  centerZ: number;
  radius: number;
  roadHalfWidth: number;
  plazaRadius: number;
}

/**
 * Single source of truth for all city district footprints and road geometry,
 * shared between the 3D scene, the deterministic seed layout, and server RPCs.
 */
export const DISTRICT_FOOTPRINTS: Record<DistrictId, DistrictFootprint> = {
  'childhood-lane': {
    id: 'childhood-lane',
    centerX: -19,
    centerZ: -15,
    radius: 11.5,
    roadHalfWidth: 1.35,
    plazaRadius: 2.3,
  },
  'garden-of-bonds': {
    id: 'garden-of-bonds',
    centerX: 1,
    centerZ: -17,
    radius: 11.5,
    roadHalfWidth: 1.35,
    plazaRadius: 2.3,
  },
  'learning-quarter': {
    id: 'learning-quarter',
    centerX: 21,
    centerZ: -9,
    radius: 11.5,
    roadHalfWidth: 1.35,
    plazaRadius: 2.3,
  },
  'forgotten-station': {
    id: 'forgotten-station',
    centerX: -20,
    centerZ: 12,
    radius: 11.5,
    roadHalfWidth: 1.35,
    plazaRadius: 2.5,
  },
  'dream-district': {
    id: 'dream-district',
    centerX: 19,
    centerZ: 15,
    radius: 11.5,
    roadHalfWidth: 1.35,
    plazaRadius: 2.3,
  },
  'quiet-gardens': {
    id: 'quiet-gardens',
    centerX: -1,
    centerZ: 14,
    radius: 11.5,
    roadHalfWidth: 1.35,
    plazaRadius: 2.6,
  },
  grove: {
    id: 'grove',
    centerX: -1,
    centerZ: 31,
    radius: 6.2,
    roadHalfWidth: 0.9,
    plazaRadius: 1.8,
  },
};

export const DEFAULT_DISTRICTS: District[] = [
  {
    id: 'childhood-lane',
    name: 'Childhood Lane',
    description:
      'Rows of warm-lit houses, corner swings, and bicycles left beside open front gates.',
    visualTheme: {
      lightColor: '#F4C86A',
      accentColor: '#F4C86A',
      fogDensity: 0.011,
      ambientMood: 'Warm yellow lamplight',
      subtitle: 'Sun-warmed steps & late afternoon chalk',
    },
    sortOrder: 1,
  },
  {
    id: 'garden-of-bonds',
    name: 'The Garden of Bonds',
    description:
      'Flower arbors, candlelit cafés, and arched bridges built from friendship, family, and love.',
    visualTheme: {
      lightColor: '#F0AE9C',
      accentColor: '#E89D8B',
      fogDensity: 0.012,
      ambientMood: 'Rose-amber evening glow',
      subtitle: 'Bridges over warm water & quiet tables for two',
    },
    sortOrder: 2,
  },
  {
    id: 'learning-quarter',
    name: 'The Learning Quarter',
    description:
      'Reading rooms, cedar lecture halls, and tall windows still glowing long after midnight.',
    visualTheme: {
      lightColor: '#E4C484',
      accentColor: '#D6B574',
      fogDensity: 0.011,
      ambientMood: 'Golden library brass',
      subtitle: 'Tall windows glowing past midnight',
    },
    sortOrder: 3,
  },
  {
    id: 'forgotten-station',
    name: 'The Forgotten Station',
    description:
      'An old vaulted railway platform wrapped in gentle rain for goodbyes, departures, and remembrance.',
    visualTheme: {
      lightColor: '#A8BECA',
      accentColor: '#849BAA',
      fogDensity: 0.018,
      ambientMood: 'Soft silver rain & platform mist',
      subtitle: 'Platform rain, mist & last departures',
      sensitiveNote:
        'Stories in The Forgotten Station often touch on parting and loss. Take your time.',
    },
    sortOrder: 4,
  },
  {
    id: 'dream-district',
    name: 'The Dream District',
    description:
      'Elevated stone terraces, brass telescope domes, and beacons built for ambition and hope.',
    visualTheme: {
      lightColor: '#BEB3DB',
      accentColor: '#A99CC7',
      fogDensity: 0.01,
      ambientMood: 'Soft lavender starlight',
      subtitle: 'Brass observatories & lanterns toward the sky',
    },
    sortOrder: 5,
  },
  {
    id: 'quiet-gardens',
    name: 'The Quiet Gardens',
    description:
      'Still water basins, wooden benches under willow trees, and soft waterfalls for gratitude and peace.',
    visualTheme: {
      lightColor: '#B5D0C0',
      accentColor: '#9BBAA8',
      fogDensity: 0.012,
      ambientMood: 'Still twilight calm',
      subtitle: 'Reflective ponds, benches & falling water',
    },
    sortOrder: 6,
  },
  {
    id: 'grove',
    name: 'The Grove',
    description:
      'A quiet shoreline sanctuary where personal memory trees grow across chapters and milestones.',
    visualTheme: {
      lightColor: '#B5D0C0',
      accentColor: '#9BBAA8',
      fogDensity: 0.011,
      ambientMood: 'Quiet woodland lantern',
      subtitle: 'Personal memory trees & milestone fruit',
    },
    sortOrder: 7,
  },
];

export const DISTRICT_BY_ID: Record<DistrictId, District> = DEFAULT_DISTRICTS.reduce(
  (acc, d) => {
    acc[d.id] = d;
    return acc;
  },
  {} as Record<DistrictId, District>
);
