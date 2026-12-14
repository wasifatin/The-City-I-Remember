import type {
  BuildingType,
  DistrictId,
  MemoryCategory,
  MemoryDetail,
} from '@/lib/api/types';

export type ElementSectionKind =
  | 'lamplights'
  | 'mosque_heritage'
  | 'trains'
  | 'fountains'
  | 'stores_bazaars'
  | 'trees_parks'
  | 'boats_walkers';

export interface ElementSectionMeta {
  kind: ElementSectionKind;
  label: string;
  description: string;
}

export const ELEMENT_SECTION_META: ElementSectionMeta[] = [
  {
    kind: 'lamplights',
    label: 'Street Lamplights',
    description: 'Corner lamps, octagonal globes, and wrought-iron posts lighting quiet paths.',
  },
  {
    kind: 'mosque_heritage',
    label: 'Mosque, Colleges & Memorials',
    description: 'Courtyard mosques, red-brick colleges, and the Shaheed Minar floral podium.',
  },
  {
    kind: 'trains',
    label: 'Railway Trains & Tracks',
    description: 'Passing blue express and red regional coaches departing at dusk.',
  },
  {
    kind: 'fountains',
    label: 'Waterfall Fountains & River Ghat',
    description: 'Three-tier stone cascades and brick steps descending to the harbor.',
  },
  {
    kind: 'stores_bazaars',
    label: 'Corner Stores & Tea Stalls',
    description: 'Pink-striped awning shops and evening tong tea stalls.',
  },
  {
    kind: 'trees_parks',
    label: 'Trees & Playgrounds',
    description: 'Cedar pines, golden oaks, scarlet Krishnachura trees, and evening swings.',
  },
  {
    kind: 'boats_walkers',
    label: 'Harbor Boats & Strollers',
    description: 'Wooden chhai boats rocking along the quay and neighbors taking an evening walk.',
  },
];

export interface LivingElementRecord {
  id: string;
  section: ElementSectionKind;
  title: string;
  story: string;
  category: MemoryCategory;
  eventYear: number;
  emotionTags: string[];
  districtId: DistrictId;
  buildingType: BuildingType;
  posX: number;
  posZ: number;
  lightControlId?: string;
}

