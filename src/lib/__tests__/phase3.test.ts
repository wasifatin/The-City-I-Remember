import { beforeEach, describe, expect, it } from 'vitest';
import {
  getCurrentSessionUser,
  sendMagicLinkSignIn,
  signOutSession,
  startGoogleOAuthSignIn,
  updateProfileDisplayName,
} from '@/lib/api/authApi';
import {
  addElementMemoryNote,
  attachPhotoToMemory,
  createMemoryAndBuilding,
  deleteOwnMemory,
  getCityBuildings,
  getMemory,
  getSavedMemoryIds,
  removePhotoFromMemory,
  submitMemoryReport,
  toggleSavedMemory,
  updateOwnMemory,
} from '@/lib/api/cityApi';
import { createBuildingBlueprints } from '@/components/city/buildingBlueprints';
import {
  buildCitizenActors,
  buildCyclistActors,
  HARBOR_STATIONS,
  RAIL_CONTROL_POINTS,
  sampleStationShuttle,
} from '@/components/city/LivingWorldProps';
import { DISTRICT_FOOTPRINTS } from '@/config/cityDistricts';
import {
  BASE_CITY_BRIDGES,
  computeBridgeDeckY,
  computeBridgeEndpoints,
  getAllPlotAnchors,
} from '@/config/expansionPlots';
import { findNextFreeBuildingSlot } from '@/lib/cityLayout';
import { SEED_DATASET } from '@/data/seedDataset';

function installBrowserMocks() {
  const localMap = new Map<string, string>();
  const storage = (): Storage => ({
    get length() {
      return localMap.size;
    },
    clear() {
      localMap.clear();
    },
    getItem(k: string) {
      return localMap.get(k) ?? null;
    },
    key(i: number) {
      return Array.from(localMap.keys())[i] ?? null;
    },
    removeItem(k: string) {
      localMap.delete(k);
    },
    setItem(k: string, v: string) {
      localMap.set(k, v);
    },
  });

  (globalThis as unknown as { window?: { localStorage: Storage } }).window = {
    localStorage: storage(),
  };
}

describe('Phase 3 Authentication & Profile Flow', () => {
  beforeEach(() => {
    installBrowserMocks();
  });

  it('supports magic-link and Google sign-in, session persistence, display name update, and sign-out', async () => {
    expect(await getCurrentSessionUser()).toBeNull();

    const magic = await sendMagicLinkSignIn('reader@example.com');
    expect(magic.user?.email).toBe('reader@example.com');

    const persisted = await getCurrentSessionUser();
    expect(persisted?.id).toBe(magic.user?.id);

    const renamed = await updateProfileDisplayName(persisted!.id, 'Clara S.');
    expect(renamed?.username).toBe('Clara S.');
    expect(renamed?.needsDisplayNamePrompt).toBe(false);

    await signOutSession();
    expect(await getCurrentSessionUser()).toBeNull();

    const google = await startGoogleOAuthSignIn();
    expect(google.user?.email).toBe('traveler@local.city');
  });
});

