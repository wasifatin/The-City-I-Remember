import { useSyncExternalStore } from 'react';
import type { DistrictId } from '@/lib/api/types';
import type { AssetId } from '@/config/assetManifest';

export type EnvironmentPresetId =
  | 'city-default'
  | 'cobblestone-street-night'
  | 'ladybrand-heritage-house'
  | 'symmetrical-garden';

export type EnvironmentSelection = 'auto' | EnvironmentPresetId;

export interface EnvironmentLightingConfig {
  envIntensity: number;
  exposure: number;
  sunPosition: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  ambientColor: string;
  ambientIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
  bgColor: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  skyZenith: string;
  skyHorizon: string;
  bloomIntensity: number;
}

export interface EnvironmentPresetConfig {
  id: EnvironmentPresetId;
  name: string;
  shortLabel: string;
  category: string;
  description: string;
  /** Asset manifest HDRI entry id (city-default dynamically resolves day/dusk/night). */
  hdriAssetId: AssetId | null;
  /** Optional Y-axis rotation (radians) to orient reflections and key sky light naturally. */
  rotationY: number;
  day: EnvironmentLightingConfig;
  night: EnvironmentLightingConfig;
  camera: {
    target: [number, number, number];
    zoom: number;
    duration: number;
  };
  effects: {
    stars: boolean;
    fireflies: boolean;
    warmLamps: boolean;
    duskGlow: boolean;
  };
  /** Districts that naturally pair with this environment when selection is 'auto'. */
  districts: DistrictId[];
}

export const ENVIRONMENT_STORAGE_KEY = 'city_environment_preset_v1';