const STATIC_ELEMENT_RECORDS: LivingElementRecord[] = [
  {
    id: 'elem-mosque-quiet',
    section: 'mosque_heritage',
    title: 'White Marble Courtyard Masjid',
    story:
      'Before Maghrib settled across the water, cool marble flagstones held the afternoon warmth beneath bare feet. Inside the arched verandah, soft golden lanterns flickered beside the ablution pool as footsteps slowed to a hush and the evening breeze carried quiet prayer over the garden trees.',
    category: 'peaceful_moments',
    eventYear: 2012,
    emotionTags: ['peace', 'gratitude'],
    districtId: 'quiet-gardens',
    buildingType: 'mosque',
    posX: 4.7,
    posZ: 8.7,
  },
  {
    id: 'elem-shaheed-learning',
    section: 'mosque_heritage',
    title: 'Barefoot Mornings at the Shaheed Minar',
    story:
      'Before sunrise on the twenty-first of February, children walked slowly up the white marble steps carrying marigolds wrapped in damp banana leaves. Against the crimson circle rising behind the five white columns, voices joined softly in an old song everyone remembered by heart.',
    category: 'achievement',
    eventYear: 2009,
    emotionTags: ['pride', 'gratitude', 'hope'],
    districtId: 'learning-quarter',
    buildingType: 'shaheed_monument',
    posX: 15.4,
    posZ: -14.4,
  },
  {
    id: 'elem-college-learning',
    section: 'mosque_heritage',
    title: 'Under the Red-Brick Veranda Arches',
    story:
      'Monsoon rain drummed against the high tin eaves while students sat along the red-brick arcade wall trading dog-eared poetry notebooks and warm roasted peanuts. Even decades after graduation, the curve of those white horseshoe arches still feels like the doorway to adulthood.',
    category: 'education',
    eventYear: 2006,
    emotionTags: ['nostalgia', 'friendship', 'hope'],
    districtId: 'learning-quarter',
    buildingType: 'college',
    posX: 26.2,
    posZ: -3.5,
  },
  {
    id: 'elem-train-express',
    section: 'trains',
    title: 'The 7:15 Morning Blue Express',
    story:
      'Steam rose off paper cups along platform one as the blue-and-white express glided into view. Friends leaned out through open carriage windows passing final parcels of home-cooked sweets before the whistle echoed down the steel tracks toward a distant semester.',
    category: 'travel',
    eventYear: 2015,
    emotionTags: ['hope', 'nostalgia'],
    districtId: 'forgotten-station',
    buildingType: 'station',
    posX: -20,
    posZ: 21.6,
  },
  {
    id: 'elem-train-commuter',
    section: 'trains',
    title: 'The Dusk Red Commuter Train',
    story:
      'Whenever evening settled over the iron footbridge, the crimson regional train crossed the marshalling yard with warm amber windows glowing like a string of lanterns. Tired commuters watched the harbor lights slide past while counting stops back to dinner.',
    category: 'travel',
    eventYear: 2019,
    emotionTags: ['mixed', 'nostalgia', 'peace'],
    districtId: 'forgotten-station',
    buildingType: 'station',
    posX: -20,
    posZ: 23.4,
  },
  {
    id: 'elem-station-west',
    section: 'trains',
    title: 'Forgotten Harbor West Terminal',
    story:
      'Under cast-iron platform arches along the western harbor channel, suitcases waited beside green iron benches while station clocks ticked through damp evening air. This pier platform is where long journeys outward first left dry land.',
    category: 'travel',
    eventYear: 2005,
    emotionTags: ['nostalgia', 'hope'],
    districtId: 'forgotten-station',
    buildingType: 'station',
    posX: -34.2,
    posZ: 12.0,
  },
  {
    id: 'elem-station-north',
    section: 'trains',
    title: 'Childhood & Bonds North Viaduct Station',
    story:
      'Raised above calm water between the old cottages and rose arbors, commuters stepped off evening carriages directly onto a lantern-lit footbridge carrying warm bags of bakery bread home toward supper.',
    category: 'family',
    eventYear: 2016,
    emotionTags: ['warmth', 'peace', 'joy'],
    districtId: 'garden-of-bonds',
    buildingType: 'station',
    posX: -9.5,
    posZ: -31.2,
  },
  {
    id: 'elem-station-east',
    section: 'trains',
    title: 'Learning Quarter East Waterfront Station',
    story:
      'Early morning library students hurried off the 7:45 arrival across the eastern timber bridge with canvas satchels swinging, pausing just once to check the brass harbor signal before the first bell.',
    category: 'education',
    eventYear: 2020,
    emotionTags: ['hope', 'pride'],
    districtId: 'learning-quarter',
    buildingType: 'station',
    posX: 35.0,
    posZ: -8.8,
  },
  {
    id: 'elem-fountain-plaza',
    section: 'fountains',
    title: 'Coins & Wishes at Memory Plaza Fountain',
    story:
      'Water tumbled down three carved travertine bowls in the middle of the cobblestone square while elders rested on stone curbs and children tried catching spray droplets against the golden lamp glare. Every summer evening smelled like cool stone mist and roasted corn.',
    category: 'peaceful_moments',
    eventYear: 2011,
    emotionTags: ['joy', 'peace'],
    districtId: 'quiet-gardens',
    buildingType: 'lake',
    posX: 0,
    posZ: -1.4,
  },
  {
    id: 'elem-fountain-quiet',
    section: 'fountains',
    title: 'Mist Beside the Quiet Gardens Cascade',
    story:
      'Hidden past the garden wall, the terraced stone fountain kept steady rhythm even when the rest of the city felt loud. Visitors came alone with thermoses of spiced tea just to listen to the lower bowl overflow into still turquoise ripples.',
    category: 'growth',
    eventYear: 2021,
    emotionTags: ['peace', 'gratitude'],
    districtId: 'quiet-gardens',
    buildingType: 'lake',
    posX: -1,
    posZ: 14,
  },
  {
    id: 'elem-ghat-harbor',
    section: 'fountains',
    title: 'Brick Steps Down to the River Ghat',
    story:
      'Every wooden crate and washed cotton sari dried along the warm red brick steps beside the water. At twilight fishermen coiled wet nets on the lowest step while river water lapped softly around the moored hulls.',
    category: 'family',
    eventYear: 1999,
    emotionTags: ['nostalgia', 'peace'],
    districtId: 'quiet-gardens',
    buildingType: 'lake',
    posX: -1.0,
    posZ: 3.4,
  },
  {
    id: 'elem-store-plaza-store-west',
    section: 'stores_bazaars',
    title: 'The Pink-Striped Corner Sweet & Book Shop',
    story:
      'Beneath its bright pink-and-cream striped awnings sat glass jars of tamarind candies beside rows of brown-paper storybooks. On examination result days grandparents waited by the front window with white paper boxes tied in red twine.',
    category: 'childhood',
    eventYear: 2004,
    emotionTags: ['joy', 'nostalgia'],
    districtId: 'garden-of-bonds',
    buildingType: 'cafe',
    posX: -3.2,
    posZ: -3.4,
    lightControlId: 'plaza-store-west',
  },
  {
    id: 'elem-store-plaza-store-east',
    section: 'stores_bazaars',
    title: 'East Plaza Stationery & Lantern Store',
    story:
      'You could smell fresh ruled notebooks, fountain pen ink, and jasmine incense from ten paces down the pavement. Whenever a power cut brushed across the harbor, its front window lamp burned steady as a lighthouse for neighborhood errands.',
    category: 'friendship',
    eventYear: 2014,
    emotionTags: ['nostalgia', 'love'],
    districtId: 'garden-of-bonds',
    buildingType: 'cafe',
    posX: 3.2,
    posZ: -3.4,
    lightControlId: 'plaza-store-east',
  },
  {
    id: 'elem-bazaar-bonds',
    section: 'stores_bazaars',
    title: 'Evening Adda at the Corner Tong Stall',
    story:
      'Clay cups clicked against steel saucers beside the boiling brass kettle while friends debated cricket scores, university exams, and poetry long after dinner. Two benches and one cloth canopy held an entire neighborhood together every night.',
    category: 'friendship',
    eventYear: 2018,
    emotionTags: ['joy', 'friendship'],
    districtId: 'garden-of-bonds',
    buildingType: 'bazaar',
    posX: -4.6,
    posZ: -22.2,
  },
  {
    id: 'elem-playground-childhood',
    section: 'trees_parks',
    title: 'Last Swing Before Dusk at Childhood Maidan',
    story:
      'Our canvas sneakers kicked sand into the twilight air until someone shouted that kitchen lights had come on down the lane. Between the wooden swing chains and the worn tin slide, nobody ever wanted to be the first one called inside.',
    category: 'childhood',
    eventYear: 2001,
    emotionTags: ['joy', 'nostalgia'],
    districtId: 'childhood-lane',
    buildingType: 'playground',
    posX: -19,
    posZ: -15,
  },
  {
    id: 'elem-tree-pine',
    section: 'trees_parks',
    title: 'Cedar & Pine Shade by the Promenade',
    story:
      'Whenever afternoon heat hung heavy over the pavement, cicadas hummed inside these tiered emerald branches. Children collected fallen needles and pinecones in pencil boxes as though keeping pieces of a green tent.',
    category: 'peaceful_moments',
    eventYear: 2008,
    emotionTags: ['peace', 'nostalgia'],
    districtId: 'quiet-gardens',
    buildingType: 'garden',
    posX: -8.2,
    posZ: 7.8,
  },
  {
    id: 'elem-tree-oak',
    section: 'trees_parks',
    title: 'Golden Autumn Canopy Over the Courtyard',
    story:
      'Underneath wide branching boughs, golden leaves spiraled slowly past bicycles leaning against the trunk. Grandparents spread woven mats here on cool Friday mornings to read newspapers in dappled amber shade.',
    category: 'family',
    eventYear: 2013,
    emotionTags: ['gratitude', 'peace'],
    districtId: 'garden-of-bonds',
    buildingType: 'garden',
    posX: 8.2,
    posZ: -22.8,
  },
  {
    id: 'elem-tree-maple',
    section: 'trees_parks',
    title: 'Crimson Krishnachura in Full Bloom',
    story:
      'Every April the scarlet crown exploded like embers above the cobblestone avenue, dusting passing umbrellas and bookbags in red petals. Students took graduation portraits underneath its forked trunk before scattering across the country.',
    category: 'love',
    eventYear: 2022,
    emotionTags: ['hope', 'love', 'pride'],
    districtId: 'learning-quarter',
    buildingType: 'garden',
    posX: 13.6,
    posZ: -3.2,
  },
  {
    id: 'elem-boat-harbor',
    section: 'boats_walkers',
    title: 'Wooden Chhai Boat in the Harbor Basin',
    story:
      'Beneath a woven bamboo arch canopy, the ferryman lit one kerosene bow lantern before pushing smoothly off from the ghat. Across calm dark water, oars dipped slowly in rhythm with distant bells on shore.',
    category: 'travel',
    eventYear: 1997,
    emotionTags: ['peace', 'nostalgia'],
    districtId: 'quiet-gardens',
    buildingType: 'lake',
    posX: -5.6,
    posZ: 4.8,
  },
  {
    id: 'elem-walker-community',
    section: 'boats_walkers',
    title: 'Evening Walkers Along the Fountain Square',
    story:
      'Some neighbors walked briskly for fresh air after dinner while two old friends strolled half a pace slower, hands tucked behind their backs. Even strangers nodded lightly under the yellow streetlamps without needing names.',
    category: 'friendship',
    eventYear: 2023,
    emotionTags: ['peace', 'gratitude'],
    districtId: 'quiet-gardens',
    buildingType: 'garden',
    posX: 0,
    posZ: 0.5,
  },
];