describe('Phase 3 Placement, Rate Limit, Privacy, Edit & Delete', () => {
  beforeEach(() => {
    installBrowserMocks();
  });

  it('places new buildings deterministically without overlapping existing city or overflow lots', () => {
    const existing = [...SEED_DATASET.buildings];
    for (let i = 0; i < 20; i += 1) {
      const slot = findNextFreeBuildingSlot('quiet-gardens', existing, `overflow-${i}`);
      for (const b of existing.filter((x) => x.districtId === 'quiet-gardens')) {
        const dist = Math.hypot(b.posX - slot.posX, b.posZ - slot.posZ);
        expect(dist).toBeGreaterThanOrEqual(2.74);
      }
      existing.push({
        ...SEED_DATASET.buildings[0],
        id: `test-${i}`,
        districtId: 'quiet-gardens',
        posX: slot.posX,
        posZ: slot.posZ,
      });
    }
  });

  it('enforces input validation, private/anonymous privacy isolation, save, edit, delete, and 5/day limit', async () => {
    const auth = await sendMagicLinkSignIn('creator@example.com');
    const user = (await updateProfileDisplayName(auth.user!.id, 'Evelyn'))!;

    // Reject too-short title
    await expect(
      createMemoryAndBuilding(
        {
          category: 'childhood',
          title: 'A',
          story: 'Long enough story for testing validation.',
          eventYear: 2010,
          emotionTags: ['nostalgia'],
          buildingType: 'house',
          districtId: 'childhood-lane',
          privacy: 'anonymous',
        },
        user
      )
    ).rejects.toThrow();

    // Create anonymous memory
    const createdAnon = await createMemoryAndBuilding(
      {
        category: 'childhood',
        title: 'Porch Lantern in July',
        story: 'Moths circled the yellow porch bulb while warm wind carried pine resin down the lane.',
        eventYear: 2006,
        emotionTags: ['nostalgia', 'peace'],
        buildingType: 'house',
        districtId: 'childhood-lane',
        privacy: 'anonymous',
      },
      user
    );

    // Non-owner cannot see userId or author name
    const strangerRead = await getMemory(createdAnon.memory.id, 'other-stranger');
    expect(strangerRead.userId).toBeNull();
    expect(strangerRead.authorDisplayName).toBe('A visitor');

    // Create private memory
    const createdPrivate = await createMemoryAndBuilding(
      {
        category: 'growth',
        title: 'Quiet Journal Note',
        story: 'A private promise written strictly for myself before autumn begins.',
        eventYear: 2025,
        emotionTags: ['hope'],
        buildingType: 'lake',
        districtId: 'quiet-gardens',
        privacy: 'private',
      },
      user
    );

    const strangerBuildings = await getCityBuildings('other-stranger');
    expect(strangerBuildings.some((b) => b.memoryId === createdPrivate.memory.id)).toBe(false);

    const ownerBuildings = await getCityBuildings(user.id);
    expect(ownerBuildings.some((b) => b.memoryId === createdPrivate.memory.id)).toBe(true);

    // Save & Report
    const nowSaved = await toggleSavedMemory(createdAnon.memory.id, user.id, false);
    expect(nowSaved).toBe(true);
    expect(await getSavedMemoryIds(user.id)).toContain(createdAnon.memory.id);

    const reportRes = await submitMemoryReport(
      { memoryId: createdAnon.memory.id, reason: 'Needs gentle review' },
      user.id
    );
    expect(reportRes.submittedToDatabase).toBe(true);

    // Owner Edit
    await updateOwnMemory(
      {
        memoryId: createdAnon.memory.id,
        title: 'Updated Porch Lantern',
        story: 'Moths circled the yellow porch bulb while summer crickets sang across the garden.',
        eventYear: 2007,
        privacy: 'public',
        buildingType: 'cafe',
      },
      user
    );
    const updatedRead = await getMemory(createdAnon.memory.id, user.id);
    expect(updatedRead.title).toBe('Updated Porch Lantern');
    expect(updatedRead.buildingType).toBe('cafe');

    // Owner Delete cleans up building & memory
    await deleteOwnMemory(createdAnon.memory.id, user.id);
    const afterDelete = await getCityBuildings(user.id);
    expect(afterDelete.some((b) => b.memoryId === createdAnon.memory.id)).toBe(false);

    // Daily rate limit (5 memories max per 24h; 2 already exist for `user`)
    for (let i = 0; i < 4; i += 1) {
      await createMemoryAndBuilding(
        {
          category: 'other',
          title: `Daily Entry ${i}`,
          story: 'Ten+ characters long valid memory story here.',
          eventYear: 2024,
          emotionTags: ['peace'],
          buildingType: 'monument',
          districtId: 'quiet-gardens',
          privacy: 'public',
        },
        user
      );
    }

    await expect(
      createMemoryAndBuilding(
        {
          category: 'other',
          title: 'Sixth Memory Today',
          story: 'This sixth submission in 24 hours should hit the friendly rate limit.',
          eventYear: 2024,
          emotionTags: ['peace'],
          buildingType: 'monument',
          districtId: 'quiet-gardens',
          privacy: 'public',
        },
        user
      )
    ).rejects.toThrow(/five memories today/i);
  });

  it('links and locks Gmail account, attaches selective place photos, and builds all BD cultural 3D blueprints', async () => {
    const gmailAuth = await startGoogleOAuthSignIn('bangla.owner@gmail.com', {
      lockToGmailOnly: true,
    });
    expect(gmailAuth.user?.email).toBe('bangla.owner@gmail.com');

    await expect(sendMagicLinkSignIn('stranger@example.com')).rejects.toThrow(/linked exclusively/i);

    const targetMemoryId = SEED_DATASET.buildings[0].memoryId;
    const attached = await attachPhotoToMemory(targetMemoryId, gmailAuth.user!, {
      dataUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=',
    });
    const refreshed = await getMemory(targetMemoryId, gmailAuth.user!.id);
    expect(refreshed.media.some((m) => m.id === attached.id)).toBe(true);

    await removePhotoFromMemory(targetMemoryId, attached.id, gmailAuth.user!);
    const afterRemove = await getMemory(targetMemoryId, gmailAuth.user!.id);
    expect(afterRemove.media.some((m) => m.id === attached.id)).toBe(false);

    const bps = createBuildingBlueprints();
    for (const key of [
      'lantern',
      'fountain',
      'mosque',
      'college',
      'university',
      'playground',
      'bazaar',
      'shaheed_monument',
    ] as const) {
      expect(bps[key].walls.getAttribute('position').count).toBeGreaterThan(24);
      expect(bps[key].roof.getAttribute('position').count).toBeGreaterThan(12);
    }

    // Verify any living world element (lamplight, mosque, train) has multiple memories + multi-page photo album
    const lampMem = await getMemory('elem-lantern-0', gmailAuth.user!.id);
    expect(lampMem.title).toContain('#1');
    expect((lampMem.chapters ?? []).length).toBeGreaterThanOrEqual(3);
    expect(lampMem.media.length).toBeGreaterThanOrEqual(2);
    const mosqueMem = await getMemory('elem-mosque-quiet', gmailAuth.user!.id);
    expect(mosqueMem.buildingType).toBe('mosque');
    expect((mosqueMem.chapters ?? []).length).toBeGreaterThanOrEqual(3);
    const trainMem = await getMemory('elem-train-express', gmailAuth.user!.id);
    expect(trainMem.buildingType).toBe('station');

    // Attaching multiple photos preserves and extends the album book
    await attachPhotoToMemory('elem-mosque-quiet', gmailAuth.user!, {
      dataUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=',
    });
    const mosqueWithAddedPhoto = await getMemory('elem-mosque-quiet', gmailAuth.user!.id);
    expect(mosqueWithAddedPhoto.media.length).toBeGreaterThanOrEqual(3);

    await addElementMemoryNote('elem-lantern-0', gmailAuth.user!, {
      title: 'Late study walk',
      text: 'This corner lamp stayed lit through December fog while walking home.',
    });
    const updatedLamp = await getMemory('elem-lantern-0', gmailAuth.user!.id);
    expect(updatedLamp.chapters?.some((c) => c.title.includes('Late study walk'))).toBe(true);
    Object.values(bps).forEach((bp) => {
      bp.walls.dispose();
      bp.roof.dispose();
      bp.windows.dispose();
      bp.accent?.dispose();
    });
  });

  it('keeps road-following citizens collision-free, supports house entry/talking, and runs two-way separate harbor rail', () => {
    const actors = buildCitizenActors(SEED_DATASET.buildings);
    expect(actors.length).toBeGreaterThanOrEqual(12);
    expect(actors.some((a) => a.segments.some((s) => s.mode === 'talk'))).toBe(true);
    expect(actors.some((a) => a.segments.some((s) => s.mode === 'enter_door'))).toBe(true);
    expect(actors.some((a) => a.segments.some((s) => s.mode === 'inside'))).toBe(true);

    // Sample walking positions along every 'walk' segment against fountains & unrelated buildings
    const fountains = [
      { x: 0, z: -1.4, minR: 1.95 },
      { x: -1, z: 14, minR: 2.25 },
    ];
    for (const actor of actors) {
      for (const seg of actor.segments) {
        if (seg.mode !== 'walk') continue;
        for (let step = 0; step <= 8; step += 1) {
          const f = step / 8;
          const x = seg.from[0] + (seg.to[0] - seg.from[0]) * f;
          const z = seg.from[1] + (seg.to[1] - seg.from[1]) * f;
          for (const fnt of fountains) {
            expect(Math.hypot(x - fnt.x, z - fnt.z)).toBeGreaterThanOrEqual(fnt.minR);
          }
          // Citizen stays outside solid center cores of buildings (doorstep paths end ~0.92m out)
          for (const b of SEED_DATASET.buildings) {
            expect(Math.hypot(x - b.posX, z - b.posZ)).toBeGreaterThanOrEqual(0.75);
          }
        }
      }
    }

    // Separate inter-station harbor railway stays outside every island seawall and reverses two-way cleanly
    expect(HARBOR_STATIONS.length).toBe(4);
    for (const pt of RAIL_CONTROL_POINTS) {
      for (const fp of Object.values(DISTRICT_FOOTPRINTS)) {
        expect(Math.hypot(pt.x - fp.centerX, pt.z - fp.centerZ)).toBeGreaterThanOrEqual(
          fp.radius + 1.4
        );
      }
    }
    const outbound = sampleStationShuttle(8, 44, 0);
    const inbound = sampleStationShuttle(30, 44, 0);
    expect(outbound.forward).toBe(true);
    expect(inbound.forward).toBe(false);
    expect(sampleStationShuttle(1, 44, 0).dockedAtStop).toBe(0);
    expect(sampleStationShuttle(21.5, 44, 0).dockedAtStop).toBe(3);

    // Every plot (including The Grove & Plaza) connects with arched bridges, and cyclists ride collision-free
    expect(BASE_CITY_BRIDGES.length).toBeGreaterThanOrEqual(15);
    expect(BASE_CITY_BRIDGES.some((br) => br.toPlotId === 'grove')).toBe(true);
    expect(computeBridgeDeckY([0, 0], [10, 0], 0.5)).toBeGreaterThan(0.45);

    const cyclists = buildCyclistActors();
    expect(cyclists.length).toBeGreaterThanOrEqual(3);
    for (const cyc of cyclists) {
      for (const seg of cyc.segments) {
        for (let step = 0; step <= 8; step += 1) {
          const f = step / 8;
          const x = seg.from[0] + (seg.to[0] - seg.from[0]) * f;
          const z = seg.from[1] + (seg.to[1] - seg.from[1]) * f;
          for (const fnt of fountains) {
            expect(Math.hypot(x - fnt.x, z - fnt.z)).toBeGreaterThanOrEqual(fnt.minR);
          }
          for (const b of SEED_DATASET.buildings) {
            expect(Math.hypot(x - b.posX, z - b.posZ)).toBeGreaterThanOrEqual(0.75);
          }
        }
      }
    }

    // Custom plot + bridge endpoints & dynamic bridge travelers
    const customPlot = {
      id: 'site-sundarbans-shoal',
      name: 'Sundarbans Shoal',
      centerX: -15.5,
      centerZ: 33.2,
      radius: 5.8,
      accentColor: '#F4C86A',
      lightColor: '#F4C86A',
      subtitle: 'Quiet mangroves beside the southern harbor bay',
      createdAt: '2026-12-12T00:00:00Z',
    };
    const anchors = getAllPlotAnchors([customPlot]);
    const a = anchors.find((x) => x.id === 'site-sundarbans-shoal')!;
    const b = anchors.find((x) => x.id === 'grove')!;
    const span = computeBridgeEndpoints(a, b);
    const customBridge = {
      id: 'test-bridge-1',
      fromPlotId: a.id,
      toPlotId: b.id,
      from: span.from,
      to: span.to,
      style: 'stone' as const,
    };
    expect(buildCitizenActors(SEED_DATASET.buildings, [customBridge]).length).toBeGreaterThan(
      actors.length
    );
    expect(buildCyclistActors([customBridge]).length).toBeGreaterThan(cyclists.length);
  });
});
