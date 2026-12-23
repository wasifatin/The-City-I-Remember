import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { DISTRICT_FOOTPRINTS } from '@/config/cityDistricts';
import { getLocalTimeTheme } from '@/config/environmentPresets';
import {
  computeBridgeEndpoints,
  DEFAULT_PERSONAL_STARTER_PLOT,
  getAllPlotAnchors,
  getPersonalPlotAnchors,
  syncBridgeEndpoints,
  type BridgeStyle,
  type CustomPlot,
  type PlacedWorldElement,
  type PlotBridgeSpec,
  type SceneItemTransform,
  type WorldElementKind,
} from '@/config/expansionPlots';
import { getElementMemoryRecord } from '@/data/elementMemories';
import { SEED_DATASET } from '@/data/seedDataset';
import { computeCityWeather, type ComputedWeatherState } from '@/config/weatherConfig';
import { ambientAudio, type MusicTrack } from '@/lib/ambientAudio';
import { trackCityEvent } from '@/lib/analytics';
import { detectWebGLSupport } from '@/lib/webglSupport';
import {
  buildSessionAuthUser,
  consumeOAuthRedirectPending,
  getCurrentSessionUser,
  hydrateSessionUser,
  signOutSession,
  updateProfileDisplayName,
} from '@/lib/api/authApi';
import { deleteAllUserMemories, getUserWorldLayout, saveUserWorldLayout } from '@/lib/api/cityApi';
import {
  cityQueryKeys,
  useCityBuildingsQuery,
  useCityLandmarksQuery,
  useDistrictsQuery,
  useNotificationsQuery,
  useSavedMemoryIdsQuery,
  useToggleSaveMutation,
} from '@/lib/api/hooks';
import { fetchConnectedMemories, fetchEchoMemory } from '@/lib/api/phase45Api';
import type {
  AppRoute,
  AuthUser,
  BuildingType,
  CityBuilding,
  CityLandmark,
  CreateMemoryResult,
  District,
  DistrictId,
  MemoryCategory,
  MemoryConnectionItem,
  SearchFilters,
} from '@/lib/api/types';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export interface CameraFlyRequest {
  target: [number, number, number];
  zoom?: number;
  duration?: number;
  nonce: number;
}

export type PendingAuthIntent =
  | { type: 'create' }
  | { type: 'save'; memoryId: string }
  | { type: 'report'; memoryId: string }
  | { type: 'photo'; memoryId: string };

const PENDING_INTENT_KEY = 'city_pending_auth_intent_v3';

function savePendingIntent(intent: PendingAuthIntent | null) {
  if (typeof window === 'undefined') return;
  try {
    if (!intent) window.sessionStorage.removeItem(PENDING_INTENT_KEY);
    else window.sessionStorage.setItem(PENDING_INTENT_KEY, JSON.stringify(intent));
  } catch {
    // Ignore
  }
}

function loadPendingIntent(): PendingAuthIntent | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_INTENT_KEY);
    return raw ? (JSON.parse(raw) as PendingAuthIntent) : null;
  } catch {
    return null;
  }
}

function normalizeRoute(pathname: string): AppRoute {
  if (pathname === '/' || pathname === '') return '/';
  if (pathname.startsWith('/memory/') && pathname.length > '/memory/'.length) return '/';
  if (pathname === '/archive') return '/archive';
  if (pathname === '/my-memories') return '/my-memories';
  if (pathname === '/admin') return '/admin';
  if (pathname === '/recap') return '/recap';
  if (pathname === '/about') return '/about';
  if (pathname === '/privacy') return '/privacy';
  if (pathname === '/terms') return '/terms';
  if (pathname === '/guidelines') return '/guidelines';
  if (pathname === '/contact') return '/contact';
  if (pathname === '/support') return '/support';
  if (pathname === '/credits') return '/credits';
  if (pathname === '/500') return '/500';
  return '/404';
}

const DEFAULT_SEARCH_FILTERS: SearchFilters = {
  query: '',
  category: 'all',
  districtId: 'all',
  yearMin: 1950,
  yearMax: 2026,
  emotionTag: 'all',
  buildingType: 'all',
  collectionId: 'all',
  sort: 'newest',
};

function hasAuthCallbackInUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const search = window.location.search;
  const hash = window.location.hash;
  return (
    hash.includes('access_token=') ||
    hash.includes('refresh_token=') ||
    search.includes('code=')
  );
}

function clearAuthCallbackFromUrl() {
  if (typeof window === 'undefined' || typeof window.history?.replaceState !== 'function') return;
  try {
    const url = new URL(window.location.href);
    let changed = false;
    for (const k of ['code', 'error', 'error_code', 'error_description', 'sb']) {
      if (url.searchParams.has(k)) {
        url.searchParams.delete(k);
        changed = true;
      }
    }
    const cleanHash =
      url.hash.includes('access_token=') ||
      url.hash.includes('refresh_token=') ||
      url.hash.includes('error=')
        ? ''
        : url.hash;
    if (cleanHash !== url.hash) changed = true;
    if (changed) {
      const qs = url.searchParams.toString();
      window.history.replaceState({}, '', `${url.pathname}${qs ? `?${qs}` : ''}${cleanHash}`);
    }
  } catch {
    // Ignore history cleanup errors
  }
}

function readInitialUrlState() {
  if (typeof window === 'undefined') {
    return {
      route: '/' as AppRoute,
      memoryId: null as string | null,
      filters: DEFAULT_SEARCH_FILTERS,
      recapOverride: null as { year: number; force: boolean } | null,
      tMin: null as number | null,
      tMax: null as number | null,
      authError: null as string | null,
      hadAuthCallback: false,
    };
  }
  const url = new URL(window.location.href);
  const p = url.searchParams;
  const hadAuthCallback = hasAuthCallbackInUrl();
  let authError: string | null = null;
  if (!hadAuthCallback) {
    const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''));
    const rawErr =
      p.get('error_description') ||
      hashParams.get('error_description') ||
      p.get('error') ||
      hashParams.get('error');
    if (rawErr) {
      authError = rawErr.replace(/\+/g, ' ');
      clearAuthCallbackFromUrl();
    }
  }
  const route = normalizeRoute(url.pathname);
  const pathMemoryId = url.pathname.startsWith('/memory/')
    ? decodeURIComponent(url.pathname.slice('/memory/'.length).replace(/\/+$/, ''))
    : null;
  const memoryId = pathMemoryId || p.get('memory') || null;
  const parseYearParam = (val: string | null, fallback: number): number => {
    if (!val) return fallback;
    const n = Number(val);
    return Number.isFinite(n) && n >= 1900 && n <= 2100 ? Math.round(n) : fallback;
  };
  const parseOptionalYear = (val: string | null): number | null => {
    if (!val) return null;
    const n = Number(val);
    return Number.isFinite(n) && n >= 1900 && n <= 2100 ? Math.round(n) : null;
  };

  const recapYear = parseOptionalYear(p.get('recapYear'));
  const forceRecap = p.get('force') === '1';

  const parsedMin = parseYearParam(p.get('yMin'), 1950);
  const parsedMax = parseYearParam(p.get('yMax'), 2026);
  const filters: SearchFilters = {
    query: p.get('q') ?? '',
    category: (p.get('category') as MemoryCategory | 'all') || 'all',
    districtId: (p.get('district') as DistrictId | 'all') || 'all',
    yearMin: Math.min(parsedMin, parsedMax),
    yearMax: Math.max(parsedMin, parsedMax),
    emotionTag: p.get('emotion') || 'all',
    buildingType: (p.get('btype') as BuildingType | 'all') || 'all',
    collectionId: p.get('col') || 'all',
    sort: (p.get('sort') as SearchFilters['sort']) || 'newest',
  };

  const tMin = parseOptionalYear(p.get('tMin'));
  const tMax = parseOptionalYear(p.get('tMax'));

  return {
    route,
    memoryId,
    filters,
    recapOverride: recapYear || forceRecap ? { year: recapYear ?? 2026, force: forceRecap } : null,
    tMin,
    tMax,
    authError,
    hadAuthCallback,
  };
}

function hasActiveFilterCriteria(f: SearchFilters): boolean {
  return Boolean(
    f.query.trim() ||
      f.category !== 'all' ||
      f.districtId !== 'all' ||
      f.yearMin > 1950 ||
      f.yearMax < 2026 ||
      f.emotionTag !== 'all' ||
      f.buildingType !== 'all' ||
      f.collectionId !== 'all'
  );
}

interface CityContextValue {
  route: AppRoute;
  navigate: (to: AppRoute) => void;
  enteredCity: boolean;
  enterCity: () => void;

  // Auth
  user: AuthUser | null;
  isAuthLoading: boolean;
  isNewUserOnboarding: boolean;
  dismissNewUserOnboarding: () => void;
  authModalOpen: boolean;
  authError?: string | null;
  clearAuthError?: () => void;
  openAuthModal: (intent?: PendingAuthIntent) => void;
  closeAuthModal: () => void;
  completeAuthSignIn: (signedInUser?: AuthUser) => Promise<void>;
  updateDisplayName: (name: string) => Promise<void>;
  signOut: () => Promise<void>;
  unreadNotificationCount: number;

  // Create & Rise
  createWizardOpen: boolean;
  openCreateWizard: () => void;
  closeCreateWizard: () => void;
  risingBuilding: CityBuilding | null;
  beginBuildingRise: (created: CreateMemoryResult, targetPlotId?: string) => void;
  skipBuildingRise: () => void;
  justBuiltMemoryId: string | null;
  clearJustBuilt: () => void;

  // Data
  districts: District[];
  buildings: CityBuilding[];
  landmarks: CityLandmark[];
  isLoadingCity: boolean;
  isCityError: boolean;
  retryLoadCity: () => void;
  invalidateCityData: (memoryId?: string) => Promise<void>;

