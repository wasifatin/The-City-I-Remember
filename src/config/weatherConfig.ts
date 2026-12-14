export type WeatherCategory =
  | 'happiness'
  | 'nostalgia'
  | 'sadness'
  | 'hope'
  | 'peace'
  | 'mixed';

export interface WeatherAtmospherePreset {
  id: WeatherCategory;
  label: string;
  poeticLine: string;
  bgColor: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  ambientColor: string;
  ambientIntensity: number;
  keyLightColor: string;
  keyLightIntensity: number;
  particleKind: 'fireflies' | 'dust' | 'rain' | 'stars';
  accentSwatch: string;
}

/**
 * Tunable artistic atmosphere mapping for Memory Weather System.
 * Strictly an artistic visualization, never a psychological assessment.
 */
export const WEATHER_PRESETS: Record<WeatherCategory, WeatherAtmospherePreset> = {
  happiness: {
    id: 'happiness',
    label: 'joyful & bright',
    poeticLine: 'Tonight the city feels warm and unhurried.',
    bgColor: '#162430',
    fogColor: '#21313D',
    fogNear: 54,
    fogFar: 138,
    ambientColor: '#F1DCAA',
    ambientIntensity: 0.78,
    keyLightColor: '#F7D88A',
    keyLightIntensity: 1.45,
    particleKind: 'fireflies',
    accentSwatch: '#F4C86A',
  },
  nostalgia: {
    id: 'nostalgia',
    label: 'nostalgic',
    poeticLine: 'Tonight the city feels nostalgic.',
    bgColor: '#131C26',
    fogColor: '#1B2530',
    fogNear: 48,
    fogFar: 128,
    ambientColor: '#D6B574',
    ambientIntensity: 0.64,
    keyLightColor: '#E5BC7C',
    keyLightIntensity: 1.25,
    particleKind: 'dust',
    accentSwatch: '#D6B574',
  },
  sadness: {
    id: 'sadness',
    label: 'tender & rainy',
    poeticLine: 'Tonight the city holds soft rain and quiet remembrance.',
    bgColor: '#0D141C',
    fogColor: '#121C27',
    fogNear: 36,
    fogFar: 102,
    ambientColor: '#849BAA',
    ambientIntensity: 0.52,
    keyLightColor: '#9BB4C4',
    keyLightIntensity: 0.88,
    particleKind: 'rain',
    accentSwatch: '#849BAA',
  },
  hope: {
    id: 'hope',
    label: 'hopeful',
    poeticLine: 'Tonight the horizon leans gently toward dawn.',
    bgColor: '#181E2B',
    fogColor: '#242738',
    fogNear: 50,
    fogFar: 132,
    ambientColor: '#E8B6A4',
    ambientIntensity: 0.68,
    keyLightColor: '#F0B69C',
    keyLightIntensity: 1.28,
    particleKind: 'fireflies',
    accentSwatch: '#E89D8B',
  },
  peace: {
    id: 'peace',
    label: 'still & peaceful',
    poeticLine: 'Tonight the water lies clear beneath quiet stars.',
    bgColor: '#101820',
    fogColor: '#141E28',
    fogNear: 52,
    fogFar: 136,
    ambientColor: '#AAC5BA',
    ambientIntensity: 0.62,
    keyLightColor: '#CFE1D6',
    keyLightIntensity: 1.15,
    particleKind: 'stars',
    accentSwatch: '#9BBAA8',
  },
  mixed: {
    id: 'mixed',
    label: 'bittersweet',
    poeticLine: 'Tonight the city shifts softly between ember light and mist.',
    bgColor: '#131825',
    fogColor: '#1B2130',
    fogNear: 46,
    fogFar: 122,
    ambientColor: '#B5A8CF',
    ambientIntensity: 0.6,
    keyLightColor: '#DFC49B',
    keyLightIntensity: 1.14,
    particleKind: 'dust',
    accentSwatch: '#A99CC7',
  },
};

/**
 * Maps any fine-grained emotion tag onto a WeatherCategory.
 */
export function normalizeEmotionToWeather(tag: string): WeatherCategory {
  const lower = tag.toLowerCase();
  if (['joy', 'happiness', 'warmth', 'pride', 'love'].includes(lower)) return 'happiness';
  if (['nostalgia', 'tenderness', 'childhood', 'family'].includes(lower)) return 'nostalgia';
  if (['sadness', 'loss'].includes(lower)) return 'sadness';
  if (['hope', 'courage', 'wonder'].includes(lower)) return 'hope';
  if (['peace', 'gratitude'].includes(lower)) return 'peace';
  return 'mixed';
}

export interface ComputedWeatherState {
  dominant: WeatherCategory;
  preset: WeatherAtmospherePreset;
  topProportions: { label: string; category: WeatherCategory; share: number; color: string }[];
}

export function computeCityWeather(tagsPerMemory: string[][]): ComputedWeatherState {
  const counts: Record<WeatherCategory, number> = {
    happiness: 0,
    nostalgia: 0,
    sadness: 0,
    hope: 0,
    peace: 0,
    mixed: 0,
  };

  let total = 0;
  for (const tags of tagsPerMemory) {
    for (const tag of tags) {
      const w = normalizeEmotionToWeather(tag);
      counts[w] += 1;
      total += 1;
    }
  }

  if (total === 0) {
    return {
      dominant: 'nostalgia',
      preset: WEATHER_PRESETS.nostalgia,
      topProportions: [
        {
          label: 'Nostalgia',
          category: 'nostalgia',
          share: 100,
          color: WEATHER_PRESETS.nostalgia.accentSwatch,
        },
      ],
    };
  }

  const ranked = (Object.keys(counts) as WeatherCategory[])
    .filter((k) => counts[k] > 0)
    .sort((a, b) => counts[b] - counts[a]);

  const dominant =
    ranked.length > 1 && counts[ranked[0]] - counts[ranked[1]] <= 1 ? 'mixed' : ranked[0];

  const topProportions = ranked.slice(0, 3).map((cat) => ({
    label: cat === 'mixed' ? 'Mixed' : cat.charAt(0).toUpperCase() + cat.slice(1),
    category: cat,
    share: Math.round((counts[cat] / total) * 100),
    color: WEATHER_PRESETS[cat].accentSwatch,
  }));

  return {
    dominant,
    preset: WEATHER_PRESETS[dominant],
    topProportions,
  };
}
