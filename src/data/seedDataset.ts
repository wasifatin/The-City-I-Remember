import { layoutDistrictBuildings } from '@/lib/cityLayout';
import type {
  BuildingType,
  CityBuilding,
  DistrictId,
  MemoryCategory,
  MemoryDetail,
  MemoryPrivacy,
} from '@/lib/api/types';

interface RawMemorySeed {
  id: string;
  buildingId: string;
  districtId: DistrictId;
  buildingType: BuildingType;
  title: string;
  authorDisplayName: string;
  story: string;
  category: MemoryCategory;
  eventYear: number;
  emotionTags: string[];
  privacy: MemoryPrivacy;
  featured: boolean;
  createdAt: string;
  keepsakeSvg?: {
    kind: 'polaroid' | 'letter';
    caption: string;
  };
}

function buildKeepsakeDataUrl(
  title: string,
  year: number,
  kind: 'polaroid' | 'letter'
): string {
  const safeTitle = title.replace(/[<>&"]/g, '');
  if (kind === 'letter') {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
      <rect width="640" height="400" fill="#131C24"/>
      <rect x="64" y="36" width="512" height="328" rx="6" fill="#F1E7D0"/>
      <g stroke="#D6B574" stroke-opacity="0.42" stroke-width="1">
        <line x1="104" y1="118" x2="536" y2="118"/><line x1="104" y1="156" x2="536" y2="156"/>
        <line x1="104" y1="194" x2="536" y2="194"/><line x1="104" y1="232" x2="536" y2="232"/>
        <line x1="104" y1="270" x2="440" y2="270"/>
      </g>
      <circle cx="490" cy="86" r="22" fill="none" stroke="#849BAA" stroke-width="1.5" stroke-dasharray="3 3"/>
      <text x="490" y="90" text-anchor="middle" font-family="Georgia,serif" font-size="12" fill="#4E606D">${year}</text>
      <text x="104" y="90" font-family="Georgia,serif" font-style="italic" font-size="21" fill="#1D2A32">${safeTitle}</text>
      <path d="M116 254 C162 240, 200 264, 248 250 C282 240, 316 260, 354 248" fill="none" stroke="#1D2A32" stroke-opacity="0.5" stroke-width="2"/>
    </svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
    <defs>
      <linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#101820"/>
        <stop offset="68%" stop-color="#273947"/>
        <stop offset="100%" stop-color="#D6B574" stop-opacity="0.58"/>
      </linearGradient>
    </defs>
    <rect width="640" height="420" fill="#121A22"/>
    <rect x="88" y="24" width="464" height="372" rx="4" fill="#F1E7D0"/>
    <rect x="112" y="46" width="416" height="274" fill="url(#dusk)"/>
    <circle cx="446" cy="112" r="24" fill="#F4C86A" opacity="0.88"/>
    <path d="M112 260 L205 196 L300 242 L392 178 L528 262 L528 320 L112 320 Z" fill="#1D2A32"/>
    <rect x="268" y="236" width="12" height="14" fill="#F4C86A"/>
    <rect x="290" y="242" width="10" height="12" fill="#F4C86A"/>
    <text x="320" y="362" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="18" fill="#1D2A32">${safeTitle} · ${year}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const RAW_MEMORIES_40: RawMemorySeed[] = [
  // =========================================================================
  // CHILDHOOD LANE (8 memories — building_type: 'house')
  // =========================================================================
  {
    id: '00000000-0000-4000-8000-000000000101',
    buildingId: '10000000-0000-4000-8000-000000000101',
    districtId: 'childhood-lane',
    buildingType: 'house',
    title: "Grandmother's kitchen window",
    authorDisplayName: 'Clara Morales',
    story:
      'Every rainy Thursday smelled like cardamom and toasted oats rising from the cast-iron skillet. Standing on a painted stool beside grandmother’s kitchen window, I traced the misted glass with my thumb while she sang half-remembered radio waltzes. Through that damp square of warm light, the wet lane outside looked safe enough to hold forever.',
    category: 'childhood',
    eventYear: 1994,
    emotionTags: ['nostalgia', 'warmth', 'family'],
    privacy: 'public',
    featured: true,
    createdAt: '2026-01-14T18:20:00Z',
    keepsakeSvg: { kind: 'polaroid', caption: 'Late October light by the sill' },
  },
  {
    id: '00000000-0000-4000-8000-000000000102',
    buildingId: '10000000-0000-4000-8000-000000000102',
    districtId: 'childhood-lane',
    buildingType: 'house',
    title: 'Chalk planets on the driveway',
    authorDisplayName: 'Hector Lin',
    story:
      'On August evenings my older cousin emptied a battered tin of thick sidewalk chalk onto our hot driveway. We drew Saturn wide enough to park two bicycles inside its dusty rings, then sat barefoot on the curb eating cold melon slices until the porch lantern blinked on and crickets filled the hedge.',
    category: 'childhood',
    eventYear: 1998,
    emotionTags: ['joy', 'nostalgia'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-02-02T14:10:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000103',
    buildingId: '10000000-0000-4000-8000-000000000103',
    districtId: 'childhood-lane',
    buildingType: 'house',
    title: 'Paper boats down Pine Street',
    authorDisplayName: 'anonymous',
    story:
      'When summer storms turned our steep gutter into a rushing brown creek, my sister and I folded old notebook pages into crooked sloops. We ran alongside them in soaked sandals, cheering whenever a soggy prow cleared the iron grate at the corner and sailed triumphantly into the culvert below.',
    category: 'family',
    eventYear: 1991,
    emotionTags: ['joy', 'childhood'],
    privacy: 'anonymous',
    featured: false,
    createdAt: '2026-02-18T09:40:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000104',
    buildingId: '10000000-0000-4000-8000-000000000104',
    districtId: 'childhood-lane',
    buildingType: 'house',
    title: 'Fireflies inside a jam jar',
    authorDisplayName: 'Nora Halstead',
    story:
      'My uncle punched five neat holes in a peach-jar lid with a roofing nail so we could catch fireflies behind the shed. For ten quiet minutes their pale yellow lanterns blinked against our palms like tiny trapped stars before we tipped the glass sideways and watched them drift back toward the orchard.',
    category: 'childhood',
    eventYear: 2002,
    emotionTags: ['wonder', 'peace'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-03-04T21:15:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000105',
    buildingId: '10000000-0000-4000-8000-000000000105',
    districtId: 'childhood-lane',
    buildingType: 'house',
    title: 'The attic blanket fort',
    authorDisplayName: 'Theo Alvarez',
    story:
      'During the three-day November blackout, we draped flannel sheets over two cedar trunks in the attic and read comic strips by flashlight. Outside, sleet ticked softly against the shingles while our wool socks warmed against a brass hot-water bottle, making the whole dark house feel like a hidden ship.',
    category: 'family',
    eventYear: 2005,
    emotionTags: ['warmth', 'peace'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-03-19T19:30:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000106',
    buildingId: '10000000-0000-4000-8000-000000000106',
    districtId: 'childhood-lane',
    buildingType: 'house',
    title: 'Training wheels off at dusk',
    authorDisplayName: 'anonymous',
    story:
      'I never heard the moment my father let go of the saddle. All I knew was that the wobble vanished, cool evening wind rushed past my ears, and the gravel path stayed miraculously upright beneath my tires. When I glanced back by the mailbox, he was clapping quietly in the fading amber light.',
    category: 'childhood',
    eventYear: 2009,
    emotionTags: ['joy', 'hope', 'courage'],
    privacy: 'anonymous',
    featured: false,
    createdAt: '2026-04-02T17:50:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000107',
    buildingId: '10000000-0000-4000-8000-000000000107',
    districtId: 'childhood-lane',
    buildingType: 'house',
    title: 'Pencil marks behind the pantry door',
    authorDisplayName: 'Maya Chen',
    story:
      'Before the painters arrived to prepare the house for new owners, my brother and I knelt behind the pantry door with masking tape and copied every pencil notch down to a roll of butcher paper. Twenty-two years of crooked dates and mismatched initials came along with us folded inside a shoebox.',
    category: 'family',
    eventYear: 2016,
    emotionTags: ['nostalgia', 'tenderness'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-04-16T11:20:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000108',
    buildingId: '10000000-0000-4000-8000-000000000108',
    districtId: 'childhood-lane',
    buildingType: 'house',
    title: 'First snowfall in bright mittens',
    authorDisplayName: 'Lukas Lindqvist',
    story:
      'School closed before sunrise, so the whole block woke to silence thick enough to muffle delivery vans. My little sister stood in oversized yellow mittens catching flakes on her scarf, utterly convinced the sky had lowered itself overnight just to give our narrow street a clean white page.',
    category: 'childhood',
    eventYear: 2021,
    emotionTags: ['joy', 'peace'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-05-01T08:15:00Z',
  },

  // =========================================================================
  // THE GARDEN OF BONDS (8 memories — building_type: 'garden' / 'cafe')
  // =========================================================================
  {
    id: '00000000-0000-4000-8000-000000000201',
    buildingId: '10000000-0000-4000-8000-000000000201',
    districtId: 'garden-of-bonds',
    buildingType: 'cafe',
    title: 'Two mugs under the striped awning',
    authorDisplayName: 'Nadia & Sam',
    story:
      'We met to return a borrowed paperback and stayed three hours while sleet tapped against the café awning. Neither of us checked a watch once. By the time the baker flipped the sign to closed and stacked chairs around us, I knew I had met someone I could spend quiet winters with.',
    category: 'love',
    eventYear: 2015,
    emotionTags: ['love', 'hope', 'warmth'],
    privacy: 'public',
    featured: true,
    createdAt: '2026-05-12T20:10:00Z',
    keepsakeSvg: { kind: 'letter', caption: 'Folded napkin note tucked in Chapter Four' },
  },
  {
    id: '00000000-0000-4000-8000-000000000202',
    buildingId: '10000000-0000-4000-8000-000000000202',
    districtId: 'garden-of-bonds',
    buildingType: 'garden',
    title: 'Rosemary clipped before the drive',
    authorDisplayName: 'anonymous',
    story:
      'Whenever I left my aunt’s cottage after Sunday dinner, she refused to let me leave empty-handed. She always walked to the garden wall in her apron and pressed a fresh sprig of rosemary between my palms so the steering wheel and my winter coat carried her quiet backyard halfway across the county.',
    category: 'family',
    eventYear: 2011,
    emotionTags: ['nostalgia', 'love'],
    privacy: 'anonymous',
    featured: false,
    createdAt: '2026-05-24T15:05:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000203',
    buildingId: '10000000-0000-4000-8000-000000000203',
    districtId: 'garden-of-bonds',
    buildingType: 'cafe',
    title: 'Midnight noodles on moving boxes',
    authorDisplayName: 'Kenji Takahashi',
    story:
      'On my first night in a bare apartment without curtains or chairs, three friends showed up unannounced carrying folding stools, paper bowls, and a dented pot of broth. We balanced dinner on taped cardboard boxes and laughed until our ribs ached, turning four unfamiliar walls into an instant neighborhood.',
    category: 'friendship',
    eventYear: 2019,
    emotionTags: ['joy', 'friendship'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-06-03T22:45:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000204',
    buildingId: '10000000-0000-4000-8000-000000000204',
    districtId: 'garden-of-bonds',
    buildingType: 'garden',
    title: 'Planting peonies after the storm',
    authorDisplayName: 'Miriam Okafor',
    story:
      'After an April wind snapped the old lilac branch, my neighbor brought a spade and four peony roots wrapped in damp newspaper. We knelt in the mud for two hours without talking much at all, just trading tools and tea mugs, rebuilding a small patch of color neither of us wanted to lose.',
    category: 'friendship',
    eventYear: 2022,
    emotionTags: ['hope', 'peace'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-06-18T10:30:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000205',
    buildingId: '10000000-0000-4000-8000-000000000205',
    districtId: 'garden-of-bonds',
    buildingType: 'cafe',
    title: 'Crossword clues over burnt toast',
    authorDisplayName: 'Arthur Bennett',
    story:
      'For nineteen years my husband and I split the Sunday paper at the window booth by the radiator. He took the sports column and left me every clue about birds and rivers. Even when our toast arrived charred black, we never complained; those forty quiet minutes belonged strictly to us.',
    category: 'love',
    eventYear: 2003,
    emotionTags: ['nostalgia', 'love', 'peace'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-07-01T09:15:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000206',
    buildingId: '10000000-0000-4000-8000-000000000206',
    districtId: 'garden-of-bonds',
    buildingType: 'garden',
    title: 'The stone footbridge apology',
    authorDisplayName: 'anonymous',
    story:
      'We had barely spoken for eight months after a stubborn argument over nothing worth keeping. When I texted to ask if she wanted to walk by the canal, she arrived ten minutes early holding two warm cinnamon buns. Halfway across the mossy stone footbridge, both of us started laughing at how foolish we had been.',
    category: 'friendship',
    eventYear: 2024,
    emotionTags: ['peace', 'hope', 'friendship'],
    privacy: 'anonymous',
    featured: false,
    createdAt: '2026-07-19T16:40:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000207',
    buildingId: '10000000-0000-4000-8000-000000000207',
    districtId: 'garden-of-bonds',
    buildingType: 'cafe',
    title: 'Umbrella shared at the tram stop',
    authorDisplayName: 'Sonia Patel',
    story:
      'A sudden downpour trapped eight strangers under a narrow green umbrella shop awning. An elderly violinist opened his canvas case and played an unhurried folk melody while everyone stood shoulder to shoulder watching water swirl down the cobblestones, smiling like old companions waiting for the same late tram.',
    category: 'other',
    eventYear: 2013,
    emotionTags: ['joy', 'wonder'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-08-05T18:55:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000208',
    buildingId: '10000000-0000-4000-8000-000000000208',
    districtId: 'garden-of-bonds',
    buildingType: 'garden',
    title: 'String lights above the courtyard table',
    authorDisplayName: 'Gabriel Costa',
    story:
      'None of our families lived in the same city anymore, so seven friends cooked together in a cramped courtyard behind my flat. We strung amber bulbs across the clothesline and passed cracked bowls of roasted potatoes around a borrowed picnic table, realizing chosen family had quietly grown around us without ceremony.',
    category: 'friendship',
    eventYear: 2026,
    emotionTags: ['gratitude', 'joy', 'warmth'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-08-21T21:30:00Z',
  },

  // =========================================================================
  // THE LEARNING QUARTER (7 memories — building_type: 'school')
  // =========================================================================
  {
    id: '00000000-0000-4000-8000-000000000301',
    buildingId: '10000000-0000-4000-8000-000000000301',
    districtId: 'learning-quarter',
    buildingType: 'school',
    title: 'The last day of school',
    authorDisplayName: 'Mireille Laurent',
    story:
      'Someone wedged wooden stops under the heavy oak courtyard doors so warm June wind blew loose leaf papers across the lecture hall. We wrote clumsy promises inside the margins of each other’s geometry notebooks—promises to write every month—before walking down the stone steps into an unmapped summer.',
    category: 'education',
    eventYear: 2008,
    emotionTags: ['nostalgia', 'hope'],
    privacy: 'public',
    featured: true,
    createdAt: '2026-09-01T14:00:00Z',
    keepsakeSvg: { kind: 'letter', caption: 'Margin signatures from Room 204' },
  },
  {
    id: '00000000-0000-4000-8000-000000000302',
    buildingId: '10000000-0000-4000-8000-000000000302',
    districtId: 'learning-quarter',
    buildingType: 'school',
    title: 'Brass lamp on the fourth floor',
    authorDisplayName: 'Elena Vance',
    story:
      'At two in the morning before my thesis defense, the reading room held only me, one green-shaded brass lamp, and rain ticking softly against tall leaded glass. Suddenly a stubborn proof unfolded with clean simplicity across my scratchpad. I walked home through pale blue dawn feeling effortlessly weightless.',
    category: 'education',
    eventYear: 2014,
    emotionTags: ['hope', 'peace', 'achievement'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-09-10T06:45:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000303',
    buildingId: '10000000-0000-4000-8000-000000000303',
    districtId: 'learning-quarter',
    buildingType: 'school',
    title: 'First violin lesson in the attic',
    authorDisplayName: 'anonymous',
    story:
      'My fingers trembled so badly during the first scale that the bow bounced twice off the bridge. My elderly teacher set her metronome aside and asked gently what sound I hoped to make one day. When I whispered, “Something like rain on a tin porch,” she smiled and helped me begin again.',
    category: 'growth',
    eventYear: 1996,
    emotionTags: ['hope', 'nostalgia'],
    privacy: 'anonymous',
    featured: false,
    createdAt: '2026-09-18T16:15:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000304',
    buildingId: '10000000-0000-4000-8000-000000000304',
    districtId: 'learning-quarter',
    buildingType: 'school',
    title: 'The library card with twelve stamps',
    authorDisplayName: 'Samuel Boateng',
    story:
      'During the summer before secondary school, the branch librarian let me borrow six astronomy books at a time even though the sign said limit three. Each purple ink stamp felt like a boarding pass out of our quiet town, and the smell of binding glue still makes me believe I can learn anything.',
    category: 'education',
    eventYear: 1990,
    emotionTags: ['wonder', 'gratitude'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-09-25T12:10:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000305',
    buildingId: '10000000-0000-4000-8000-000000000305',
    districtId: 'learning-quarter',
    buildingType: 'school',
    title: 'Red ink that turned encouraging',
    authorDisplayName: 'Hannah Sato',
    story:
      'I handed in a clumsy first essay expecting the usual terse grades, too shy to raise my hand in seminar. Instead, Professor Park filled half a page in calm crimson fountain pen asking thoughtful questions about my argument. One person taking my ideas seriously changed what I dared study next.',
    category: 'education',
    eventYear: 2017,
    emotionTags: ['hope', 'gratitude'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-10-03T13:50:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000306',
    buildingId: '10000000-0000-4000-8000-000000000306',
    districtId: 'learning-quarter',
    buildingType: 'school',
    title: 'Chalk dust in the empty amphitheater',
    authorDisplayName: 'anonymous',
    story:
      'My partner and I rehearsed our public speaking final in an unlocked lecture hall at dusk, reciting lines to rows of empty oak seats until our voices stopped shaking. Sunlight slanted through the high clerestory windows, catching chalk dust like slow gold sparks around the podium.',
    category: 'friendship',
    eventYear: 2020,
    emotionTags: ['courage', 'friendship'],
    privacy: 'anonymous',
    featured: false,
    createdAt: '2026-10-12T18:05:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000307',
    buildingId: '10000000-0000-4000-8000-000000000307',
    districtId: 'learning-quarter',
    buildingType: 'school',
    title: 'Night class at thirty-eight',
    authorDisplayName: 'David Novak',
    story:
      'Walking into an evening carpentry workshop after fifteen years at an office desk felt intimidating at first. By the third week, sawdust clung to my cuffs and a gentle instructor showed me how to listen to a hand plane gliding across walnut grain. Starting late felt unexpectedly exhilarating.',
    category: 'growth',
    eventYear: 2025,
    emotionTags: ['hope', 'joy', 'peace'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-10-20T20:40:00Z',
  },

  // =========================================================================
  // THE FORGOTTEN STATION (6 memories — building_type: 'station' / 'lighthouse')
  // =========================================================================
  {
    id: '00000000-0000-4000-8000-000000000401',
    buildingId: '10000000-0000-4000-8000-000000000401',
    districtId: 'forgotten-station',
    buildingType: 'station',
    title: 'The 6:40 train',
    authorDisplayName: 'anonymous',
    story:
      'My father stood beneath the yellow station clock holding my scuffed canvas suitcase while cool October mist drifted over the rails. Neither of us knew that autumn morning would be his last trip to the terminal. Whenever I smell wet wool coats and iron tracks, I am standing beside him again.',
    category: 'loss',
    eventYear: 2009,
    emotionTags: ['loss', 'nostalgia'],
    privacy: 'anonymous',
    featured: true,
    createdAt: '2026-10-28T06:40:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000402',
    buildingId: '10000000-0000-4000-8000-000000000402',
    districtId: 'forgotten-station',
    buildingType: 'lighthouse',
    title: 'The seven-second voicemail',
    authorDisplayName: 'Jonas Lind',
    story:
      'Just seven seconds of harbor wind, a soft laugh, and “Call me once your ferry docks safely.” Eleven years and three different phones later, I still back up that tiny voice file before every software update, comforted knowing her warmth stays preserved in quiet digital light.',
    category: 'loss',
    eventYear: 2013,
    emotionTags: ['loss', 'love', 'tenderness'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-11-02T22:15:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000403',
    buildingId: '10000000-0000-4000-8000-000000000403',
    districtId: 'forgotten-station',
    buildingType: 'station',
    title: 'Night sleeper across the border',
    authorDisplayName: 'Sora Kim',
    story:
      'Leaving the valley where I grew up felt like closing a beloved novel mid-sentence. I pressed my forehead to the cold sleeper-car window and watched distant orange farm lamps blink out into darkness until dawn gently sketched a skyline I had only ever seen on postcards.',
    category: 'travel',
    eventYear: 2021,
    emotionTags: ['hope', 'nostalgia'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-11-06T23:30:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000404',
    buildingId: '10000000-0000-4000-8000-000000000404',
    districtId: 'forgotten-station',
    buildingType: 'lighthouse',
    title: 'Foghorn on the winter breakwater',
    authorDisplayName: 'anonymous',
    story:
      'During the loneliest winter after my mother passed, I walked out along the wet stone breakwater every Sunday before sunrise. Watching the harbor lighthouse sweep patient amber beams across dark water reminded me that grief and forward motion can quietly share the same horizon.',
    category: 'loss',
    eventYear: 2018,
    emotionTags: ['loss', 'peace', 'hope'],
    privacy: 'anonymous',
    featured: false,
    createdAt: '2026-11-11T07:05:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000405',
    buildingId: '10000000-0000-4000-8000-000000000405',
    districtId: 'forgotten-station',
    buildingType: 'station',
    title: 'Waiting room tea at midnight',
    authorDisplayName: 'Tariq Mansour',
    story:
      'A snowstorm stranded six of us at a small junction station halfway up the ridge. The night clerk brewed a huge pot of spiced black tea and passed paper cups across the ticket counter while we traded stories about where we were rushing, suddenly unhurried until the morning plow cleared the tracks.',
    category: 'travel',
    eventYear: 2012,
    emotionTags: ['warmth', 'peace'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-11-15T23:55:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000406',
    buildingId: '10000000-0000-4000-8000-000000000406',
    districtId: 'forgotten-station',
    buildingType: 'station',
    title: 'Returning the old brass key',
    authorDisplayName: 'Claire Moreau',
    story:
      'Before locking our late grandfather’s timber workshop for the very last time, I stood quietly among the pine wood shavings, turned the old brass handle once, and placed his worn reading spectacles beside the stopped wall clock. Nothing felt erased—only folded carefully away like a finished chapter waiting safely in memory.',
    category: 'loss',
    eventYear: 2023,
    emotionTags: ['loss', 'gratitude', 'peace'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-11-19T16:20:00Z',
  },

  // =========================================================================
  // THE DREAM DISTRICT (6 memories — building_type: 'observatory')
  // =========================================================================
  {
    id: '00000000-0000-4000-8000-000000000501',
    buildingId: '10000000-0000-4000-8000-000000000501',
    districtId: 'dream-district',
    buildingType: 'observatory',
    title: 'Saturn through a borrowed lens',
    authorDisplayName: 'Amina Hassan',
    story:
      'At nineteen I saved three months of bakery wages for a coach ticket up the dark ridge where volunteers aimed brass telescopes at the sky. When Saturn drifted cleanly into view—crisp, pale gold, impossibly real—I decided right there under the stars what I would spend my life studying.',
    category: 'achievement',
    eventYear: 2018,
    emotionTags: ['wonder', 'hope', 'joy'],
    privacy: 'public',
    featured: true,
    createdAt: '2026-11-22T23:10:00Z',
    keepsakeSvg: { kind: 'polaroid', caption: 'Ridge observatory terrace, August sky' },
  },
  {
    id: '00000000-0000-4000-8000-000000000502',
    buildingId: '10000000-0000-4000-8000-000000000502',
    districtId: 'dream-district',
    buildingType: 'observatory',
    title: 'Opening morning of the corner bookshop',
    authorDisplayName: 'Lucas Weber',
    story:
      'We painted pine shelves until midnight with sore wrists and zero certainty anyone would step inside. At nine-oh-five on Saturday morning, a retired boatbuilder bought a slim volume of coastal poems and told us the street had waited twenty years for warm lamps on this corner.',
    category: 'achievement',
    eventYear: 2025,
    emotionTags: ['hope', 'joy', 'gratitude'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-11-25T10:00:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000503',
    buildingId: '10000000-0000-4000-8000-000000000503',
    districtId: 'dream-district',
    buildingType: 'observatory',
    title: 'First bridge sketch on hotel stationery',
    authorDisplayName: 'anonymous',
    story:
      'On a sleepless night during my first out-of-town internship, I drew a tiny footbridge across a rain-soaked canal on the back of a hotel notepad. Eight years later I walked across the finished timber span with my daughter asleep on my shoulder, marveling how small sketches patiently find real wood and stone.',
    category: 'achievement',
    eventYear: 2016,
    emotionTags: ['hope', 'wonder'],
    privacy: 'anonymous',
    featured: false,
    createdAt: '2026-11-27T21:40:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000504',
    buildingId: '10000000-0000-4000-8000-000000000504',
    districtId: 'dream-district',
    buildingType: 'observatory',
    title: 'Hearing our song from a passing window',
    authorDisplayName: 'Mei & Jordan',
    story:
      'After recording four acoustic tracks in a cramped basement studio, we stepped out for fresh air and heard a neighbor down the block softly humming our chorus while watering geraniums on her sill. No concert hall later ever felt quite as magical as that unguarded afternoon echo.',
    category: 'achievement',
    eventYear: 2020,
    emotionTags: ['joy', 'wonder'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-11-30T17:15:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000505',
    buildingId: '10000000-0000-4000-8000-000000000505',
    districtId: 'dream-district',
    buildingType: 'observatory',
    title: 'Meteor shower from the flat roof',
    authorDisplayName: 'Omar Farooq',
    story:
      'Four cousins dragged wool blankets onto the flat gravel roof in mid-August and waited for the Perseids while city streetlights buzzed quietly below. Every bright streak overhead made us whisper wild predictions about where our lives would travel by thirty, half terrified and half thrilled.',
    category: 'travel',
    eventYear: 2007,
    emotionTags: ['wonder', 'hope', 'nostalgia'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-12-02T23:50:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000506',
    buildingId: '10000000-0000-4000-8000-000000000506',
    districtId: 'dream-district',
    buildingType: 'observatory',
    title: 'Finishing the marathon in steady rain',
    authorDisplayName: 'anonymous',
    story:
      'I had trained through dark January mornings with no goal beyond proving to myself I could keep a difficult promise. Crossing the painted blue finish line soaked to my laces, a volunteer draped a foil blanket over my shoulders and I cried from sheer quiet relief.',
    category: 'growth',
    eventYear: 2024,
    emotionTags: ['courage', 'achievement', 'hope'],
    privacy: 'anonymous',
    featured: false,
    createdAt: '2026-12-04T11:30:00Z',
  },

  // =========================================================================
  // THE QUIET GARDENS (5 memories — building_type: 'lake' / 'garden' / 'monument')
  // =========================================================================
  {
    id: '00000000-0000-4000-8000-000000000601',
    buildingId: '10000000-0000-4000-8000-000000000601',
    districtId: 'quiet-gardens',
    buildingType: 'lake',
    title: 'Tea on Cedar Pier at sunrise',
    authorDisplayName: 'Hannah Brooks',
    story:
      'The morning after the clinic called with reassuring test results, I drove straight to the mountain lake before work. Pale silver mist curled off the glass-calm water like breath. For an entire hour I made no plans and worried over nothing, simply listening to ripples tap against cedar planks.',
    category: 'growth',
    eventYear: 2024,
    emotionTags: ['peace', 'gratitude', 'hope'],
    privacy: 'public',
    featured: true,
    createdAt: '2026-12-05T07:20:00Z',
    keepsakeSvg: { kind: 'polaroid', caption: 'Cedar Pier, 6:10 a.m.' },
  },
  {
    id: '00000000-0000-4000-8000-000000000602',
    buildingId: '10000000-0000-4000-8000-000000000602',
    districtId: 'quiet-gardens',
    buildingType: 'garden',
    title: 'Setting down a six-year regret',
    authorDisplayName: 'Mateo Paredes',
    story:
      'I had carried sharp guilt over an unkind argument for six years until an unhurried afternoon sitting beneath the weeping willows. Watching ducks glide calmly past the reeds, I realized everyone involved had already grown softer with time—only I had forgotten to forgive myself.',
    category: 'growth',
    eventYear: 2026,
    emotionTags: ['peace', 'gratitude'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-12-06T16:45:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000603',
    buildingId: '10000000-0000-4000-8000-000000000603',
    districtId: 'quiet-gardens',
    buildingType: 'monument',
    title: 'Lanterns beside the stone waterfall',
    authorDisplayName: 'Priya Subramanian',
    story:
      'Every December our cousins gather on the damp granite steps beside the waterfall and speak one quiet thing we are thankful survived the year. Mine needed only half a breath: our worn kitchen table still had too many mismatched chairs crowded gratefully around it.',
    category: 'family',
    eventYear: 2026,
    emotionTags: ['gratitude', 'peace', 'warmth'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-12-07T20:15:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000604',
    buildingId: '10000000-0000-4000-8000-000000000604',
    districtId: 'quiet-gardens',
    buildingType: 'lake',
    title: 'Rowing without oars at twilight',
    authorDisplayName: 'Rowan Mercer',
    story:
      'Midway across the reed-lined pond we pulled the wooden oars indoors and let the old skiff drift wherever the slow current wished. Dragonflies rested along the gunwale while swallows skimmed the mirror surface, teaching me that some evenings need zero steering to feel complete.',
    category: 'other',
    eventYear: 1999,
    emotionTags: ['peace', 'wonder'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-12-08T19:05:00Z',
  },
  {
    id: '00000000-0000-4000-8000-000000000605',
    buildingId: '10000000-0000-4000-8000-000000000605',
    districtId: 'quiet-gardens',
    buildingType: 'monument',
    title: 'Bread baked from starter ten winters old',
    authorDisplayName: 'Greta Lindholm',
    story:
      'When I pulled the crusty rye loaf from the oven on a quiet Sunday morning, I remembered the neighbor who handed me two spoonfuls of sourdough starter ten winters ago before moving north. Simple kindnesses keep rising silently through ordinary kitchens long after goodbyes.',
    category: 'growth',
    eventYear: 2022,
    emotionTags: ['gratitude', 'peace', 'warmth'],
    privacy: 'public',
    featured: false,
    createdAt: '2026-12-09T09:50:00Z',
  },
];

function assembleDataset(): {
  buildings: CityBuilding[];
  memoriesById: Record<string, MemoryDetail>;
} {
  const groupedByDistrict = new Map<DistrictId, RawMemorySeed[]>();
  for (const item of RAW_MEMORIES_40) {
    const list = groupedByDistrict.get(item.districtId) ?? [];
    list.push(item);
    groupedByDistrict.set(item.districtId, list);
  }

  const buildings: CityBuilding[] = [];
  const memoriesById: Record<string, MemoryDetail> = {};

  for (const [districtId, items] of groupedByDistrict.entries()) {
    const placements = layoutDistrictBuildings(districtId, items.length);
    items.forEach((item, index) => {
      const pos = placements[index];
      buildings.push({
        id: item.buildingId,
        memoryId: item.id,
        buildingType: item.buildingType,
        districtId: item.districtId,
        posX: pos.posX,
        posZ: pos.posZ,
        rotationY: pos.rotationY,
        scale: pos.scale,
        title: item.title,
        eventYear: item.eventYear,
        category: item.category,
        emotionTags: item.emotionTags,
        privacy: item.privacy,
        featured: item.featured,
        status: 'approved',
        kind: 'memory',
        constructionStage: 5,
        isMilestone: false,
        createdAt: item.createdAt,
      });

      memoriesById[item.id] = {
        id: item.id,
        userId: null,
        authorDisplayName:
          item.privacy === 'anonymous' ? 'A visitor' : item.authorDisplayName,
        title: item.title,
        story: item.story,
        category: item.category,
        eventYear: item.eventYear,
        emotionTags: item.emotionTags,
        privacy: item.privacy,
        status: 'approved',
        kind: 'memory',
        constructionStage: 5,
        isMilestone: false,
        featured: item.featured,
        createdAt: item.createdAt,
        districtId: item.districtId,
        buildingType: item.buildingType,
        chapters: [
          {
            id: `${item.id}-companion-1`,
            memoryId: item.id,
            chapterNumber: 1,
            title: `Evening light across ${item.districtId.replace(/-/g, ' ')}`,
            text: `Passing ${item.title.toLowerCase()} years later still brings back the quiet hum of voices, damp stone steps, and amber light pooling outside this threshold.`,
            createdAt: item.createdAt,
          },
          {
            id: `${item.id}-companion-2`,
            memoryId: item.id,
            chapterNumber: 2,
            title: `Another voice who paused here (${item.eventYear + 2})`,
            text: `Someone else left a faded postcard on this doorstep remembering the same doorway in ${item.category.replace('_', ' ')}—proof that more than one life remembers this corner.`,
            createdAt: item.createdAt,
          },
        ],
        media: [
          {
            id: `20000000-0000-4000-8000-${item.id.slice(-12)}`,
            memoryId: item.id,
            mediaUrl: buildKeepsakeDataUrl(
              item.title,
              item.eventYear,
              item.keepsakeSvg?.kind ?? 'polaroid'
            ),
            mediaType: item.keepsakeSvg?.kind === 'letter' ? 'letter' : 'image',
            createdAt: item.createdAt,
          },
          {
            id: `21000000-0000-4000-8000-${item.id.slice(-12)}`,
            memoryId: item.id,
            mediaUrl: buildKeepsakeDataUrl(
              item.title,
              item.eventYear,
              item.keepsakeSvg?.kind === 'letter' ? 'polaroid' : 'letter'
            ),
            mediaType: item.keepsakeSvg?.kind === 'letter' ? 'image' : 'letter',
            createdAt: item.createdAt,
          },
        ],
      };
    });
  }

  return { buildings, memoriesById };
}

export const SEED_DATASET = assembleDataset();
export const RAW_SEED_MEMORIES = RAW_MEMORIES_40;
