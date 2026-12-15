import { DISTRICT_BY_ID } from '@/config/cityDistricts';
import type { BuildingType, DistrictId, MemoryCategory, MemoryPrivacy } from '@/lib/api/types';

export type AriaActionId =
  | 'open_create'
  | 'fly_childhood'
  | 'fly_bonds'
  | 'open_plots'
  | 'open_tour'
  | 'finish_onboarding';

export interface AriaGuideStep {
  title: string;
  text: string;
  actionLabel?: string;
  actionId?: AriaActionId;
}

export interface AriaWizardGuidance {
  stepTitle: string;
  tip: string;
  readyHint: string;
}

export interface AriaQuestionContext {
  isSignedIn: boolean;
  isNewUserOnboarding: boolean;
  buildingCount: number;
  wizardStep?: number;
}

export interface AriaAnswer {
  answer: string;
  actionLabel?: string;
  actionId?: AriaActionId;
}

export const ARIA_DEMO_FAQ: Array<{ q: string; a: string; actionId?: AriaActionId; actionLabel?: string }> = [
  {
    q: 'How do I start my own blank map?',
    a: 'Sign in with your Gmail using Sign in at the top right. Your account begins with a completely blank map where I guide you step by step.',
  },
  {
    q: 'How do I add a memory?',
    a: 'Press Create Memory at the top. You choose a category, write the story, pick a building and privacy level, then watch it rise onto the map.',
    actionId: 'open_create',
    actionLabel: 'Create a memory',
  },
  {
    q: 'Who can see my story?',
    a: 'You decide every time: Public shares under your display name, Anonymous hides your name, and Private stays visible only inside your account.',
  },
  {
    q: 'What are the glowing columns?',
    a: 'Warm beacons highlight milestone memories across the islands. The taller gold beam marks today’s Memory of the Day.',
  },
  {
    q: 'Can I pet the animals?',
    a: 'Yes! Tap a cat, dog, cow, or goat roaming the districts to pet it, or tap a pigeon to watch the flock take flight.',
  },
];

export const ARIA_BLANK_CITY_FAQ: Array<{
  q: string;
  a: string;
  actionId?: AriaActionId;
  actionLabel?: string;
}> = [
  {
    q: 'Why is my map blank?',
    a: 'Welcome! Signed-in accounts start with a clean personal canvas separate from the public demo showcase so every building you raise belongs strictly to you.',
    actionId: 'open_create',
    actionLabel: 'Build first memory',
  },
  {
    q: 'Will my memories stay saved?',
    a: 'Yes. Everything you create—stories, photos, buildings, and custom plots or bridges—is saved to your Gmail account for whenever you return.',
  },
  {
    q: 'Which district fits my story?',
    a: 'Childhood Lane fits early roots; Garden of Bonds holds friendship and family; Campus of Becoming preserves learning; Twilight Crossings keeps turning points; Dream District holds unfinished wishes; Quiet Gardens shelters peaceful moments.',
  },
  {
    q: 'How do I add islands & bridges?',
    a: 'Open Plots & Bridges from the top bar whenever you want to raise new waterfront plots or link two islands with a bridge.',
    actionId: 'open_plots',
    actionLabel: 'Open Plots & Bridges',
  },
];

export const ARIA_DEMO_STEPS: AriaGuideStep[] = [
  {
    title: 'Welcome, I’m Aria',
    text: 'I’ll show you around the demo overview of The City I Remember. Every building here holds a curated story—and when you sign in with Gmail, you get your own blank city to build.',
  },
  {
    title: 'Move around',
    text: 'Drag to orbit, scroll or pinch to zoom, and tap any building to read its story. Tap open water or press Escape to close the card.',
  },
  {
    title: 'Six districts',
    text: 'Childhood, friendship, learning, transitions, dreams, and quiet moments each have their own island mood.',
    actionLabel: 'Show me one',
    actionId: 'fly_bonds',
  },
  {
    title: 'Build your own world',
    text: 'Sign in with Gmail anytime to start on your own blank map with continuous step-by-step guidance from me.',
    actionLabel: 'Start building',
    actionId: 'open_create',
  },
  {
    title: 'Live weather & memory lines',
    text: 'Weather shifts with the stories below. Open Discover or List View at the top to search every district and city landmark.',
  },
  {
    title: 'Your tools',
    text: 'On the left toolbar: neon glow, Memory of the Day, guided camera tour, and photo snapshot mode.',
    actionLabel: 'Start the tour',
    actionId: 'open_tour',
  },
  {
    title: 'Meet the animals',
    text: 'Cats, dogs, and pigeons wander the paths, and cows and goats graze in Quiet Gardens. Tap one to greet it.',
  },
];