export const ENVIRONMENT_PRESETS: Record<EnvironmentPresetId, EnvironmentPresetConfig> = {
  'city-default': {
    id: 'city-default',
    name: 'Harbor Overview',
    shortLabel: 'City Default',
    category: 'Metropolitan',
    description:
      'Balanced coastal skyline lighting across the whole city — soft sky blue by day, calm midnight navy by night.',
    hdriAssetId: null,
    rotationY: 0.35,
    day: {
      envIntensity: 0.56,
      exposure: 0.94,
      sunPosition: [34, 48, 28],
      sunColor: '#FFF0D0',
      sunIntensity: 1.72,
      ambientColor: '#E6EEF3',
      ambientIntensity: 0.62,
      hemiSky: '#C4DFEF',
      hemiGround: '#7B807B',
      hemiIntensity: 0.72,
      rimColor: '#BBD6EA',
      rimIntensity: 0.4,
      bgColor: '#C2D9EA',
      fogColor: '#D6E6F1',
      fogNear: 58,
      fogFar: 150,
      skyZenith: '#72A8D2',
      skyHorizon: '#D8E7F2',
      bloomIntensity: 0.14,
    },
    night: {
      envIntensity: 0.36,
      exposure: 0.96,
      sunPosition: [30, 40, 24],
      sunColor: '#B8CDE4',
      sunIntensity: 1.15,
      ambientColor: '#7691AC',
      ambientIntensity: 0.56,
      hemiSky: '#4B6B8C',
      hemiGround: '#101822',
      hemiIntensity: 0.54,
      rimColor: '#7AA6C8',
      rimIntensity: 0.52,
      bgColor: '#0A1320',
      fogColor: '#122032',
      fogNear: 36,
      fogFar: 102,
      skyZenith: '#060D17',
      skyHorizon: '#16273B',
      bloomIntensity: 0.46,
    },
    camera: { target: [0, 0, 2], zoom: 17.5, duration: 0.9 },
    effects: { stars: true, fireflies: true, warmLamps: true, duskGlow: false },
    districts: [],
  },

  'cobblestone-street-night': {
    id: 'cobblestone-street-night',
    name: 'Cobblestone Street Night',
    shortLabel: 'Night Street',
    category: 'Night Street Exploration',
    description:
      'Atmospheric lamp-lit street HDRI with warm amber highlights, subtle reflections, and deep midnight navy shadows.',
    hdriAssetId: 'hdri-cobblestone-street-night',
    rotationY: 0.85,
    day: {
      envIntensity: 0.46,
      exposure: 1.0,
      sunPosition: [36, 38, 22],
      sunColor: '#FFE8C2',
      sunIntensity: 1.72,
      ambientColor: '#E8E3DC',
      ambientIntensity: 0.72,
      hemiSky: '#C7D8E8',
      hemiGround: '#7B7975',
      hemiIntensity: 0.74,
      rimColor: '#BCD3E6',
      rimIntensity: 0.42,
      bgColor: '#C1D2DF',
      fogColor: '#D3DFE8',
      fogNear: 52,
      fogFar: 140,
      skyZenith: '#7CA3C4',
      skyHorizon: '#D4DFE8',
      bloomIntensity: 0.18,
    },
    night: {
      envIntensity: 0.58,
      exposure: 1.0,
      sunPosition: [26, 30, 20],
      sunColor: '#EFC27F',
      sunIntensity: 1.1,
      ambientColor: '#6E7F94',
      ambientIntensity: 0.52,
      hemiSky: '#465F7D',
      hemiGround: '#1B1A1C',
      hemiIntensity: 0.58,
      rimColor: '#7FA3BE',
      rimIntensity: 0.5,
      bgColor: '#09111C',
      fogColor: '#131D2B',
      fogNear: 30,
      fogFar: 90,
      skyZenith: '#050B14',
      skyHorizon: '#1C293B',
      bloomIntensity: 0.58,
    },
    camera: { target: [-20, 0.4, 12], zoom: 28, duration: 0.95 },
    effects: { stars: true, fireflies: false, warmLamps: true, duskGlow: false },
    districts: ['forgotten-station', 'dream-district'],
  },

  'ladybrand-heritage-house': {
    id: 'ladybrand-heritage-house',
    name: 'Ladybrand Heritage House',
    shortLabel: 'Heritage',
    category: 'Heritage Exploration',
    description:
      'Sun-warmed historic veranda HDRI tuned for architectural stone, plaster walls, timber trim, and gentle courtyard shadows.',
    hdriAssetId: 'hdri-ladybrand-heritage-house',
    rotationY: -0.6,
    day: {
      envIntensity: 0.58,
      exposure: 0.95,
      sunPosition: [38, 34, 24],
      sunColor: '#FFE8C4',
      sunIntensity: 1.78,
      ambientColor: '#EBE2D2',
      ambientIntensity: 0.62,
      hemiSky: '#CCE0EE',
      hemiGround: '#8A7B68',
      hemiIntensity: 0.72,
      rimColor: '#D2DEE8',
      rimIntensity: 0.38,
      bgColor: '#CBDAE4',
      fogColor: '#DEE2DF',
      fogNear: 56,
      fogFar: 148,
      skyZenith: '#7FAAC9',
      skyHorizon: '#E0E3DD',
      bloomIntensity: 0.12,
    },
    night: {
      envIntensity: 0.3,
      exposure: 0.98,
      sunPosition: [28, 36, 22],
      sunColor: '#F2C98A',
      sunIntensity: 1.08,
      ambientColor: '#7A8698',
      ambientIntensity: 0.52,
      hemiSky: '#4A5F78',
      hemiGround: '#24201C',
      hemiIntensity: 0.5,
      rimColor: '#91AEC4',
      rimIntensity: 0.46,
      bgColor: '#0E1622',
      fogColor: '#192230',
      fogNear: 34,
      fogFar: 98,
      skyZenith: '#070E18',
      skyHorizon: '#1F2C3D',
      bloomIntensity: 0.46,
    },
    camera: { target: [21, 0.4, -9], zoom: 28, duration: 0.95 },
    effects: { stars: true, fireflies: false, warmLamps: true, duskGlow: true },
    districts: ['learning-quarter', 'childhood-lane'],
  },

  'symmetrical-garden': {
    id: 'symmetrical-garden',
    name: 'Symmetrical Garden',
    shortLabel: 'Garden',
    category: 'Garden & Park Exploration',
    description:
      'Crisp botanical courtyard HDRI that lifts foliage greens, stone fountains, water reflections, and open sky clarity.',
    hdriAssetId: 'hdri-symmetrical-garden',
    rotationY: 0.4,
    day: {
      envIntensity: 0.6,
      exposure: 0.95,
      sunPosition: [30, 50, 26],
      sunColor: '#FFF5DD',
      sunIntensity: 1.8,
      ambientColor: '#E2ECE4',
      ambientIntensity: 0.64,
      hemiSky: '#C4E0F2',
      hemiGround: '#6C846A',
      hemiIntensity: 0.76,
      rimColor: '#C2DAE6',
      rimIntensity: 0.42,
      bgColor: '#C3D9E6',
      fogColor: '#D8E6EB',
      fogNear: 60,
      fogFar: 155,
      skyZenith: '#72A8D0',
      skyHorizon: '#DAE8EC',
      bloomIntensity: 0.12,
    },
    night: {
      envIntensity: 0.28,
      exposure: 0.97,
      sunPosition: [26, 38, 28],
      sunColor: '#A9C8DE',
      sunIntensity: 1.05,
      ambientColor: '#6E8999',
      ambientIntensity: 0.54,
      hemiSky: '#3E5F78',
      hemiGround: '#14221F',
      hemiIntensity: 0.52,
      rimColor: '#7FB4BE',
      rimIntensity: 0.5,
      bgColor: '#0A1520',
      fogColor: '#132430',
      fogNear: 36,
      fogFar: 102,
      skyZenith: '#050E17',
      skyHorizon: '#162D3B',
      bloomIntensity: 0.42,
    },
    camera: { target: [-1, 0.4, 14], zoom: 28, duration: 0.95 },
    effects: { stars: true, fireflies: true, warmLamps: true, duskGlow: false },
    districts: ['quiet-gardens', 'garden-of-bonds', 'grove'],
  },
};

