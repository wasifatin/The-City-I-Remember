import type { BuildingType, DistrictId, MemoryCategory } from '@/lib/api/types';

export interface CategoryMeta {
  id: MemoryCategory;
  label: string;
  hint: string;
  suggestedDistrict: DistrictId;
  suggestedBuilding: BuildingType;
  quietDistrictNote: string;
}

export const CATEGORY_META: CategoryMeta[] = [
  {
    id: 'childhood',
    label: 'Childhood',
    hint: 'Early summers, porches, small wonders',
    suggestedDistrict: 'childhood-lane',
    suggestedBuilding: 'house',
    quietDistrictNote: 'This often lives in Childhood Lane',
  },
  {
    id: 'friendship',
    label: 'Friendship',
    hint: 'Shared tables, late walks, loyalty',
    suggestedDistrict: 'garden-of-bonds',
    suggestedBuilding: 'cafe',
    quietDistrictNote: 'This often lives in The Garden of Bonds',
  },
  {
    id: 'family',
    label: 'Family',
    hint: 'Kitchen windows, gatherings, roots',
    suggestedDistrict: 'garden-of-bonds',
    suggestedBuilding: 'house',
    quietDistrictNote: 'This often lives in The Garden of Bonds',
  },
  {
    id: 'love',
    label: 'Love',
    hint: 'Tenderness, patience, quiet devotion',
    suggestedDistrict: 'garden-of-bonds',
    suggestedBuilding: 'garden',
    quietDistrictNote: 'This often lives in The Garden of Bonds',
  },
  {
    id: 'education',
    label: 'Education',
    hint: 'Libraries, teachers, turning points',
    suggestedDistrict: 'learning-quarter',
    suggestedBuilding: 'school',
    quietDistrictNote: 'This often lives in The Learning Quarter',
  },
  {
    id: 'travel',
    label: 'Travel',
    hint: 'Trains, strange horizons, returning home',
    suggestedDistrict: 'forgotten-station',
    suggestedBuilding: 'station',
    quietDistrictNote: 'This often lives near The Forgotten Station',
  },
  {
    id: 'achievement',
    label: 'Achievement',
    hint: 'Hard promises kept, milestones',
    suggestedDistrict: 'dream-district',
    suggestedBuilding: 'observatory',
    quietDistrictNote: 'This often lives in The Dream District',
  },
  {
    id: 'loss',
    label: 'Loss',
    hint: 'Goodbyes, absence, remembrance',
    suggestedDistrict: 'forgotten-station',
    suggestedBuilding: 'lighthouse',
    quietDistrictNote: 'This often lives in The Forgotten Station',
  },
  {
    id: 'growth',
    label: 'Personal growth',
    hint: 'Quiet realizations, healing, renewal',
    suggestedDistrict: 'quiet-gardens',
    suggestedBuilding: 'lake',
    quietDistrictNote: 'This often lives in The Quiet Gardens',
  },
  {
    id: 'peaceful_moments',
    label: 'Peaceful Moments',
    hint: 'Still waters, evening tea, quiet gratitude',
    suggestedDistrict: 'quiet-gardens',
    suggestedBuilding: 'lake',
    quietDistrictNote: 'This often lives in The Quiet Gardens',
  },
  {
    id: 'other',
    label: 'Other',
    hint: 'Any moment worth keeping',
    suggestedDistrict: 'quiet-gardens',
    suggestedBuilding: 'monument',
    quietDistrictNote: 'This often lives in The Quiet Gardens',
  },
];

export interface BuildingOptionMeta {
  type: BuildingType;
  label: string;
  meaning: string;
}

export const BUILDING_OPTIONS: BuildingOptionMeta[] = [
  {
    type: 'house',
    label: 'Little House',
    meaning: 'Personal memories & quiet domestic light',
  },
  {
    type: 'garden',
    label: 'Garden',
    meaning: 'Love, warmth, and small everyday happiness',
  },
  {
    type: 'lighthouse',
    label: 'Lighthouse',
    meaning: 'Hope, endurance, and steady remembrance',
  },
  {
    type: 'observatory',
    label: 'Observatory',
    meaning: 'Dreams, curiosity, and quiet ambition',
  },
  {
    type: 'cafe',
    label: 'Café',
    meaning: 'Friendship, late talks, and shared shelter',
  },
  {
    type: 'lantern',
    label: 'Street Lamplight',
    meaning: 'Quiet corner light, rain reflections & goodbyes',
  },
  {
    type: 'fountain',
    label: 'Waterfall Fountain',
    meaning: 'Cascading water, plaza breezes & shared wishes',
  },
  {
    type: 'school',
    label: 'School',
    meaning: 'Veranda classrooms, morning assembly, mentors',
  },
  {
    type: 'college',
    label: 'Heritage College',
    meaning: 'Red-brick Mughal arches, verandas & youth',
  },
  {
    type: 'university',
    label: 'University Hall',
    meaning: 'Curved domes, central library & late-night debates',
  },
  {
    type: 'mosque',
    label: 'Neighborhood Mosque',
    meaning: 'White domes, cool stone courtyard, evening call & peace',
  },
  {
    type: 'playground',
    label: 'Playground & Maidan',
    meaning: 'Open grass, swings, cricket pitches & afternoon laughter',
  },
  {
    type: 'bazaar',
    label: 'Heritage Bazaar & Tea Stall',
    meaning: 'Evening adda, clay tea cups, colorful canopies & stories',
  },
  {
    type: 'shaheed_monument',
    label: 'Cultural Memorial (Shaheed Minar)',
    meaning: 'Tribute pillars, red morning sun, heritage & collective pride',
  },
  {
    type: 'station',
    label: 'Station',
    meaning: 'Goodbyes, departures, and crossroad journeys',
  },
  {
    type: 'monument',
    label: 'Monument',
    meaning: 'Achievements, endurance, and milestones',
  },
  {
    type: 'lake',
    label: 'Lake',
    meaning: 'Peace, stillness, and unhurried gratitude',
  },
];

export const EMOTION_CHIPS = [
  'joy',
  'nostalgia',
  'sadness',
  'hope',
  'peace',
  'gratitude',
  'love',
  'pride',
  'mixed',
] as const;

export const STORY_PROMPTS = [
  'What did the air smell like?',
  'Who was there with you?',
  'What do you wish you could tell them?',
  'What small object from that day do you still picture clearly?',
  'What sound lingered after the moment ended?',
];