const LANTERN_STORIES: Array<{
  title: string;
  story: string;
  category: MemoryCategory;
  year: number;
  tags: string[];
}> = [
  {
    title: 'The Corner Streetlamp Where We Said Goodnight',
    story:
      'Even after every shop shutter dropped along the street, this iron post cast a steady circle of honey-colored light over the pavement. We always lingered two extra minutes inside that warm halo before walking in opposite directions home.',
    category: 'friendship',
    year: 2010,
    tags: ['nostalgia', 'friendship'],
  },
  {
    title: 'Rain Ribbons Around the Octagonal Lamp',
    story:
      'From the upstairs window, summer rain always looked silver inside the beam of this tall boulevard globe. Passing umbrellas paused underneath while children splashed barefoot through bright puddles shining like mirrors.',
    category: 'childhood',
    year: 2003,
    tags: ['joy', 'nostalgia'],
  },
  {
    title: 'Garden Pillar Lantern by the Footpath',
    story:
      'Set low beside flowering hedges, its warm filigree glow kept the evening path safe for grandparents returning from prayer and students hurrying back from evening coaching.',
    category: 'peaceful_moments',
    year: 2017,
    tags: ['peace', 'gratitude'],
  },
];

const ALL_LANTERN_COUNT = 54; // 6 districts * 8 lamps + 6 plaza lamps

