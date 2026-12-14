import { useSyncExternalStore } from 'react';
import type { CityBuilding } from '@/lib/api/types';

interface FutureFxState {
  neon: boolean;
  tour: boolean;
  guide: boolean;
  pets: number;
  lastPet: { text: string; nonce: number } | null;
}

const NEON_KEY = 'city_neon_fx';

function initialNeon(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const saved = window.localStorage.getItem(NEON_KEY);
    if (saved !== null) return saved === '1';
  } catch {
    /* storage unavailable */
  }
  const mobile = window.matchMedia?.('(max-width: 767px)').matches ?? false;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  return !mobile && !reduced;
}

const PETS_KEY = 'city_pet_count';
function initialPets(): number {
  try {
    return Number(window.localStorage.getItem(PETS_KEY)) || 0;
  } catch {
    return 0;
  }
}

let state: FutureFxState = {
  neon: initialNeon(),
  tour: false,
  guide: false,
  pets: initialPets(),
  lastPet: null,
};
const listeners = new Set<() => void>();

function commit(next: FutureFxState) {
  state = next;
  listeners.forEach((l) => l());
}

export const futureFx = {
  get: (): FutureFxState => state,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  setNeon(neon: boolean) {
    try {
      window.localStorage.setItem(NEON_KEY, neon ? '1' : '0');
    } catch {
      /* ignore */
    }
    commit({ ...state, neon });
  },
  setTour(tour: boolean) {
    commit({ ...state, tour });
  },
  setGuide(guide: boolean) {
    commit({ ...state, guide });
  },
  registerPet(name: string, species: string) {
    const pets = state.pets + 1;
    try {
      window.localStorage.setItem(PETS_KEY, String(pets));
    } catch {
      /* ignore */
    }
    commit({
      ...state,
      pets,
      lastPet: {
        text:
          species === 'pigeon'
            ? `The pigeons flutter off in a circle. Pets given: ${pets}`
            : `You petted ${name} the ${species}. Pets given: ${pets}`,
        nonce: Date.now(),
      },
    });
  },
};

export function useFutureFx(): FutureFxState {
  return useSyncExternalStore(futureFx.subscribe, futureFx.get, futureFx.get);
}

/** Public, finished memories only (never private, pending or unfinished sites). */
export function publicMemoryBuildings(buildings: CityBuilding[]): CityBuilding[] {
  return buildings.filter(
    (b) =>
      b.privacy !== 'private' &&
      (b.status === undefined || b.status === 'approved') &&
      b.kind !== 'unfinished'
  );
}

/** Deterministic "Memory of the Day": same pick for everyone on a given UTC date. */
export function pickMemoryOfTheDay(
  buildings: CityBuilding[],
  date: Date = new Date()
): CityBuilding | null {
  const pool = publicMemoryBuildings(buildings).sort((a, b) => a.id.localeCompare(b.id));
  if (pool.length === 0) return null;
  const dayNumber = Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86400000);
  return pool[dayNumber % pool.length];
}