export function getBlankCitySteps(buildingCount: number): AriaGuideStep[] {
  if (buildingCount > 0) {
    return [
      {
        title: 'Your first memory is glowing!',
        text: 'Beautiful work—your story has risen onto your personal map and is saved to your Gmail account for future visits.',
        actionLabel: 'Finish guide',
        actionId: 'finish_onboarding',
      },
      {
        title: 'Keep growing your skyline',
        text: 'Click any of your buildings anytime to add more photographs, open its Memory Tree roots, or edit details. Add another memory when ready.',
        actionLabel: 'Add another memory',
        actionId: 'open_create',
      },
      {
        title: 'Shape islands & pathways',
        text: 'Use Plots & Bridges in the top bar whenever you want to expand with waterfront plots or arched bridges saved to your world.',
        actionLabel: 'Open Plots & Bridges',
        actionId: 'open_plots',
      },
    ];
  }

  return [
    {
      title: 'Welcome to your blank city',
      text: 'Your personal world begins quiet and empty across six islands, ready for your own memories. I will guide you step by step as you build.',
      actionLabel: 'Create first memory',
      actionId: 'open_create',
    },
    {
      title: 'Choose where a chapter lives',
      text: 'Each island holds a mood—from Childhood Lane and Garden of Bonds to Dream District for unfinished hopes. Click any island ring or use the builder next.',
      actionLabel: 'Fly to Childhood Lane',
      actionId: 'fly_childhood',
    },
    {
      title: 'Your history saves to your Gmail',
      text: 'Every story, photo, custom plot, and bridge stays linked to your account. Whenever you return later, your city opens straight to your own saved world.',
      actionLabel: 'Open Plots & Bridges',
      actionId: 'open_plots',
    },
    {
      title: 'Always private & under your control',
      text: 'Signed-in memories stay inside your personal world experience. Ready to raise your very first building? I will keep coaching inside the builder.',
      actionLabel: 'Start building now',
      actionId: 'open_create',
    },
  ];
}

export function getWizardStepGuidance(
  stepIndex: number,
  ctx: {
    category: MemoryCategory;
    districtId: DistrictId;
    buildingType: BuildingType;
    kind: 'memory' | 'unfinished';
    privacy: MemoryPrivacy;
    titleLength: number;
    storyLength: number;
    hasPhoto: boolean;
    confirmedRights: boolean;
  }
): AriaWizardGuidance {
  const districtName = DISTRICT_BY_ID[ctx.districtId]?.name ?? ctx.districtId;

  switch (stepIndex) {
    case 0:
      return {
        stepTitle: 'Step 1 of 8 · Choose Kind & Category',
        tip:
          ctx.kind === 'unfinished'
            ? 'Unfinished Dreams are softly lit scaffolding structures in the Dream District—you can mark them completed whenever life catches up.'
            : `Selecting a category automatically pairs a fitting island (${districtName}) and building style. You can adjust both later.`,
        readyHint: `Current category will guide it toward ${districtName}. Press Next when ready.`,
      };
    case 1:
      return {
        stepTitle: 'Step 2 of 8 · Name Your Memory',
        tip: 'Give this place a short evocative name you will recognize on the skyline—like “Rooftop Monsoon Tea” or “Platform 3 Goodbye”.',
        readyHint:
          ctx.titleLength >= 2
            ? `Great title (${ctx.titleLength}/80 chars). You can proceed to write the story.`
            : 'Type at least 2 characters so we can engrave the building nameplate.',
      };
    case 2:
      return {
        stepTitle: 'Step 3 of 8 · Write the Memory',
        tip: 'Focus on sensory details—what you saw, heard, or felt in that moment. Need inspiration? Try the gentle prompt buttons above or below the box.',
        readyHint:
          ctx.storyLength >= 10
            ? `Looks vivid (${ctx.storyLength} characters written). Continue when you feel ready.`
            : `Write at least ${Math.max(1, 10 - ctx.storyLength)} more characters to unlock the next step.`,
      };
    case 3:
      return {
        stepTitle: 'Step 4 of 8 · Year, Feelings & Milestone',
        tip: 'Set the year between 1950 and today so the Time Travel slider finds it easily, pick up to 4 feeling tags, or check Milestone for a taller golden glow.',
        readyHint: 'Adjust year and emotion tags, then click Next to optionally attach a keepsake photo.',
      };
    case 4:
      return {
        stepTitle: 'Step 5 of 8 · Optional Photograph or Letter',
        tip: 'Attach a photo, drawing, or scanned note if you have one—GPS metadata is stripped before saving. You can also skip this step cleanly and add photos later.',
        readyHint: ctx.hasPhoto
          ? 'Keepsake attached! You may add more or press Next to shape your building.'
          : 'No photo needed right now—press Next anytime to choose your building style.',
      };
    case 5:
      return {
        stepTitle: 'Step 6 of 8 · Building Style & Island District',
        tip: 'Pick the 3D landmark silhouette—from warm tea houses and mosques to lamplights, colleges, or waterfront fountains—and choose its island home.',
        readyHint: `Placed in ${districtName} as a ${ctx.buildingType}. Press Next to set your privacy level.`,
      };
    case 6:
      return {
        stepTitle: 'Step 7 of 8 · Privacy Control',
        tip: 'Choose Anonymous, Public, or Private. Your personal signed-in map keeps all of your own saved buildings together, and you can edit privacy anytime later.',
        readyHint: `Currently set to ${ctx.privacy}. Press Next to review everything before it rises.`,
      };
    default:
      return {
        stepTitle: 'Final Step · Review & Watch It Rise',
        tip: 'Confirm the checkbox that this story is yours to preserve, complete the quick check if shown, and press Build & Watch It Rise!',
        readyHint: ctx.confirmedRights
          ? 'Ready to build! Press Build & Watch It Rise and I will greet you back on the map.'
          : 'Tick the confirmation checkbox below to unlock building.',
      };
  }
}