function districtForLanternIndex(idx: number): { districtId: DistrictId; posX: number; posZ: number } {
  if (idx < 8) return { districtId: 'childhood-lane', posX: -19, posZ: -15 };
  if (idx < 16) return { districtId: 'garden-of-bonds', posX: 1, posZ: -17 };
  if (idx < 24) return { districtId: 'learning-quarter', posX: 21, posZ: -9 };
  if (idx < 32) return { districtId: 'forgotten-station', posX: -20, posZ: 12 };
  if (idx < 40) return { districtId: 'dream-district', posX: 19, posZ: 15 };
  return { districtId: 'quiet-gardens', posX: -1, posZ: 14 };
}

export function buildLanternElementRecord(
  lanternId: string,
  coords?: { x: number; z: number; districtId?: DistrictId }
): LivingElementRecord {
  const numMatch = lanternId.match(/(\d+)/);
  const idx = numMatch ? Number(numMatch[1]) : 0;
  const tpl = LANTERN_STORIES[idx % LANTERN_STORIES.length];
  const fallbackLoc = districtForLanternIndex(idx);
  const lampLabelNumber = idx + 1;

  return {
    id: `elem-${lanternId}`,
    section: 'lamplights',
    title: `${tpl.title} (#${lampLabelNumber})`,
    story: tpl.story,
    category: tpl.category,
    eventYear: tpl.year + (idx % 5),
    emotionTags: tpl.tags,
    districtId: coords?.districtId ?? fallbackLoc.districtId,
    buildingType: 'house',
    posX: coords?.x ?? fallbackLoc.posX,
    posZ: coords?.z ?? fallbackLoc.posZ,
    lightControlId: lanternId,
  };
}