export const ENVIRONMENT_PRESET_LIST: EnvironmentPresetConfig[] = [
  ENVIRONMENT_PRESETS['city-default'],
  ENVIRONMENT_PRESETS['cobblestone-street-night'],
  ENVIRONMENT_PRESETS['ladybrand-heritage-house'],
  ENVIRONMENT_PRESETS['symmetrical-garden'],
];

export function resolveEnvironmentPresetId(
  _selection?: EnvironmentSelection,
  _activeDistrictId?: DistrictId | null,
  _themeMode?: 'dark' | 'light'
): EnvironmentPresetId {
  // Permanently locked to Harbor Overview across all districts, themes, and devices.
  return 'city-default';
}

export function getEnvironmentPreset(id: EnvironmentPresetId): EnvironmentPresetConfig {
  return ENVIRONMENT_PRESETS[id] ?? ENVIRONMENT_PRESETS['city-default'];
}

export interface EnvironmentState {
  selection: EnvironmentSelection;
  loadingPresetId: EnvironmentPresetId | null;
  loadedLabel: string;
  fallbackNotice: string | null;
}

function readSavedSelection(): EnvironmentSelection {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(ENVIRONMENT_STORAGE_KEY, 'city-default');
    } catch {
      /* ignore storage error */
    }
  }
  return 'city-default';
}

let envState: EnvironmentState = {
  selection: readSavedSelection(),
  loadingPresetId: null,
  loadedLabel: 'Harbor Overview',
  fallbackNotice: null,
};

const envListeners = new Set<() => void>();
function emitEnv() {
  envListeners.forEach((l) => l());
}

export const environmentStore = {
  get: (): EnvironmentState => envState,
  subscribe: (listener: () => void) => {
    envListeners.add(listener);
    return () => {
      envListeners.delete(listener);
    };
  },
  setSelection(_selection: EnvironmentSelection, persist = true) {
    const locked: EnvironmentSelection = 'city-default';
    if (persist && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(ENVIRONMENT_STORAGE_KEY, locked);
      } catch {
        /* ignore */
      }
    }
    envState = { ...envState, selection: locked, fallbackNotice: null };
    emitEnv();
  },
  setLoading(loadingPresetId: EnvironmentPresetId | null) {
    if (envState.loadingPresetId === loadingPresetId) return;
    envState = { ...envState, loadingPresetId };
    emitEnv();
  },
  setLoaded(loadedLabel: string, fallbackNotice: string | null = null) {
    if (
      envState.loadingPresetId === null &&
      envState.loadedLabel === loadedLabel &&
      envState.fallbackNotice === fallbackNotice
    ) {
      return;
    }
    envState = { ...envState, loadingPresetId: null, loadedLabel, fallbackNotice };
    emitEnv();
  },
};

export function useEnvironmentStore(): EnvironmentState {
  return useSyncExternalStore(
    environmentStore.subscribe,
    environmentStore.get,
    environmentStore.get
  );
}

/** Lightweight camera azimuth bus so the compass rotates smoothly without React re-renders. */
const headingListeners = new Set<(deg: number) => void>();
let lastHeadingDeg = 0;

export function emitCameraHeading(deg: number) {
  const normalized = ((deg % 360) + 360) % 360;
  if (Math.abs(normalized - lastHeadingDeg) < 0.75) return;
  lastHeadingDeg = normalized;
  headingListeners.forEach((fn) => fn(normalized));
}

export function subscribeCameraHeading(fn: (deg: number) => void) {
  headingListeners.add(fn);
  fn(lastHeadingDeg);
  return () => {
    headingListeners.delete(fn);
  };
}

/** Helper to resolve automatic local-time theme ('light' 06:00–18:59, 'dark' otherwise). */
export function getLocalTimeTheme(date: Date = new Date()): 'light' | 'dark' {
  const hour = date.getHours();
  return hour >= 6 && hour < 19 ? 'light' : 'dark';
}