  // Search & Discover
  searchFilters: SearchFilters;
  updateSearchFilters: (patch: Partial<SearchFilters>) => void;
  resetSearchFilters: () => void;
  hasActiveSearchOrFilter: boolean;
  matchedMemoryIds: Set<string> | null;
  discoverOpen: boolean;
  setDiscoverOpen: (open: boolean) => void;
  flyToRandomMemory: () => void;

  // Saves & Selection
  savedIds: string[];
  toggleSaveForMemory: (memoryId: string) => void;
  selectedMemoryId: string | null;
  selectedBuilding: CityBuilding | null;
  selectBuildingByMemoryId: (
    memoryId: string | null,
    options?: { syncUrl?: boolean; echoBanner?: boolean }
  ) => void;

  // Phase 5A: Constellation, Echoes, Time Travel, Weather
  constellationLayerOn: boolean;
  setConstellationLayerOn: (v: boolean) => void;
  wholeConstellationOn: boolean;
  setWholeConstellationOn: (v: boolean) => void;
  connectedMemories: MemoryConnectionItem[];

  echoBannerVisible: boolean;
  echoBackId: string | null;
  echoNotice: string | null;
  triggerEcho: (sourceId: string) => Promise<void>;
  returnFromEcho: () => void;

  timeTravelLayerOn: boolean;
  setTimeTravelLayerOn: (v: boolean) => void;
  dataYearBounds: [number, number];
  timeTravelRange: [number, number];
  setTimeTravelRange: (range: [number, number]) => void;
  timeTravelPlaying: boolean;
  setTimeTravelPlaying: (playing: boolean) => void;

  weatherLayerOn: boolean;
  setWeatherLayerOn: (v: boolean) => void;
  calmMode: boolean;
  setCalmMode: (v: boolean) => void;
  autoLowFpsDisabled: boolean;
  reportLowFpsFallback: () => void;
  computedWeather: ComputedWeatherState;

  // Phase 5B: Festival & Recap & Tree
  festivalLightsActive: boolean;
  setFestivalLightsActive: (v: boolean) => void;
  recapSeasonActive: boolean;
  recapInitialYear: number;
  treeWalking: boolean;
  setTreeWalking: (v: boolean) => void;
  treeListModalOpen: boolean;
  setTreeListModalOpen: (v: boolean) => void;

  // Hover & Camera
  hoveredBuildingId: string | null;
  setHoveredBuildingId: (buildingId: string | null) => void;
  hoveredBuilding: CityBuilding | null;
  activeDistrictId: DistrictId | null;
  flyToDistrict: (districtId: DistrictId) => void;
  flyToConstructionQuarter: () => void;
  flyToOverview: () => void;
  cameraFlyRequest: CameraFlyRequest | null;

  listViewOpen: boolean;
  setListViewOpen: (open: boolean) => void;
  webglFallbackReason: string | null;
  activateWebGLFallback: (reason: string) => void;

  soundEnabled: boolean;
  toggleSound: () => void;
  musicTracks: MusicTrack[];
  activeMusicTrackId: string | null;
  musicVolume: number;
  musicError: string | null;
  uploadMusicSongs: (files: FileList | File[]) => Promise<void>;
  selectMusicTrack: (id: string) => Promise<void>;
  nextMusicTrack: () => Promise<void>;
  removeMusicTrack: (id: string) => Promise<void>;
  setMusicVolume: (volume: number) => void;

  themeMode: 'dark' | 'light';
  themePreference: 'dark' | 'light' | 'auto';
  setThemePreference: (pref: 'dark' | 'light' | 'auto') => void;
  toggleThemeMode: () => void;

  elementLights: Record<string, boolean>;
  lightSwitchMode: boolean;
  toggleLightSwitchMode: () => void;
  toggleElementLight: (elementId: string) => void;
  setElementLight: (elementId: string, lit: boolean) => void;
  setAllElementLights: (lit: boolean) => void;

  starterPlot: CustomPlot;
  customPlots: CustomPlot[];
  customBridges: PlotBridgeSpec[];
  worldElements: PlacedWorldElement[];
  buildingPositions: Record<string, { x: number; z: number }>;
  sceneTransforms: Record<string, SceneItemTransform>;
  plotsModalOpen: boolean;
  setPlotsModalOpen: (open: boolean) => void;
  customizerOpen: boolean;
  setCustomizerOpen: (open: boolean) => void;
  customizeMode: boolean;
  setCustomizeMode: (on: boolean) => void;
  selectedWorldItem: {
    kind: 'element' | 'plot' | 'building' | 'scene';
    id: string;
    label?: string;
    x?: number;
    z?: number;
  } | null;
  setSelectedWorldItem: (
    item: {
      kind: 'element' | 'plot' | 'building' | 'scene';
      id: string;
      label?: string;
      x?: number;
      z?: number;
    } | null
  ) => void;
  isDraggingWorldItem: boolean;
  setIsDraggingWorldItem: (dragging: boolean) => void;
  renameStarterPlot: (patch: Partial<Pick<CustomPlot, 'name' | 'subtitle' | 'accentColor' | 'lightColor' | 'radius'>>) => void;
  createCustomPlot: (input: {
    siteId?: string;
    name: string;
    subtitle?: string;
    centerX: number;
    centerZ: number;
    radius?: number;
    accentColor: string;
    lightColor: string;
    autoBridgeTo?: string;
    bridgeStyle?: BridgeStyle;
  }) => CustomPlot;
  removeCustomPlot: (plotId: string) => void;
  connectPlotsWithBridge: (
    fromPlotId: string,
    toPlotId: string,
    style?: BridgeStyle
  ) => PlotBridgeSpec | null;
  removeCustomBridge: (bridgeId: string) => void;
  flyToPlot: (plotId: string) => void;
  addWorldElement: (
    kind: WorldElementKind,
    targetPlotId?: string,
    explicitPos?: { x: number; z: number }
  ) => PlacedWorldElement;
  moveWorldItem: (
    kind: 'element' | 'plot' | 'building' | 'scene',
    id: string,
    x: number,
    z: number
  ) => void;
  updateSceneTransform: (id: string, patch: Partial<SceneItemTransform>) => void;
  resetSceneTransform: (id: string) => void;
  updateWorldElement: (
    id: string,
    patch: Partial<Pick<PlacedWorldElement, 'rotation' | 'scale' | 'label' | 'x' | 'z'>>
  ) => void;
  removeWorldElement: (id: string) => void;
  clearWholePlot: (options: { includeMemories: boolean }) => Promise<void>;

  canvasWrapperRef: React.RefObject<HTMLDivElement | null>;
  focusCanvas: () => void;
}

const CityContext = createContext<CityContextValue | null>(null);