export function getElementMemoryRecord(memoryId: string): LivingElementRecord | null {
  const found = STATIC_ELEMENT_RECORDS.find((r) => r.id === memoryId);
  if (found) return found;
  if (memoryId.startsWith('elem-lantern-')) {
    return buildLanternElementRecord(memoryId.slice('elem-'.length));
  }
  if (memoryId.startsWith('elem-tree-')) {
    const species = memoryId.includes('oak')
      ? STATIC_ELEMENT_RECORDS.find((r) => r.id === 'elem-tree-oak')!
      : memoryId.includes('maple')
        ? STATIC_ELEMENT_RECORDS.find((r) => r.id === 'elem-tree-maple')!
        : STATIC_ELEMENT_RECORDS.find((r) => r.id === 'elem-tree-pine')!;
    return { ...species, id: memoryId };
  }
  return null;
}

const ELEMENT_COMPANION_MEMORIES: Record<
  ElementSectionKind,
  Array<{ title: string; text: string; createdAt: string }>
> = {
  lamplights: [
    {
      title: 'Returning home before streetlamp curfew',
      text: 'The unwritten rule across our block was simple: once this post clicked awake in amber light, bicycles turned swiftly toward dinner.',
      createdAt: '2014-11-04T18:30:00Z',
    },
    {
      title: 'Paper boats beneath the glow',
      text: 'After an August cloudburst flooded the curb, two paper boats spun slowly inside this warm reflection like constellations on water.',
      createdAt: '2018-08-19T19:15:00Z',
    },
    {
      title: 'Night watchman whistling past',
      text: 'At midnight in winter you could hear his bamboo staff tapping twice near this iron base while curtains fluttered upstairs.',
      createdAt: '2021-12-12T23:40:00Z',
    },
  ],
  mosque_heritage: [
    {
      title: 'Eid morning hugs on the marble steps',
      text: 'Crisp cotton panjabis and rose attar lingered beneath the white arches while neighbors who had moved away decades ago found each other smiling in the courtyard.',
      createdAt: '2016-07-07T08:15:00Z',
    },
    {
      title: 'Monsoon shelter beside the verandah',
      text: 'Sudden thunder sent cyclists and schoolchildren beneath the high eaves, sharing dry awnings until the sky cleared into copper dusk.',
      createdAt: '2019-06-22T17:50:00Z',
    },
    {
      title: 'Lantern reflection in the courtyard pool',
      text: 'In the stillness after late prayers, stars and brass lamp beams sat effortlessly on the water without a ripple.',
      createdAt: '2023-03-14T20:10:00Z',
    },
  ],
  trains: [
    {
      title: 'Platform tea in earthen cups',
      text: 'A boy carried an aluminum kettle along every window yelling "cha, gorom cha!" just thirty seconds before the green signal dropped.',
      createdAt: '2015-01-18T07:12:00Z',
    },
    {
      title: 'Window-seat paddy fields at sunrise',
      text: 'Mist floated chest-high across emerald fields while the carriage rattled rhythmically over timber sleepers all the way from Forgotten Harbor to Learning Quarter.',
      createdAt: '2019-10-05T06:40:00Z',
    },
    {
      title: 'Waiting on the footbridge for sister’s arrival',
      text: 'Her red scarf appeared near the rear coach before the brakes even finished whistling at the platform.',
      createdAt: '2024-02-11T16:45:00Z',
    },
  ],
  fountains: [
    {
      title: 'Wishes tossed after board exams',
      text: 'Four nervous classmates flicked one-taka coins toward the upper travertine rim and watched ripples cross over the evening lights.',
      createdAt: '2013-05-09T18:10:00Z',
    },
    {
      title: 'Washing muddy sandals at the lower steps',
      text: 'Cool mist settled on everyone sitting along the stone ledge after an afternoon cricket match across the square.',
      createdAt: '2017-09-21T17:20:00Z',
    },
    {
      title: 'Grandfather pointing out Orion above the spray',
      text: 'We sat beside the calm splash until our damp palms dried cleanly in the harbor breeze.',
      createdAt: '2022-12-03T19:55:00Z',
    },
  ],
  stores_bazaars: [
    {
      title: 'Ten-taka notebook before school',
      text: 'The shopkeeper already knew which ruled copybook I needed before I even reached the red awning step.',
      createdAt: '2011-01-12T08:05:00Z',
    },
    {
      title: 'Ginger tea during November fog',
      text: 'Steam curled from stainless pots at the tong corner while five strangers laughed over an unexpected boundary in a radio match.',
      createdAt: '2018-11-28T20:20:00Z',
    },
    {
      title: 'Cardboard kite reels behind the glass',
      text: 'Bright magenta spools lined the front shelf right beside glass jars of pickled olives and lemon drops.',
      createdAt: '2021-04-14T15:30:00Z',
    },
  ],
  trees_parks: [
    {
      title: 'Picking scarlet blossoms for mother’s book',
      text: 'Pressed crimson Krishnachura petals turned dry and paper-thin inside an old dictionary we still open every spring.',
      createdAt: '2015-04-20T16:15:00Z',
    },
    {
      title: 'Pushing the rusted chains high toward evening bats',
      text: 'Both swings creaked in friendly competition until the first dinner bell rang from the porch.',
      createdAt: '2019-07-16T18:25:00Z',
    },
    {
      title: 'Afternoon naps beneath broad yellow leaves',
      text: 'Sunlight broke softly through branches onto woven reed mats while breezes combed through high grass.',
      createdAt: '2023-10-08T13:45:00Z',
    },
  ],
  boats_walkers: [
    {
      title: 'Evening promenade hand in hand',
      text: 'My parents walked the exact square loop every evening for twenty years, never missing a hello to anyone passing under the lamps.',
      createdAt: '2012-09-14T19:00:00Z',
    },
    {
      title: 'Lantern ripples beside the wooden chhai canopy',
      text: 'Sitting cross-legged at the prow while river bells chimed far behind us felt like drifting out of time altogether.',
      createdAt: '2018-12-19T17:40:00Z',
    },
    {
      title: 'A quiet conversation by the bridge balustrade',
      text: 'Two friends stopped halfway across the cobblestone arch for forty-five minutes because neither wanted the evening talk to finish.',
      createdAt: '2024-06-02T20:30:00Z',
    },
  ],
};