export function answerAriaQuestion(question: string, ctx: AriaQuestionContext): AriaAnswer {
  const q = question.trim().toLowerCase();
  if (!q) {
    return {
      answer: ctx.isNewUserOnboarding
        ? 'Ask me anything about starting on your blank map, picking districts, adding photos, privacy, or editing stories later.'
        : 'Ask me anything about building memories, districts, custom plots and bridges, or navigating the city.',
    };
  }

  if (/\b(blank|empty|why.*nothing|start|begin|first|create|new memory|how to)\b/.test(q)) {
    return {
      answer: ctx.isSignedIn
        ? ctx.buildingCount === 0
          ? 'Your signed-in map starts intentionally blank so your personal world stays yours alone. Click Create Memory, follow my step tips inside the builder, and your first glowing building will rise right here.'
          : 'Use Create Memory in the top bar anytime to raise another chapter in any district—each new memory adds light and constellations across your personal skyline.'
        : 'Without signing in you explore the demo overview city. Sign in with Gmail at the top right to unlock your own blank map and step-by-step guidance.',
      actionLabel: ctx.isSignedIn ? 'Open memory builder' : undefined,
      actionId: ctx.isSignedIn ? 'open_create' : undefined,
    };
  }

  if (/\b(save|history|gmail|account|lost|persist|return|old user)\b/.test(q)) {
    return {
      answer:
        'Everything created while signed in with your Gmail—memories, photographs, custom plots, bridges, and edits—is saved to your account. When you sign back in later, your saved city and editing panels load automatically.',
    };
  }

  if (/\b(district|island|mood|where|place|dream|childhood|bonds|campus|twilight|garden)\b/.test(q)) {
    return {
      answer:
        'You have 6 islands: Childhood Lane (roots/family), Garden of Bonds (friendship/love), Campus of Becoming (learning/milestones), Twilight Crossings (goodbyes/change), Dream District (unfinished wishes), and Quiet Gardens (peace/reflection).',
      actionLabel: 'Fly to Childhood Lane',
      actionId: 'fly_childhood',
    };
  }

  if (/\b(privac|private|public|anon|stranger|demo|visible|who can see)\b/.test(q)) {
    return {
      answer:
        'Logged-out visitors see only the curated demo city. Your personal memories stay scoped to your account experience, and each entry supports Public, Anonymous, or Private settings that you can edit or delete anytime.',
    };
  }

  if (/\b(plot|bridge|expand|water|island)\b/.test(q)) {
    return {
      answer:
        'Open Plots & Bridges in the header to create new waterfront plots or connect two districts with an arched bridge—all custom layouts save to your account.',
      actionLabel: 'Open Plots & Bridges',
      actionId: 'open_plots',
    };
  }

  if (/\b(photo|picture|image|upload|jpg|png|exif|location|keepsake)\b/.test(q)) {
    return {
      answer:
        'You can attach JPG, PNG, or WebP keepsakes up to 5 MB during Step 5 of the builder (or later from any building card). EXIF GPS location data is automatically removed before upload.',
    };
  }

  if (/\b(building|mosque|lamp|fountain|hall|memorial|playground|style|architecture|shaheed)\b/.test(q)) {
    return {
      answer:
        'In Step 6 of the builder you can choose residences, corner stores, lanterns, neighborhood mosques, waterfall fountains, heritage colleges, university halls, playgrounds, or memorial landmarks.',
    };
  }

  if (/\b(edit|delete|remove|update|change|unfinished|chapter|tree)\b/.test(q)) {
    return {
      answer:
        'Click any of your placed buildings (or open My Memories from the top bar) to edit stories, upload extra photos, mark Unfinished Dreams complete, configure your Memory Tree, or remove an entry.',
    };
  }

  if (/\b(animal|pet|cat|dog|cow|goat|pigeon|bird)\b/.test(q)) {
    return {
      answer:
        'Cats, dogs, pigeons, cows, and goats wander across the islands—click directly on them in the 3D city to interact!',
    };
  }

  if (typeof ctx.wizardStep === 'number') {
    return {
      answer: `You are currently on Step ${ctx.wizardStep + 1} of 8. Follow the tip card right above, or ask me about districts, privacy, photos, building styles, or saving to your account.`,
    };
  }

  return {
    answer: ctx.isNewUserOnboarding
      ? 'I am right here with you! Start by tapping Create first memory—then choose a district, write your moment, and watch your first building rise on your blank map.'
      : 'Use Discover, Memory Archive, List View, or Create Memory anytime. Ask me about districts, privacy, photos, or custom plots & bridges whenever you need.',
    actionLabel: ctx.isSignedIn ? 'Create a memory' : undefined,
    actionId: ctx.isSignedIn ? 'open_create' : undefined,
  };
}
