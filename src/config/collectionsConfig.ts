import type { CollectionInfo } from '@/lib/api/types';

/**
 * Starter curated collections mapped to the 40 seeded stories.
 */
export const STARTER_COLLECTIONS: CollectionInfo[] = [
  {
    id: 'first-days',
    title: 'First days',
    description: 'Thresholds crossed for the first time—schools, homes, new rooms.',
    memoryIds: [
      '00000000-0000-4000-8000-000000000106',
      '00000000-0000-4000-8000-000000000203',
      '00000000-0000-4000-8000-000000000303',
      '00000000-0000-4000-8000-000000000307',
      '00000000-0000-4000-8000-000000000502',
    ],
  },
  {
    id: 'goodbyes',
    title: 'Goodbyes',
    description: 'Platforms, parting seasons, and what stayed luminous afterward.',
    memoryIds: [
      '00000000-0000-4000-8000-000000000301',
      '00000000-0000-4000-8000-000000000401',
      '00000000-0000-4000-8000-000000000402',
      '00000000-0000-4000-8000-000000000403',
      '00000000-0000-4000-8000-000000000406',
    ],
  },
  {
    id: 'small-joys',
    title: 'Small joys',
    description: 'Chalk driveways, warm mugs, fireflies, and unhurried Sundays.',
    memoryIds: [
      '00000000-0000-4000-8000-000000000101',
      '00000000-0000-4000-8000-000000000102',
      '00000000-0000-4000-8000-000000000104',
      '00000000-0000-4000-8000-000000000205',
      '00000000-0000-4000-8000-000000000604',
    ],
  },
  {
    id: 'things-unsaid',
    title: "Things I wish I'd said",
    description: 'Quiet letters, belated apologies, and unspoken gratitude.',
    memoryIds: [
      '00000000-0000-4000-8000-000000000202',
      '00000000-0000-4000-8000-000000000206',
      '00000000-0000-4000-8000-000000000305',
      '00000000-0000-4000-8000-000000000602',
      '00000000-0000-4000-8000-000000000603',
    ],
  },
];

export const REJECT_REASON_PRESETS = [
  { id: 'spam', label: 'Spam or commercial promotion' },
  { id: 'harassment', label: 'Hate or harassment' },
  { id: 'personal_info', label: 'Personal identifying information' },
  { id: 'sexual_content', label: 'Sexual content' },
  { id: 'graphic_violence', label: 'Graphic violence' },
  { id: 'other', label: 'Other community care concern' },
] as const;

export const CARE_KEYWORDS = [
  'want to disappear',
  'end my life',
  'not be here anymore',
  'no reason to stay',
  'self-harm',
  'hurt myself',
];

/**
 * Configurable support resources shown gently when crisis care is flagged.
 * Replace with region-accurate lines before public launch.
 */
export const CARE_HELPLINES = [
  {
    region: 'International',
    name: 'Find A Helpline',
    contact: 'https://findahelpline.com',
  },
  {
    region: 'United States & Canada',
    name: '988 Suicide & Crisis Lifeline',
    contact: 'Call or text 988 (24/7, free & confidential)',
  },
  {
    region: 'United Kingdom',
    name: 'Samaritans',
    contact: 'Call 116 123 (24/7)',
  },
  {
    region: 'Crisis Text Line',
    name: 'Text support',
    contact: 'Text HOME to 741741 (US/CA) or 85258 (UK)',
  },
];

export function detectCrisisSignals(text: string): boolean {
  const lower = text.toLowerCase();
  return CARE_KEYWORDS.some((kw) => lower.includes(kw));
}