function buildElementAlbumMedia(rec: LivingElementRecord): MemoryDetail['media'] {
  const safeTitle = rec.title.replace(/[<>&"]/g, '');
  const safeDistrict = rec.districtId.replace(/-/g, ' ');
  const sceneSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
    <defs>
      <linearGradient id="sky-${rec.id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#101820"/>
        <stop offset="62%" stop-color="#223544"/>
        <stop offset="100%" stop-color="#D6B574" stop-opacity="0.62"/>
      </linearGradient>
    </defs>
    <rect width="640" height="420" fill="#131B23"/>
    <rect x="74" y="24" width="492" height="372" rx="6" fill="#F1E7D0"/>
    <rect x="98" y="46" width="444" height="270" fill="url(#sky-${rec.id})"/>
    <circle cx="468" cy="108" r="24" fill="#F4C86A" opacity="0.9"/>
    <path d="M98 258 Q220 212 330 248 T542 232 L542 316 L98 316 Z" fill="#182430"/>
    <circle cx="240" cy="240" r="8" fill="#FFD87D"/>
    <circle cx="320" cy="232" r="6" fill="#FFE6A8"/>
    <text x="320" y="352" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="18" fill="#1D2A32">${safeTitle}</text>
    <text x="320" y="376" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#5A6C7A">${safeDistrict.toUpperCase()} · ${rec.eventYear}</text>
  </svg>`;

  const postcardSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
    <rect width="640" height="400" fill="#111A22"/>
    <rect x="64" y="36" width="512" height="328" rx="6" fill="#EFE4CC"/>
    <line x1="342" y1="74" x2="342" y2="330" stroke="#D6B574" stroke-width="1.5" stroke-opacity="0.5"/>
    <rect x="470" y="64" width="64" height="76" rx="4" fill="#1D2A32" stroke="#D6B574" stroke-width="2"/>
    <circle cx="502" cy="102" r="14" fill="#F4C86A"/>
    <g stroke="#849BAA" stroke-opacity="0.45" stroke-width="1">
      <line x1="94" y1="150" x2="314" y2="150"/><line x1="94" y1="186" x2="314" y2="186"/>
      <line x1="94" y1="222" x2="314" y2="222"/><line x1="94" y1="258" x2="290" y2="258"/>
    </g>
    <text x="94" y="106" font-family="Georgia,serif" font-style="italic" font-size="19" fill="#1D2A32">${safeTitle}</text>
    <text x="368" y="210" font-family="Georgia,serif" font-size="14" fill="#4E606D">Postcard Keepsake · ${rec.eventYear}</text>
  </svg>`;

  return [
    {
      id: `album-scene-${rec.id}`,
      memoryId: rec.id,
      mediaUrl: `data:image/svg+xml;utf8,${encodeURIComponent(sceneSvg)}`,
      mediaType: 'image',
      createdAt: '2026-01-01T12:00:00Z',
    },
    {
      id: `album-letter-${rec.id}`,
      memoryId: rec.id,
      mediaUrl: `data:image/svg+xml;utf8,${encodeURIComponent(postcardSvg)}`,
      mediaType: 'letter',
      createdAt: '2026-01-02T12:00:00Z',
    },
  ];
}

export function toElementMemoryDetail(rec: LivingElementRecord): MemoryDetail {
  const companions = ELEMENT_COMPANION_MEMORIES[rec.section] ?? [];
  return {
    id: rec.id,
    userId: null,
    authorDisplayName: 'City Commons & Visitors',
    isOwner: false,
    title: rec.title,
    story: rec.story,
    category: rec.category,
    eventYear: rec.eventYear,
    emotionTags: rec.emotionTags,
    privacy: 'public',
    status: 'approved',
    kind: 'memory',
    constructionStage: 5,
    featured: true,
    createdAt: '2026-01-01T12:00:00Z',
    districtId: rec.districtId,
    buildingType: rec.buildingType,
    media: buildElementAlbumMedia(rec),
    chapters: companions.map((note, idx) => ({
      id: `${rec.id}-seed-note-${idx + 1}`,
      memoryId: rec.id,
      chapterNumber: idx + 1,
      title: note.title,
      text: note.text,
      createdAt: note.createdAt,
    })),
  };
}

export function getAllShowcaseElementMemories(): LivingElementRecord[] {
  const representativeLamps: LivingElementRecord[] = [0, 8, 16, 24, 32, 48]
    .filter((i) => i < ALL_LANTERN_COUNT)
    .map((i) => buildLanternElementRecord(`lantern-${i}`));
  return [...STATIC_ELEMENT_RECORDS, ...representativeLamps];
}