export const CityProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const initial = useMemo(() => readInitialUrlState(), []);

  const [route, setRoute] = useState<AppRoute>(() =>
    initial.recapOverride?.force ? '/recap' : initial.route
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(() => Boolean(initial.authError));
  const [authError, setAuthError] = useState<string | null>(() => initial.authError);
  const hadAuthCallbackRef = useRef(initial.hadAuthCallback);

  const [enteredCity, setEnteredCity] = useState<boolean>(
    () =>
      Boolean(initial.memoryId) ||
      initial.route !== '/' ||
      Boolean(initial.recapOverride?.force) ||
      Boolean(initial.authError) ||
      initial.hadAuthCallback
  );
  const [createWizardOpen, setCreateWizardOpen] = useState(false);
  const [risingBuilding, setRisingBuilding] = useState<CityBuilding | null>(null);
  const [justBuiltMemoryId, setJustBuiltMemoryId] = useState<string | null>(null);

  const [searchFilters, setSearchFilters] = useState<SearchFilters>(initial.filters);
  const [discoverOpen, setDiscoverOpen] = useState(false);

  const [selectedMemoryId, setSelectedMemoryId] = useState<string | null>(initial.memoryId);
  const [hoveredBuildingId, setHoveredBuildingId] = useState<string | null>(null);
  const [activeDistrictId, setActiveDistrictId] = useState<DistrictId | null>(null);
  const initialWebgl = useMemo(() => detectWebGLSupport(), []);
  const [webglFallbackReason, setWebglFallbackReason] = useState<string | null>(() =>
    initialWebgl.supported ? null : initialWebgl.reason
  );
  const [listViewOpen, setListViewOpen] = useState<boolean>(() => !initialWebgl.supported);
  const musicState = useSyncExternalStore(
    (cb) => ambientAudio.subscribe(cb),
    () => ambientAudio.getSnapshot(),
    () => ambientAudio.getSnapshot()
  );
  const soundEnabled = musicState.isPlaying;
  const [themePreference, setThemePreferenceState] = useState<'dark' | 'light' | 'auto'>(() => {
    if (typeof window === 'undefined') return 'dark';
    const savedPref = window.localStorage.getItem('city_theme_preference_v1');
    if (savedPref === 'light' || savedPref === 'dark' || savedPref === 'auto') return savedPref;
    return window.localStorage.getItem('city_theme_mode') === 'light' ? 'light' : 'dark';
  });
  const [themeMode, setThemeMode] = useState<'dark' | 'light'>(() => {
    if (typeof window === 'undefined') return 'dark';
    const savedPref = window.localStorage.getItem('city_theme_preference_v1');
    if (savedPref === 'auto') return getLocalTimeTheme();
    if (savedPref === 'light' || savedPref === 'dark') return savedPref;
    return window.localStorage.getItem('city_theme_mode') === 'light' ? 'light' : 'dark';
  });
  const [cameraFlyRequest, setCameraFlyRequest] = useState<CameraFlyRequest | null>(null);

  useEffect(() => {
    if (themePreference !== 'auto') {
      setThemeMode(themePreference);
      return undefined;
    }
    const syncClock = () => setThemeMode(getLocalTimeTheme());
    syncClock();
    const timer = window.setInterval(syncClock, 60_000);
    return () => window.clearInterval(timer);
  }, [themePreference]);

  useLayoutEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const isLight = themeMode === 'light';
    document.documentElement.classList.toggle('theme-light', isLight);
    document.documentElement.dataset.theme = themeMode;
    document.documentElement.dataset.themePreference = themePreference;
    window.localStorage.setItem('city_theme_mode', themeMode);
    window.localStorage.setItem('city_theme_preference_v1', themePreference);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isLight ? '#EEF3F7' : '#0A1320');
    }
  }, [themeMode, themePreference]);

  const setThemePreference = useCallback((pref: 'dark' | 'light' | 'auto') => {
    setThemePreferenceState(pref);
    if (pref === 'auto') {
      setThemeMode(getLocalTimeTheme());
    } else {
      setThemeMode(pref);
    }
  }, []);

  const toggleThemeMode = useCallback(() => {
    setThemePreferenceState((prev) => {
      const current = prev === 'auto' ? getLocalTimeTheme() : prev;
      const next = current === 'dark' ? 'light' : 'dark';
      setThemeMode(next);
      return next;
    });
  }, []);

  const [lightSwitchMode, setLightSwitchMode] = useState(false);
  const [elementLights, setElementLights] = useState<Record<string, boolean>>(() => {
    if (typeof window === 'undefined' || typeof window.localStorage?.getItem !== 'function') {
      return {};
    }
    try {
      const raw = window.localStorage.getItem('city_element_lights_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, boolean>;
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore corrupted light state
    }
    return {};
  });

  useEffect(() => {
    if (typeof window !== 'undefined' && typeof window.localStorage?.setItem === 'function') {
      window.localStorage.setItem('city_element_lights_v1', JSON.stringify(elementLights));
    }
  }, [elementLights]);

  const toggleLightSwitchMode = useCallback(() => {
    setLightSwitchMode((v) => !v);
  }, []);

  const toggleElementLight = useCallback(
    (elementId: string) => {
      setElementLights((prev) => {
        const current = prev[elementId];
        const defaultLit = themeMode === 'dark';
        const nextVal = current !== undefined ? !current : !defaultLit;
        return { ...prev, [elementId]: nextVal };
      });
    },
    [themeMode]
  );

  const setElementLight = useCallback((elementId: string, lit: boolean) => {
    setElementLights((prev) => (prev[elementId] === lit ? prev : { ...prev, [elementId]: lit }));
  }, []);

  // Phase 5A Layers
  const [constellationLayerOn, setConstellationLayerOn] = useState(true);
  const [wholeConstellationOn, setWholeConstellationOn] = useState(false);
  const [connectedMemories, setConnectedMemories] = useState<MemoryConnectionItem[]>([]);

  const [echoSessionSeen, setEchoSessionSeen] = useState<string[]>([]);
  const [echoBannerVisible, setEchoBannerVisible] = useState(false);
  const [echoBackId, setEchoBackId] = useState<string | null>(null);
  const [echoNotice, setEchoNotice] = useState<string | null>(null);

  const [timeTravelLayerOn, setTimeTravelLayerOn] = useState<boolean>(
    () => Boolean(initial.tMin !== null || initial.tMax !== null)
  );
  const [timeTravelRange, setTimeTravelRange] = useState<[number, number]>([
    initial.tMin ?? 1990,
    initial.tMax ?? 2026,
  ]);
  const [timeTravelPlaying, setTimeTravelPlaying] = useState(false);

  const [weatherLayerOn, setWeatherLayerOn] = useState(true);
  const [calmMode, setCalmMode] = useState(false);
  const [autoLowFpsDisabled, setAutoLowFpsDisabled] = useState(false);

  // Phase 5B
  const [festivalLightsActive, setFestivalLightsActive] = useState(false);
  const [treeWalking, setTreeWalking] = useState(false);
  const [treeListModalOpen, setTreeListModalOpen] = useState(false);

  // Personal Mindmap World Layout: starter plot, extra plots, bridges, customizable draggable elements & buildings
  const [plotsModalOpen, setPlotsModalOpen] = useState(false);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [customizeMode, setCustomizeMode] = useState(false);
  const [selectedWorldItem, setSelectedWorldItem] = useState<{
    kind: 'element' | 'plot' | 'building' | 'scene';
    id: string;
    label?: string;
    x?: number;
    z?: number;
  } | null>(null);
  const [isDraggingWorldItem, setIsDraggingWorldItem] = useState(false);

  const [starterPlot, setStarterPlot] = useState<CustomPlot>(DEFAULT_PERSONAL_STARTER_PLOT);
  const [customPlots, setCustomPlots] = useState<CustomPlot[]>([]);
  const [customBridges, setCustomBridges] = useState<PlotBridgeSpec[]>([]);
  const [worldElements, setWorldElements] = useState<PlacedWorldElement[]>([]);
  const [buildingPositions, setBuildingPositions] = useState<Record<string, { x: number; z: number }>>(
    {}
  );
  const [sceneTransforms, setSceneTransforms] = useState<Record<string, SceneItemTransform>>({});
  const layoutScopeRef = useRef<string | null>(null);
  const layoutHydratedRef = useRef(false);

  useEffect(() => {
    const scope = user?.id ?? 'guest';
    layoutScopeRef.current = scope;
    layoutHydratedRef.current = false;

    const layoutKey = `city_custom_layout_v3:${scope}`;
    const legacyPlotsKey = `city_custom_plots_v2:${scope}`;
    const legacyBridgesKey = `city_custom_bridges_v2:${scope}`;
    let initialStarter: CustomPlot = { ...DEFAULT_PERSONAL_STARTER_PLOT };
    let initialPlots: CustomPlot[] = [];
    let initialBridges: PlotBridgeSpec[] = [];
    let initialElements: PlacedWorldElement[] = [];
    let initialBldPos: Record<string, { x: number; z: number }> = {};
    let initialSceneTf: Record<string, SceneItemTransform> = {};

    if (typeof window !== 'undefined' && typeof window.localStorage?.getItem === 'function') {
      try {
        const rawV3 = window.localStorage.getItem(layoutKey);
        if (rawV3) {
          const parsed = JSON.parse(rawV3) as {
            starterPlot?: CustomPlot;
            customPlots?: CustomPlot[];
            customBridges?: PlotBridgeSpec[];
            worldElements?: PlacedWorldElement[];
            buildingPositions?: Record<string, { x: number; z: number }>;
            sceneTransforms?: Record<string, SceneItemTransform>;
          };
          if (parsed.starterPlot) initialStarter = parsed.starterPlot;
          if (Array.isArray(parsed.customPlots)) initialPlots = parsed.customPlots;
          if (Array.isArray(parsed.customBridges)) initialBridges = parsed.customBridges;
          if (Array.isArray(parsed.worldElements)) initialElements = parsed.worldElements;
          if (parsed.buildingPositions && typeof parsed.buildingPositions === 'object') {
            initialBldPos = parsed.buildingPositions;
          }
          if (parsed.sceneTransforms && typeof parsed.sceneTransforms === 'object') {
            initialSceneTf = parsed.sceneTransforms;
          }
        } else {
          const rp = window.localStorage.getItem(legacyPlotsKey);
          const rb = window.localStorage.getItem(legacyBridgesKey);
          if (rp) initialPlots = JSON.parse(rp) as CustomPlot[];
          if (rb) initialBridges = JSON.parse(rb) as PlotBridgeSpec[];
        }
      } catch {
        // Ignore corrupted layout JSON
      }
    }
    setStarterPlot(initialStarter);
    setCustomPlots(initialPlots);
    setCustomBridges(initialBridges);
    setWorldElements(initialElements);
    setBuildingPositions(initialBldPos);
    setSceneTransforms(initialSceneTf);
    setSelectedWorldItem(null);

    if (!user?.id || !isSupabaseConfigured) {
      layoutHydratedRef.current = true;
      return;
    }

    let cancelled = false;
    getUserWorldLayout(user.id)
      .then((cloud) => {
        if (cancelled || layoutScopeRef.current !== scope) return;
        if (cloud) {
          if (cloud.starterPlot) setStarterPlot(cloud.starterPlot);
          setCustomPlots(cloud.customPlots);
          setCustomBridges(cloud.customBridges);
          setWorldElements(cloud.worldElements);
          setBuildingPositions(cloud.buildingPositions);
          if (cloud.sceneTransforms) setSceneTransforms(cloud.sceneTransforms);
        }
      })
      .finally(() => {
        if (!cancelled && layoutScopeRef.current === scope) {
          layoutHydratedRef.current = true;
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!layoutHydratedRef.current) return;
    const scope = layoutScopeRef.current;
    if (!scope) return;
    const payload = {
      starterPlot,
      customPlots,
      customBridges,
      worldElements,
      buildingPositions,
      sceneTransforms,
    };
    if (typeof window !== 'undefined' && typeof window.localStorage?.setItem === 'function') {
      window.localStorage.setItem(`city_custom_layout_v3:${scope}`, JSON.stringify(payload));
    }
    if (user?.id && scope === user.id && isSupabaseConfigured) {
      void saveUserWorldLayout(user.id, payload).catch(() => undefined);
    }
  }, [
    starterPlot,
    customPlots,
    customBridges,
    worldElements,
    buildingPositions,
    sceneTransforms,
    user?.id,
  ]);

  const renameStarterPlot = useCallback(
    (
      patch: Partial<
        Pick<CustomPlot, 'name' | 'subtitle' | 'accentColor' | 'lightColor' | 'radius'>
      >
    ) => {
      setStarterPlot((prev) => ({
        ...prev,
        ...patch,
        name: patch.name !== undefined ? patch.name.trim() || prev.name : prev.name,
      }));
    },
    []
  );

  const connectPlotsWithBridge = useCallback(
    (fromPlotId: string, toPlotId: string, style: BridgeStyle = 'stone'): PlotBridgeSpec | null => {
      if (!fromPlotId || !toPlotId || fromPlotId === toPlotId) return null;
      const anchors = user?.id
        ? getPersonalPlotAnchors(starterPlot, customPlots)
        : getAllPlotAnchors(customPlots);
      const a = anchors.find((p) => p.id === fromPlotId);
      const b = anchors.find((p) => p.id === toPlotId);
      if (!a || !b) return null;
      const existing = customBridges.find(
        (br) =>
          (br.fromPlotId === fromPlotId && br.toPlotId === toPlotId) ||
          (br.fromPlotId === toPlotId && br.toPlotId === fromPlotId)
      );
      if (existing) return existing;

      const endpoints = computeBridgeEndpoints(a, b);
      const created: PlotBridgeSpec = {
        id: `bridge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fromPlotId,
        toPlotId,
        from: endpoints.from,
        to: endpoints.to,
        style,
      };
      setCustomBridges((prev) => [...prev, created]);
      return created;
    },
    [user?.id, starterPlot, customPlots, customBridges]
  );

  const createCustomPlot = useCallback(
    (input: {
      siteId?: string;
      name: string;
      subtitle?: string;
      centerX: number;
      centerZ: number;
      radius?: number;
      accentColor: string;
      lightColor: string;
      autoBridgeTo?: string;
      bridgeStyle?: BridgeStyle;
    }): CustomPlot => {
      const id =
        input.siteId || `plot-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const plot: CustomPlot = {
        id,
        name: input.name.trim() || 'Mindmap Plot',
        centerX: input.centerX,
        centerZ: input.centerZ,
        radius: input.radius ?? 6.2,
        accentColor: input.accentColor,
        lightColor: input.lightColor,
        subtitle: input.subtitle?.trim() || 'Custom mindmap island ready for stories & elements',
        createdAt: new Date().toISOString(),
      };
      const nextPlots = [...customPlots.filter((p) => p.id !== id), plot];
      setCustomPlots(nextPlots);

      if (input.autoBridgeTo && input.autoBridgeTo !== id) {
        const anchors = user?.id
          ? getPersonalPlotAnchors(starterPlot, nextPlots)
          : getAllPlotAnchors(nextPlots);
        const targetAnchor = anchors.find((a) => a.id === input.autoBridgeTo);
        if (targetAnchor) {
          const endpoints = computeBridgeEndpoints(
            {
              id: plot.id,
              name: plot.name,
              centerX: plot.centerX,
              centerZ: plot.centerZ,
              radius: plot.radius,
            },
            targetAnchor
          );
          setCustomBridges((prev) => [
            ...prev,
            {
              id: `bridge-${Date.now()}-auto`,
              fromPlotId: plot.id,
              toPlotId: targetAnchor.id,
              from: endpoints.from,
              to: endpoints.to,
              style: input.bridgeStyle ?? 'stone',
            },
          ]);
        }
      }

      setCameraFlyRequest({
        target: [plot.centerX, 0.5, plot.centerZ],
        zoom: 22,
        duration: 1.0,
        nonce: Date.now(),
      });
      return plot;
    },
    [customPlots, user?.id, starterPlot]
  );

  const removeCustomPlot = useCallback((plotId: string) => {
    setCustomPlots((prev) => prev.filter((p) => p.id !== plotId));
    setCustomBridges((prev) =>
      prev.filter((br) => br.fromPlotId !== plotId && br.toPlotId !== plotId)
    );
    setSelectedWorldItem((prev) => (prev?.kind === 'plot' && prev.id === plotId ? null : prev));
  }, []);

  const removeCustomBridge = useCallback((bridgeId: string) => {
    setCustomBridges((prev) => prev.filter((br) => br.id !== bridgeId));
  }, []);

  const flyToPlot = useCallback(
    (plotId: string) => {
      const anchors = user?.id
        ? getPersonalPlotAnchors(starterPlot, customPlots)
        : getAllPlotAnchors(customPlots);
      const anchor = anchors.find((a) => a.id === plotId);
      if (!anchor) return;
      setCameraFlyRequest({
        target: [anchor.centerX, 0.5, anchor.centerZ],
        zoom: 24,
        duration: 0.95,
        nonce: Date.now(),
      });
    },
    [user?.id, starterPlot, customPlots]
  );

  const addWorldElement = useCallback(
    (
      kind: WorldElementKind,
      targetPlotId?: string,
      explicitPos?: { x: number; z: number }
    ): PlacedWorldElement => {
      const anchors = user?.id
        ? getPersonalPlotAnchors(starterPlot, customPlots)
        : getAllPlotAnchors(customPlots);
      const fallbackAnchor =
        (targetPlotId && anchors.find((p) => p.id === targetPlotId)) ||
        anchors[0] ||
        starterPlot;

      let x: number;
      let z: number;
      if (explicitPos) {
        x = Number(Math.max(-64, Math.min(64, explicitPos.x)).toFixed(2));
        z = Number(Math.max(-64, Math.min(64, explicitPos.z)).toFixed(2));
      } else {
        const idx = worldElements.length;
        const angle = (idx * 2.39996) % (Math.PI * 2);
        const maxR = Math.max(1.8, fallbackAnchor.radius - 1.5);
        const dist = Math.min(maxR, 1.4 + (idx % 5) * 1.15);
        x = Number((fallbackAnchor.centerX + Math.cos(angle) * dist).toFixed(2));
        z = Number((fallbackAnchor.centerZ + Math.sin(angle) * dist).toFixed(2));
      }
      const item: PlacedWorldElement = {
        id: `el-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind,
        x,
        z,
        rotation: 0,
        scale: 1,
      };
      setWorldElements((prev) => [...prev, item]);
      setSelectedWorldItem({ kind: 'element', id: item.id });
      setCustomizeMode(true);
      if (!explicitPos) {
        setCameraFlyRequest({
          target: [x, 0.5, z],
          zoom: 24,
          duration: 0.75,
          nonce: Date.now() + Math.random(),
        });
      }
      return item;
    },
    [user?.id, starterPlot, customPlots, worldElements.length]
  );

  const moveWorldItem = useCallback(
    (kind: 'element' | 'plot' | 'building' | 'scene', id: string, rawX: number, rawZ: number) => {
      const x = Number(Math.max(-64, Math.min(64, rawX)).toFixed(2));
      const z = Number(Math.max(-64, Math.min(64, rawZ)).toFixed(2));

      if (kind === 'element') {
        setWorldElements((prev) => prev.map((el) => (el.id === id ? { ...el, x, z } : el)));
        return;
      }

      if (kind === 'building') {
        setBuildingPositions((prev) => ({ ...prev, [id]: { x, z } }));
        return;
      }

      if (kind === 'scene') {
        setSceneTransforms((prev) => ({
          ...prev,
          [id]: { ...(prev[id] ?? {}), x, z },
        }));
        return;
      }

      if (kind === 'plot') {
        if (id === starterPlot.id) {
          const nextStarter = { ...starterPlot, centerX: x, centerZ: z };
          setStarterPlot(nextStarter);
          const anchors = getPersonalPlotAnchors(nextStarter, customPlots);
          setCustomBridges((prev) => syncBridgeEndpoints(prev, anchors));
        } else {
          const nextPlots = customPlots.map((cp) =>
            cp.id === id ? { ...cp, centerX: x, centerZ: z } : cp
          );
          setCustomPlots(nextPlots);
          const anchors = user?.id
            ? getPersonalPlotAnchors(starterPlot, nextPlots)
            : getAllPlotAnchors(nextPlots);
          setCustomBridges((prev) => syncBridgeEndpoints(prev, anchors));
        }
      }
    },
    [starterPlot, customPlots, user?.id]
  );

  const updateSceneTransform = useCallback((id: string, patch: Partial<SceneItemTransform>) => {
    setSceneTransforms((prev) => {
      const cur = prev[id];
      const next: SceneItemTransform = {
        x: patch.x ?? cur?.x ?? 0,
        z: patch.z ?? cur?.z ?? 0,
        rotation: patch.rotation ?? cur?.rotation,
        scale: patch.scale ?? cur?.scale,
      };
      return { ...prev, [id]: next };
    });
  }, []);

  const resetSceneTransform = useCallback((id: string) => {
    setSceneTransforms((prev) => {
      if (!(id in prev)) return prev;
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
    setSelectedWorldItem((prev) => (prev?.kind === 'scene' && prev.id === id ? null : prev));
  }, []);

  const updateWorldElement = useCallback(
    (
      id: string,
      patch: Partial<Pick<PlacedWorldElement, 'rotation' | 'scale' | 'label' | 'x' | 'z'>>
    ) => {
      setWorldElements((prev) => prev.map((el) => (el.id === id ? { ...el, ...patch } : el)));
    },
    []
  );

  const removeWorldElement = useCallback((id: string) => {
    setWorldElements((prev) => prev.filter((el) => el.id !== id));
    setSelectedWorldItem((prev) => (prev?.kind === 'element' && prev.id === id ? null : prev));
  }, []);

  const clearWholePlot = useCallback(
    async (options: { includeMemories: boolean }) => {
      const resetStarter: CustomPlot = {
        ...DEFAULT_PERSONAL_STARTER_PLOT,
        createdAt: new Date().toISOString(),
      };
      setStarterPlot(resetStarter);
      setCustomPlots([]);
      setCustomBridges([]);
      setWorldElements([]);
      setBuildingPositions({});
      setSceneTransforms({});
      setSelectedWorldItem(null);
      setSelectedMemoryId(null);
      setJustBuiltMemoryId(null);

      if (options.includeMemories && user?.id) {
        await deleteAllUserMemories(user.id);
        queryClient.setQueryData(cityQueryKeys.buildings(user.id), []);
        await queryClient.invalidateQueries({ queryKey: ['city'] });
      }

      const scope = user?.id ?? 'guest';
      const emptyPayload = {
        starterPlot: resetStarter,
        customPlots: [],
        customBridges: [],
        worldElements: [],
        buildingPositions: {},
        sceneTransforms: {},
      };
      if (typeof window !== 'undefined' && typeof window.localStorage?.setItem === 'function') {
        window.localStorage.setItem(`city_custom_layout_v3:${scope}`, JSON.stringify(emptyPayload));
      }
      if (user?.id && isSupabaseConfigured) {
        await saveUserWorldLayout(user.id, emptyPayload).catch(() => undefined);
      }

      setCameraFlyRequest({
        target: [0, 0, 0],
        zoom: 22,
        duration: 0.85,
        nonce: Date.now() + Math.random(),
      });
    },
    [user?.id, queryClient]
  );

  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);
  const deepLinkedOnceRef = useRef(false);
  const riseTimerRef = useRef<number | null>(null);

  const districtsQuery = useDistrictsQuery();
  const buildingsQuery = useCityBuildingsQuery(user?.id ?? null);
  const landmarksQuery = useCityLandmarksQuery();
  const savedQuery = useSavedMemoryIdsQuery(user?.id ?? null);
  const notificationsQuery = useNotificationsQuery(user?.id ?? null);
  const toggleSaveMutation = useToggleSaveMutation(user?.id ?? null);

  const districts = useMemo(() => districtsQuery.data ?? [], [districtsQuery.data]);
  const rawBuildings = useMemo(() => buildingsQuery.data ?? [], [buildingsQuery.data]);
  const buildings = useMemo(() => {
    if (!user?.id) {
      if (Object.keys(buildingPositions).length === 0) return rawBuildings;
      return rawBuildings.map((b) => {
        const overridden = buildingPositions[b.memoryId];
        return overridden ? { ...b, posX: overridden.x, posZ: overridden.z } : b;
      });
    }
    const anchors = getPersonalPlotAnchors(starterPlot, customPlots);
    return rawBuildings.map((b, idx) => {
      const overridden = buildingPositions[b.memoryId];
      if (overridden) {
        return { ...b, posX: overridden.x, posZ: overridden.z };
      }
      const onPlot = anchors.some(
        (a) => Math.hypot(b.posX - a.centerX, b.posZ - a.centerZ) <= a.radius + 1.5
      );
      if (onPlot) return b;
      const angle = (idx * 2.39996) % (Math.PI * 2);
      const dist = Math.min(Math.max(1.5, starterPlot.radius - 2.0), 2.1 + (idx % 4) * 1.4);
      return {
        ...b,
        posX: Number((starterPlot.centerX + Math.cos(angle) * dist).toFixed(2)),
        posZ: Number((starterPlot.centerZ + Math.sin(angle) * dist).toFixed(2)),
      };
    });
  }, [rawBuildings, user?.id, starterPlot, customPlots, buildingPositions]);
  const landmarks = useMemo(() => landmarksQuery.data ?? [], [landmarksQuery.data]);

  // Track whether the signed-in user started with a blank map (0 stored memories)
  // so only new users receive continuous guided onboarding while returning users go
  // straight to their own stored memories and creation panels.
  const startedBlankUserRef = useRef<string | null>(null);
  const [onboardingDismissedForUser, setOnboardingDismissedForUser] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.id) {
      startedBlankUserRef.current = null;
      return;
    }
    if (buildingsQuery.isPending) return;
    if (buildings.length === 0) {
      startedBlankUserRef.current = user.id;
    }
  }, [user?.id, buildingsQuery.isPending, buildings.length]);

  const isNewUserOnboarding = useMemo(() => {
    if (!user?.id || districtsQuery.isPending || buildingsQuery.isPending) return false;
    if (onboardingDismissedForUser === user.id) return false;
    try {
      if (
        typeof window !== 'undefined' &&
        window.localStorage?.getItem(`city_onboarding_done_v1:${user.id}`) === '1' &&
        buildings.length > 0
      ) {
        return false;
      }
    } catch {
      // Ignore storage error
    }
    if (buildings.length === 0) return true;
    return startedBlankUserRef.current === user.id;
  }, [
    user?.id,
    districtsQuery.isPending,
    buildingsQuery.isPending,
    buildings.length,
    onboardingDismissedForUser,
  ]);

  const dismissNewUserOnboarding = useCallback(() => {
    if (!user?.id) return;
    setOnboardingDismissedForUser(user.id);
    try {
      if (typeof window !== 'undefined' && typeof window.localStorage?.setItem === 'function') {
        window.localStorage.setItem(`city_onboarding_done_v1:${user.id}`, '1');
      }
    } catch {
      // Ignore storage error
    }
  }, [user?.id]);

  const setAllElementLights = useCallback(
    (lit: boolean) => {
      const next: Record<string, boolean> = {};
      buildings.forEach((b) => {
        next[b.id] = lit;
      });
      next['plaza-store-west'] = lit;
      next['plaza-store-east'] = lit;
      const lanternCount = Math.max(96, customPlots.length * 4 + 72);
      for (let i = 0; i < lanternCount; i += 1) {
        next[`lantern-${i}`] = lit;
      }
      worldElements.forEach((el) => {
        next[el.id] = lit;
      });
      setElementLights(next);
    },
    [buildings, worldElements, customPlots.length]
  );
  const savedIds = useMemo(() => savedQuery.data ?? [], [savedQuery.data]);
  const unreadNotificationCount = useMemo(
    () => (notificationsQuery.data ?? []).filter((n) => !n.readAt).length,
    [notificationsQuery.data]
  );

  const dataYearBounds = useMemo<[number, number]>(() => {
    if (buildings.length === 0) return [1990, 2026];
    let min = Infinity;
    let max = -Infinity;
    for (const b of buildings) {
      if (b.eventYear < min) min = b.eventYear;
      if (b.eventYear > max) max = b.eventYear;
    }
    return [min, max];
  }, [buildings]);

  useEffect(() => {
    if (initial.tMin === null && initial.tMax === null) {
      setTimeTravelRange(dataYearBounds);
    }
  }, [dataYearBounds, initial.tMin, initial.tMax]);

  // Recap availability: Dec 1 - Jan 31 or ?recapYear=...&force=1
  const nowDate = new Date();
  const monthIdx = nowDate.getMonth(); // 0=Jan, 11=Dec
  const recapSeasonActive =
    monthIdx === 11 || monthIdx === 0 || Boolean(initial.recapOverride?.force);
  const recapInitialYear = initial.recapOverride?.year ?? nowDate.getFullYear();

  const selectedBuilding = useMemo(
    () => buildings.find((b) => b.memoryId === selectedMemoryId) ?? null,
    [buildings, selectedMemoryId]
  );

  const hoveredBuilding = useMemo(
    () => buildings.find((b) => b.id === hoveredBuildingId) ?? null,
    [buildings, hoveredBuildingId]
  );

  const hasActiveSearchOrFilter = useMemo(
    () => hasActiveFilterCriteria(searchFilters),
    [searchFilters]
  );

  // Compute matching building IDs for glowing/dimming city highlights without rebuilding meshes
  const matchedMemoryIds = useMemo(() => {
    if (!hasActiveSearchOrFilter) return null;
    const qTerms = searchFilters.query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    const set = new Set<string>();
    for (const b of buildings) {
      if (searchFilters.category !== 'all' && b.category !== searchFilters.category) continue;
      if (searchFilters.districtId !== 'all' && b.districtId !== searchFilters.districtId) continue;
      if (b.eventYear < searchFilters.yearMin || b.eventYear > searchFilters.yearMax) continue;
      if (
        searchFilters.emotionTag !== 'all' &&
        !(b.emotionTags ?? []).some(
          (t) => t.toLowerCase() === searchFilters.emotionTag.toLowerCase()
        )
      ) {
        continue;
      }
      if (searchFilters.buildingType !== 'all' && b.buildingType !== searchFilters.buildingType) {
        continue;
      }
      if (qTerms.length > 0) {
        const hay = `${b.title} ${b.category ?? ''} ${b.eventYear} ${(b.emotionTags ?? []).join(' ')}`.toLowerCase();
        if (!qTerms.every((t) => hay.includes(t))) continue;
      }
      set.add(b.memoryId);
    }
    return set;
  }, [buildings, searchFilters, hasActiveSearchOrFilter]);

  // Compute Memory Weather from active district or time-travel slice or public city
  const computedWeather = useMemo(() => {
    const publicPool = buildings.filter(
      (b) => b.privacy !== 'private' && (b.status ?? 'approved') === 'approved'
    );
    const slice = publicPool.filter((b) => {
      if (activeDistrictId && activeDistrictId !== 'grove' && b.districtId !== activeDistrictId) {
        return false;
      }
      if (
        timeTravelLayerOn &&
        (b.eventYear < timeTravelRange[0] || b.eventYear > timeTravelRange[1])
      ) {
        return false;
      }
      return true;
    });
    const tags = (slice.length > 0 ? slice : publicPool).map((b) => b.emotionTags ?? []);
    return computeCityWeather(tags);
  }, [buildings, activeDistrictId, timeTravelLayerOn, timeTravelRange]);

  // Sync URL query params for search/filters/memory/timeTravel
  const syncUrl = useCallback(
    (
      nextRoute: AppRoute,
      nextMemId: string | null,
      nextFilters: SearchFilters,
      nextTimeOn: boolean,
      nextTRange: [number, number]
    ) => {
      if (typeof window === 'undefined') return;
      const url = new URL(window.location.href);
      url.pathname = nextRoute;

      const setOrDel = (k: string, v: string | null) => {
        if (v) url.searchParams.set(k, v);
        else url.searchParams.delete(k);
      };

      setOrDel('memory', nextMemId);
      setOrDel('q', nextFilters.query.trim() || null);
      setOrDel('category', nextFilters.category !== 'all' ? nextFilters.category : null);
      setOrDel('district', nextFilters.districtId !== 'all' ? nextFilters.districtId : null);
      setOrDel('yMin', nextFilters.yearMin > 1950 ? String(nextFilters.yearMin) : null);
      setOrDel('yMax', nextFilters.yearMax < 2026 ? String(nextFilters.yearMax) : null);
      setOrDel('emotion', nextFilters.emotionTag !== 'all' ? nextFilters.emotionTag : null);
      setOrDel('btype', nextFilters.buildingType !== 'all' ? nextFilters.buildingType : null);
      setOrDel('col', nextFilters.collectionId !== 'all' ? nextFilters.collectionId : null);

      setOrDel('tMin', nextTimeOn ? String(nextTRange[0]) : null);
      setOrDel('tMax', nextTimeOn ? String(nextTRange[1]) : null);

      if (url.toString() !== window.location.href) {
        window.history.pushState({ route: nextRoute, memoryId: nextMemId }, '', url.toString());
      }
    },
    []
  );

  // Update document title, description, canonical URL & OpenGraph tags safely (never leak anonymous author)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const setMeta = (attr: 'name' | 'property', key: string, content: string) => {
      let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    const routeMeta: Record<AppRoute, { title: string; desc: string }> = {
      '/': {
        title: 'The City I Remember — Every memory deserves a place to live.',
        desc: "Explore a living isometric 3D city where every building holds a real person's memory across six night-lit districts.",
      },
      '/archive': {
        title: 'Memory Archive — The City I Remember',
        desc: 'Read public stories across curated collections, categories, and eras in our calm living archive.',
      },
      '/my-memories': {
        title: 'Your Corner of the City — The City I Remember',
        desc: 'Manage your memories, unfinished buildings, drafts, saved stories, and Memory Tree.',
      },
      '/admin': {
        title: 'Caretaker Studio — The City I Remember',
        desc: 'Moderation and community stewardship studio.',
      },
      '/recap': {
        title: 'Annual City Transformation — The City I Remember',
        desc: 'Yearly Festival of Lights and aggregate community reflection.',
      },
      '/about': {
        title: 'About The City I Remember — Every memory deserves a place to live.',
        desc: 'Philosophy, districts, privacy principles, and how human memories become places in the city.',
      },
      '/privacy': {
        title: 'Privacy Policy — The City I Remember',
        desc: 'How we protect your stories, privacy settings, anonymous authorship, and personal data.',
      },
      '/terms': {
        title: 'Terms of Use — The City I Remember',
        desc: 'Plain-language terms covering memory ownership, respectful sharing, and moderation.',
      },
      '/guidelines': {
        title: 'Community Guidelines — The City I Remember',
        desc: 'How to share kindly and protect real people inside living stories.',
      },
      '/contact': {
        title: 'Contact & Content Removal — The City I Remember',
        desc: 'Reach archive stewards or request removal of a memory.',
      },
      '/support': {
        title: 'Quiet Support Resources — The City I Remember',
        desc: 'Support lines and grounding help if a memory feels heavy.',
      },
      '/credits': {
        title: 'Asset Credits & Licences — The City I Remember',
        desc: 'Attributions and licence compliance for optional 3D models, PBR textures, and HDRI skies.',
      },
      '/404': {
        title: 'Page Not Found — The City I Remember',
        desc: 'This street is not built yet.',
      },
      '/500': {
        title: 'Restoring the Harbor — The City I Remember',
        desc: 'Temporary interruption in The City I Remember.',
      },
    };

    let pageTitle = routeMeta[route].title;
    let pageDesc = routeMeta[route].desc;
    let canonicalPath: string = route;
    let ogImage = `${window.location.origin}/api/og?title=${encodeURIComponent('The City I Remember')}&subtitle=${encodeURIComponent('Every memory deserves a place to live.')}`;

    if (selectedBuilding && selectedBuilding.privacy !== 'private') {
      pageTitle = `${selectedBuilding.title} (${selectedBuilding.eventYear}) — The City I Remember`;
      pageDesc = `A memory resting in ${selectedBuilding.districtId.replace(/-/g, ' ')} from ${selectedBuilding.eventYear}.`;
      canonicalPath = `/memory/${encodeURIComponent(selectedBuilding.memoryId)}`;
      ogImage = `${window.location.origin}/api/og?title=${encodeURIComponent(selectedBuilding.title)}&year=${selectedBuilding.eventYear}&district=${encodeURIComponent(selectedBuilding.districtId)}`;
    }

    document.title = pageTitle;
    setMeta('name', 'description', pageDesc);
    setMeta('property', 'og:title', pageTitle);
    setMeta('property', 'og:description', pageDesc);
    setMeta('property', 'og:image', ogImage);

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = `${window.location.origin}${canonicalPath}`;
  }, [route, selectedBuilding]);

  const navigate = useCallback(
    (to: AppRoute) => {
      setRoute(to);
      setDiscoverOpen(false);
      if (!webglFallbackReason) {
        setListViewOpen(false);
      }
      syncUrl(to, selectedMemoryId, searchFilters, timeTravelLayerOn, timeTravelRange);
      trackCityEvent('page_view', { route: to });
    },
    [selectedMemoryId, searchFilters, timeTravelLayerOn, timeTravelRange, syncUrl, webglFallbackReason]
  );

  const focusCanvas = useCallback(() => {
    canvasWrapperRef.current?.focus({ preventScroll: true });
  }, []);

  const flyToOverview = useCallback(() => {
    setActiveDistrictId(null);
    if (user?.id) {
      setCameraFlyRequest({
        target: [starterPlot.centerX, 0, starterPlot.centerZ],
        zoom: 22,
        duration: 0.9,
        nonce: Date.now() + Math.random(),
      });
      return;
    }
    setCameraFlyRequest({
      target: [0, 0, 2],
      zoom: 17.5,
      duration: 0.9,
      nonce: Date.now() + Math.random(),
    });
  }, [user?.id, starterPlot.centerX, starterPlot.centerZ]);

  const flyToConstructionQuarter = useCallback(() => {
    setRoute('/');
    if (user?.id) {
      setCameraFlyRequest({
        target: [starterPlot.centerX, 0, starterPlot.centerZ],
        zoom: 24,
        duration: 0.9,
        nonce: Date.now() + Math.random(),
      });
      return;
    }
    setActiveDistrictId('dream-district');
    setCameraFlyRequest({
      target: [26, 0, 20],
      zoom: 28,
      duration: 0.9,
      nonce: Date.now() + Math.random(),
    });
  }, [user?.id, starterPlot.centerX, starterPlot.centerZ]);

  const flyToDistrict = useCallback(
    (districtId: DistrictId) => {
      if (user?.id) {
        setRoute('/');
        setActiveDistrictId(districtId);
        setCameraFlyRequest({
          target: [starterPlot.centerX, 0, starterPlot.centerZ],
          zoom: 23,
          duration: 0.9,
          nonce: Date.now() + Math.random(),
        });
        return;
      }
      const fp = DISTRICT_FOOTPRINTS[districtId];
      if (!fp) return;
      setRoute('/');
      setActiveDistrictId(districtId);
      setCameraFlyRequest({
        target: [fp.centerX, 0, fp.centerZ],
        zoom: districtId === 'grove' ? 32 : 27,
        duration: 0.9,
        nonce: Date.now() + Math.random(),
      });
    },
    [user?.id, starterPlot.centerX, starterPlot.centerZ]
  );

  const selectBuildingByMemoryId = useCallback(
    (
      memoryId: string | null,
      options?: { syncUrl?: boolean; echoBanner?: boolean }
    ) => {
      const shouldSync = options?.syncUrl ?? true;

      if (!memoryId) {
        const previousDistrict = selectedBuilding?.districtId ?? activeDistrictId;
        setSelectedMemoryId(null);
        setJustBuiltMemoryId(null);
        setEchoBannerVisible(false);
        setEchoNotice(null);
        setConnectedMemories([]);
        if (shouldSync) {
          syncUrl(route, null, searchFilters, timeTravelLayerOn, timeTravelRange);
        }
        if (user?.id) {
          setCameraFlyRequest({
            target: [starterPlot.centerX, 0, starterPlot.centerZ],
            zoom: 22,
            duration: 0.85,
            nonce: Date.now() + Math.random(),
          });
        } else if (previousDistrict) {
          const fp = DISTRICT_FOOTPRINTS[previousDistrict];
          setCameraFlyRequest({
            target: [fp.centerX, 0, fp.centerZ],
            zoom: 24,
            duration: 0.85,
            nonce: Date.now() + Math.random(),
          });
        } else {
          flyToOverview();
        }
        return;
      }

      setSelectedMemoryId(memoryId);
      trackCityEvent('opened_memory', {
        districtId: buildings.find((b) => b.memoryId === memoryId)?.districtId ?? 'unknown',
      });
      if (!options?.echoBanner) {
        setEchoBannerVisible(false);
        setEchoNotice(null);
      }
      if (shouldSync) {
        syncUrl(route, memoryId, searchFilters, timeTravelLayerOn, timeTravelRange);
      }

      const targetBuilding = buildings.find((b) => b.memoryId === memoryId);
      if (targetBuilding) {
        setActiveDistrictId(targetBuilding.districtId);
        setCameraFlyRequest({
          target: [targetBuilding.posX, 0.7, targetBuilding.posZ],
          zoom: 35,
          duration: 0.9,
          nonce: Date.now() + Math.random(),
        });
      } else {
        const elemRec = getElementMemoryRecord(memoryId);
        if (elemRec) {
          setActiveDistrictId(elemRec.districtId);
          setCameraFlyRequest({
            target: [elemRec.posX, 0.7, elemRec.posZ],
            zoom: 34,
            duration: 0.9,
            nonce: Date.now() + Math.random(),
          });
        }
      }

      if (constellationLayerOn) {
        fetchConnectedMemories(memoryId, buildings).then(setConnectedMemories);
      }
    },
    [
      buildings,
      selectedBuilding?.districtId,
      activeDistrictId,
      flyToOverview,
      route,
      searchFilters,
      timeTravelLayerOn,
      timeTravelRange,
      syncUrl,
      constellationLayerOn,
      user?.id,
      starterPlot.centerX,
      starterPlot.centerZ,
    ]
  );

  // Refresh connected stories when layer toggles while memory is open
  useEffect(() => {
    if (!selectedMemoryId || !constellationLayerOn) {
      setConnectedMemories([]);
      return;
    }
    fetchConnectedMemories(selectedMemoryId, buildings).then(setConnectedMemories);
  }, [selectedMemoryId, constellationLayerOn, buildings]);

  const updateSearchFilters = useCallback(
    (patch: Partial<SearchFilters>) => {
      setSearchFilters((prev) => {
        const next = { ...prev, ...patch };
        syncUrl(route, selectedMemoryId, next, timeTravelLayerOn, timeTravelRange);
        return next;
      });
    },
    [route, selectedMemoryId, timeTravelLayerOn, timeTravelRange, syncUrl]
  );

  const resetSearchFilters = useCallback(() => {
    setSearchFilters(DEFAULT_SEARCH_FILTERS);
    syncUrl(route, selectedMemoryId, DEFAULT_SEARCH_FILTERS, timeTravelLayerOn, timeTravelRange);
  }, [route, selectedMemoryId, timeTravelLayerOn, timeTravelRange, syncUrl]);

  const flyToRandomMemory = useCallback(() => {
    const publicApproved = buildings.filter(
      (b) => b.privacy !== 'private' && (b.status ?? 'approved') === 'approved'
    );
    if (publicApproved.length === 0) return;
    const pool = publicApproved.filter((b) => b.memoryId !== selectedMemoryId);
    const chosen = (pool.length > 0 ? pool : publicApproved)[
      Math.floor(Math.random() * (pool.length > 0 ? pool.length : publicApproved.length))
    ];
    setRoute('/');
    setDiscoverOpen(false);
    selectBuildingByMemoryId(chosen.memoryId);
  }, [buildings, selectedMemoryId, selectBuildingByMemoryId]);

  const triggerEcho = useCallback(
    async (sourceId: string) => {
      setEchoNotice(null);
      try {
        const echo = await fetchEchoMemory(sourceId, echoSessionSeen, buildings, user?.id ?? null);
        if (!echo) {
          setEchoNotice("No echo yet. Your story might become someone's first.");
          return;
        }
        setEchoSessionSeen((prev) => [...prev, sourceId, echo.memoryId]);
        setEchoBackId((prev) => prev ?? sourceId);
        setEchoBannerVisible(true);
        selectBuildingByMemoryId(echo.memoryId, { echoBanner: true });
      } catch (err) {
        setEchoNotice(err instanceof Error ? err.message : 'Take a quiet breath between echoes.');
      }
    },
    [echoSessionSeen, buildings, user?.id, selectBuildingByMemoryId]
  );

  const returnFromEcho = useCallback(() => {
    if (!echoBackId) return;
    const target = echoBackId;
    setEchoBackId(null);
    setEchoBannerVisible(false);
    selectBuildingByMemoryId(target);
  }, [echoBackId, selectBuildingByMemoryId]);

  const toggleSaveMutateRef = useRef(toggleSaveMutation.mutate);
  toggleSaveMutateRef.current = toggleSaveMutation.mutate;

  const resumePendingIntent = useCallback((activeUser: AuthUser) => {
    const intent = loadPendingIntent();
    if (!intent) return;
    savePendingIntent(null);
    if (intent.type === 'create') {
      setEnteredCity(true);
      setSelectedMemoryId(null);
      setCreateWizardOpen(true);
    } else if (intent.type === 'save') {
      setEnteredCity(true);
      setSelectedMemoryId(intent.memoryId);
      toggleSaveMutateRef.current({ memoryId: intent.memoryId, currentlySaved: false });
    } else if (intent.type === 'report' || intent.type === 'photo') {
      setEnteredCity(true);
      setSelectedMemoryId(intent.memoryId);
    }
    void activeUser;
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const sessionUser = await getCurrentSessionUser();
        if (mounted) {
          setUser(sessionUser);
          if (sessionUser) {
            if (consumeOAuthRedirectPending() || hadAuthCallbackRef.current) {
              setEnteredCity(true);
              clearAuthCallbackFromUrl();
            }
            resumePendingIntent(sessionUser);
          }
        }
      } finally {
        if (mounted) setIsAuthLoading(false);
      }
    })();

    if (isSupabaseConfigured && supabase) {
      // Keep the onAuthStateChange callback synchronous (no awaited getSession / Postgres calls inside GoTrue's lock)
      const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
        if (!mounted) return;
        if (session?.user) {
          const immediateUser = buildSessionAuthUser(session.user);
          if (!immediateUser) {
            setUser(null);
            return;
          }
          setUser((prev) => (prev?.id === immediateUser.id ? prev : immediateUser));
          setAuthError(null);
          if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
            if (consumeOAuthRedirectPending() || hadAuthCallbackRef.current) {
              setEnteredCity(true);
              clearAuthCallbackFromUrl();
            }
            if (!immediateUser.needsDisplayNamePrompt) {
              setAuthModalOpen(false);
              resumePendingIntent(immediateUser);
            }
            if (event === 'SIGNED_IN') {
              void queryClient.invalidateQueries({ queryKey: ['city'] });
            }
          }
          const authUserSnapshot = session.user;
          window.setTimeout(() => {
            if (!mounted) return;
            void hydrateSessionUser(authUserSnapshot).then((freshUser) => {
              if (!mounted) return;
              if (!freshUser) {
                setUser(null);
                return;
              }
              setUser(freshUser);
              if (!freshUser.needsDisplayNamePrompt) {
                setAuthModalOpen(false);
                resumePendingIntent(freshUser);
              }
            });
          }, 0);
        } else if (event === 'SIGNED_OUT') {
          setUser(null);
        }
      });
      return () => {
        mounted = false;
        sub.subscription.unsubscribe();
      };
    }

    return () => {
      mounted = false;
    };
  }, [resumePendingIntent, queryClient]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const openAuthModal = useCallback((intent?: PendingAuthIntent) => {
    setAuthError(null);
    if (intent) savePendingIntent(intent);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthError(null);
    setAuthModalOpen(false);
  }, []);

  const completeAuthSignIn = useCallback(
    async (signedInUser?: AuthUser) => {
      const activeUser = signedInUser ?? (await getCurrentSessionUser());
      setUser(activeUser);
      await queryClient.invalidateQueries({ queryKey: ['city'] });
      if (activeUser && !activeUser.needsDisplayNamePrompt) {
        setAuthModalOpen(false);
        resumePendingIntent(activeUser);
      }
    },
    [queryClient, resumePendingIntent]
  );

  const updateDisplayName = useCallback(
    async (name: string) => {
      if (!user) return;
      const updated = await updateProfileDisplayName(user.id, name);
      if (updated) {
        setUser(updated);
        setAuthModalOpen(false);
        resumePendingIntent(updated);
      }
    },
    [user, resumePendingIntent]
  );

  const signOut = useCallback(async () => {
    if (riseTimerRef.current !== null) {
      window.clearTimeout(riseTimerRef.current);
      riseTimerRef.current = null;
    }
    setRisingBuilding(null);
    await signOutSession();
    setUser(null);
    setSelectedMemoryId(null);
    setJustBuiltMemoryId(null);
    setCreateWizardOpen(false);
    savePendingIntent(null);
    await queryClient.invalidateQueries({ queryKey: ['city'] });
  }, [queryClient]);

  const openCreateWizard = useCallback(() => {
    if (!user) {
      openAuthModal({ type: 'create' });
      return;
    }
    setSelectedMemoryId(null);
    if (!webglFallbackReason) {
      setListViewOpen(false);
    }
    setDiscoverOpen(false);
    setRoute('/');
    setCreateWizardOpen(true);
  }, [user, openAuthModal, webglFallbackReason]);

  const closeCreateWizard = useCallback(() => {
    setCreateWizardOpen(false);
    focusCanvas();
  }, [focusCanvas]);

  const invalidateCityData = useCallback(
    async (memoryId?: string) => {
      await queryClient.invalidateQueries({ queryKey: ['city'] });
      if (memoryId) {
        await queryClient.invalidateQueries({
          queryKey: cityQueryKeys.memory(memoryId, user?.id ?? null),
        });
      }
    },
    [queryClient, user?.id]
  );

  const finishRiseSequence = useCallback(
    (building: CityBuilding) => {
      if (riseTimerRef.current !== null) {
        window.clearTimeout(riseTimerRef.current);
        riseTimerRef.current = null;
      }
      setRisingBuilding(null);
      setJustBuiltMemoryId(building.memoryId);
      setSelectedMemoryId(building.memoryId);
      syncUrl('/', building.memoryId, searchFilters, timeTravelLayerOn, timeTravelRange);
    },
    [searchFilters, timeTravelLayerOn, timeTravelRange, syncUrl]
  );

  const beginBuildingRise = useCallback(
    (created: CreateMemoryResult, targetPlotId?: string) => {
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      setCreateWizardOpen(false);
      setEnteredCity(true);
      setRoute('/');
      setActiveDistrictId(created.building.districtId);

      let placedBuilding = created.building;
      if (user?.id) {
        const anchors = getPersonalPlotAnchors(starterPlot, customPlots);
        const chosenPlot =
          (targetPlotId && anchors.find((a) => a.id === targetPlotId)) || anchors[0];
        if (chosenPlot) {
          const existingCount = rawBuildings.length;
          const angle = (existingCount * 2.39996) % (Math.PI * 2);
          const dist = Math.min(Math.max(1.4, chosenPlot.radius - 1.9), 2.0 + (existingCount % 4) * 1.4);
          const px = Number((chosenPlot.centerX + Math.cos(angle) * dist).toFixed(2));
          const pz = Number((chosenPlot.centerZ + Math.sin(angle) * dist).toFixed(2));
          placedBuilding = { ...created.building, posX: px, posZ: pz };
          setBuildingPositions((prev) => ({
            ...prev,
            [created.building.memoryId]: { x: px, z: pz },
          }));
        }
      }

      queryClient.setQueryData<CityBuilding[]>(
        cityQueryKeys.buildings(user?.id ?? null),
        (prev) => {
          const base = prev ?? [];
          if (base.some((b) => b.id === placedBuilding.id)) return base;
          return [...base, placedBuilding];
        }
      );
      queryClient.setQueryData(
        cityQueryKeys.memory(created.memory.id, user?.id ?? null),
        created.memory
      );

      setRisingBuilding(placedBuilding);
      setCameraFlyRequest({
        target: [placedBuilding.posX, 0.7, placedBuilding.posZ],
        zoom: 35,
        duration: prefersReduced ? 0.25 : 1.15,
        nonce: Date.now() + Math.random(),
      });

      const sequenceMs = prefersReduced ? 700 : 4300;
      if (riseTimerRef.current !== null) window.clearTimeout(riseTimerRef.current);
      riseTimerRef.current = window.setTimeout(() => {
        finishRiseSequence(placedBuilding);
      }, sequenceMs);
    },
    [queryClient, user?.id, starterPlot, customPlots, rawBuildings.length, finishRiseSequence]
  );

  const skipBuildingRise = useCallback(() => {
    if (risingBuilding) finishRiseSequence(risingBuilding);
  }, [risingBuilding, finishRiseSequence]);

  const clearJustBuilt = useCallback(() => setJustBuiltMemoryId(null), []);

  const toggleSaveForMemory = useCallback(
    (memoryId: string) => {
      if (!user) {
        openAuthModal({ type: 'save', memoryId });
        return;
      }
      const currentlySaved = savedIds.includes(memoryId);
      toggleSaveMutation.mutate({ memoryId, currentlySaved });
    },
    [user, openAuthModal, savedIds, toggleSaveMutation]
  );

  useEffect(() => {
    if (deepLinkedOnceRef.current || !selectedMemoryId || buildings.length === 0) return;
    const match = buildings.find((b) => b.memoryId === selectedMemoryId);
    if (match) {
      deepLinkedOnceRef.current = true;
      setEnteredCity(true);
      setActiveDistrictId(match.districtId);
      setCameraFlyRequest({
        target: [match.posX, 0.7, match.posZ],
        zoom: 35,
        duration: 0.9,
        nonce: Date.now() + Math.random(),
      });
    }
  }, [selectedMemoryId, buildings]);

  // Clear any leftover seeded demo selection when viewing a personal user world.
  useEffect(() => {
    if (!user?.id || buildingsQuery.isPending || !selectedMemoryId) return;
    if (SEED_DATASET.memoriesById[selectedMemoryId]) {
      setSelectedMemoryId(null);
    }
  }, [user?.id, buildingsQuery.isPending, selectedMemoryId]);

  // Browser back/forward sync
  useEffect(() => {
    const onPopState = () => {
      const next = readInitialUrlState();
      setRoute(next.route);
      setSearchFilters(next.filters);
      selectBuildingByMemoryId(next.memoryId, { syncUrl: false });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [selectBuildingByMemoryId]);

  useEffect(() => {
    void ambientAudio.init();
    return () => {
      if (riseTimerRef.current !== null) window.clearTimeout(riseTimerRef.current);
      ambientAudio.stop();
    };
  }, []);

  const activateWebGLFallback = useCallback((reason: string) => {
    setWebglFallbackReason((prev) => prev ?? reason);
    setListViewOpen(true);
    trackCityEvent('fallback_list_view');
  }, []);

  const enterCity = useCallback(() => {
    setEnteredCity(true);
    flyToOverview();
    trackCityEvent('entered_city');
  }, [flyToOverview]);

  const toggleSound = useCallback(() => {
    ambientAudio.toggle();
  }, []);
  const uploadMusicSongs = useCallback((files: FileList | File[]) => ambientAudio.uploadSongs(files), []);
  const selectMusicTrack = useCallback((id: string) => ambientAudio.selectTrack(id, true), []);
  const nextMusicTrack = useCallback(() => ambientAudio.nextTrack(), []);
  const removeMusicTrack = useCallback((id: string) => ambientAudio.removeTrack(id), []);
  const setMusicVolume = useCallback((volume: number) => ambientAudio.setVolume(volume), []);
  const reportLowFpsFallback = useCallback(() => setAutoLowFpsDisabled(true), []);

  const retryLoadCity = useCallback(() => {
    districtsQuery.refetch();
    buildingsQuery.refetch();
  }, [districtsQuery, buildingsQuery]);

  const value: CityContextValue = {
    route,
    navigate,
    enteredCity,
    enterCity,
    user,
    isAuthLoading,
    isNewUserOnboarding,
    dismissNewUserOnboarding,
    authModalOpen,
    authError,
    clearAuthError,
    openAuthModal,
    closeAuthModal,
    completeAuthSignIn,
    updateDisplayName,
    signOut,
    unreadNotificationCount,
    createWizardOpen,
    openCreateWizard,
    closeCreateWizard,
    risingBuilding,
    beginBuildingRise,
    skipBuildingRise,
    justBuiltMemoryId,
    clearJustBuilt,
    districts,
    buildings,
    landmarks,
    isLoadingCity: districtsQuery.isPending || buildingsQuery.isPending,
    isCityError: districtsQuery.isError || buildingsQuery.isError,
    retryLoadCity,
    invalidateCityData,
    searchFilters,
    updateSearchFilters,
    resetSearchFilters,
    hasActiveSearchOrFilter,
    matchedMemoryIds,
    discoverOpen,
    setDiscoverOpen,
    flyToRandomMemory,
    savedIds,
    toggleSaveForMemory,
    selectedMemoryId,
    selectedBuilding,
    selectBuildingByMemoryId,
    constellationLayerOn,
    setConstellationLayerOn,
    wholeConstellationOn,
    setWholeConstellationOn,
    connectedMemories,
    echoBannerVisible,
    echoBackId,
    echoNotice,
    triggerEcho,
    returnFromEcho,
    timeTravelLayerOn,
    setTimeTravelLayerOn,
    dataYearBounds,
    timeTravelRange,
    setTimeTravelRange,
    timeTravelPlaying,
    setTimeTravelPlaying,
    weatherLayerOn,
    setWeatherLayerOn,
    calmMode,
    setCalmMode,
    autoLowFpsDisabled,
    reportLowFpsFallback,
    computedWeather,
    festivalLightsActive,
    setFestivalLightsActive,
    recapSeasonActive,
    recapInitialYear,
    treeWalking,
    setTreeWalking,
    treeListModalOpen,
    setTreeListModalOpen,
    hoveredBuildingId,
    setHoveredBuildingId,
    hoveredBuilding,
    activeDistrictId,
    flyToDistrict,
    flyToConstructionQuarter,
    flyToOverview,
    cameraFlyRequest,
    listViewOpen,
    setListViewOpen,
    webglFallbackReason,
    activateWebGLFallback,
    soundEnabled,
    toggleSound,
    musicTracks: musicState.tracks,
    activeMusicTrackId: musicState.activeTrackId,
    musicVolume: musicState.volume,
    musicError: musicState.error,
    uploadMusicSongs,
    selectMusicTrack,
    nextMusicTrack,
    removeMusicTrack,
    setMusicVolume,
    themeMode,
    themePreference,
    setThemePreference,
    toggleThemeMode,
    elementLights,
    lightSwitchMode,
    toggleLightSwitchMode,
    toggleElementLight,
    setElementLight,
    setAllElementLights,
    starterPlot,
    customPlots,
    customBridges,
    worldElements,
    buildingPositions,
    sceneTransforms,
    plotsModalOpen,
    setPlotsModalOpen,
    customizerOpen,
    setCustomizerOpen,
    customizeMode,
    setCustomizeMode,
    selectedWorldItem,
    setSelectedWorldItem,
    isDraggingWorldItem,
    setIsDraggingWorldItem,
    renameStarterPlot,
    createCustomPlot,
    removeCustomPlot,
    connectPlotsWithBridge,
    removeCustomBridge,
    flyToPlot,
    addWorldElement,
    moveWorldItem,
    updateSceneTransform,
    resetSceneTransform,
    updateWorldElement,
    removeWorldElement,
    clearWholePlot,
    canvasWrapperRef,
    focusCanvas,
  };

  return <CityContext.Provider value={value}>{children}</CityContext.Provider>;
};

export function useCity(): CityContextValue {
  const ctx = useContext(CityContext);
  if (!ctx) throw new Error('useCity must be used within CityProvider');
  return ctx;
}
