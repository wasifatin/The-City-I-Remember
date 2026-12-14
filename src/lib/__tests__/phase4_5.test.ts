import { beforeEach, describe, expect, it } from 'vitest';
import { computeCityWeather } from '@/config/weatherConfig';
import { sendMagicLinkSignIn, updateProfileDisplayName } from '@/lib/api/authApi';
import {
  createMemoryAndBuilding,
  getCityBuildings,
  submitMemoryReport,
  toggleSavedMemory,
  updateOwnMemory,
} from '@/lib/api/cityApi';
import {
  addMemoryChapter,
  createAdminLandmark,
  deleteAccountAndAllData,
  exportUserMemoriesJson,
  fetchConnectedMemories,
  fetchEchoMemory,
  getAdminAuditLog,
  getAdminModerationQueue,
  getAdminReports,
  getAnnualRecapData,
  getCollections,
  getOwnerNotifications,
  getSavedStoriesWithTombstones,
  getTreeSettings,
  markUnfinishedCompleted,
  performAdminModerationAction,
  saveTreeSettings,
  searchPublicMemories,
} from '@/lib/api/phase45Api';
import type { SearchFilters } from '@/lib/api/types';

function installLocalWindow() {
  const store = new Map<string, string>();
  const storage = (): Storage => ({
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(k: string) {
      return store.get(k) ?? null;
    },
    key(i: number) {
      return Array.from(store.keys())[i] ?? null;
    },
    removeItem(k: string) {
      store.delete(k);
    },
    setItem(k: string, v: string) {
      store.set(k, v);
    },
  });
  (globalThis as unknown as { window?: { localStorage: Storage } }).window = {
    localStorage: storage(),
  };
}

const BASE_FILTERS: SearchFilters = {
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

describe('Phase 4 Search, Collections, My Memories, Tombstones & Admin', () => {
  beforeEach(() => {
    installLocalWindow();
  });

  it('searches public memories without leaking private, hidden, or rejected entries', async () => {
    const auth = await sendMagicLinkSignIn('writer@example.com');
    const user = (await updateProfileDisplayName(auth.user!.id, 'Writer'))!;

    await createMemoryAndBuilding(
      {
        category: 'growth',
        title: 'Secret Private Token Entry',
        story: 'SpecialPrivateTokenXYZ must never appear in public full-text search.',
        eventYear: 2025,
        emotionTags: ['peace'],
        buildingType: 'lake',
        districtId: 'quiet-gardens',
        privacy: 'private',
      },
      user
    );

    const leakCheck = await searchPublicMemories({
      ...BASE_FILTERS,
      query: 'SpecialPrivateTokenXYZ',
    });
    expect(leakCheck.total).toBe(0);

    const kitchenCheck = await searchPublicMemories({
      ...BASE_FILTERS,
      query: 'cardamom',
    });
    expect(kitchenCheck.items.some((i) => i.title.includes('Grandmother'))).toBe(true);

    const cols = await getCollections();
    expect(cols).toHaveLength(4);
  });

  it('supports saved story tombstones, data export, and full account cascade deletion', async () => {
    const u1 = (await updateProfileDisplayName(
      (await sendMagicLinkSignIn('owner1@example.com')).user!.id,
      'OwnerOne'
    ))!;
    const u2 = (await updateProfileDisplayName(
      (await sendMagicLinkSignIn('reader2@example.com')).user!.id,
      'ReaderTwo'
    ))!;

    const created = await createMemoryAndBuilding(
      {
        category: 'friendship',
        title: 'Afternoon Bench Talk',
        story: 'We sat under warm chestnut shade sharing roasted nuts before the late bus.',
        eventYear: 2023,
        emotionTags: ['friendship', 'peace'],
        buildingType: 'garden',
        districtId: 'garden-of-bonds',
        privacy: 'public',
      },
      u1
    );

    await toggleSavedMemory(created.memory.id, u2.id, false);

    // Owner makes memory private -> reader sees tombstone
    await updateOwnMemory(
      {
        memoryId: created.memory.id,
        title: created.memory.title,
        story: created.memory.story,
        eventYear: 2023,
        privacy: 'private',
        buildingType: 'garden',
      },
      u1
    );

    const savedForU2 = await getSavedStoriesWithTombstones([created.memory.id], u2.id);
    expect(savedForU2[0].isTombstone).toBe(true);

    const exported = await exportUserMemoriesJson(u1.id);
    expect(exported).toContain('Afternoon Bench Talk');

    await deleteAccountAndAllData(u1.id);
    const buildingsAfter = await getCityBuildings(u1.id);
    expect(buildingsAfter.some((b) => b.memoryId === created.memory.id)).toBe(false);
  });

  it('blocks non-admins from admin actions and writes audit log + owner notifications for admins', async () => {
    const regularUser = (await updateProfileDisplayName(
      (await sendMagicLinkSignIn('regular@example.com')).user!.id,
      'Regular'
    ))!;
    const adminUser = (await updateProfileDisplayName(
      (await sendMagicLinkSignIn('admin@example.com')).user!.id,
      'Caretaker'
    ))!;

    await expect(getAdminModerationQueue('all', regularUser)).rejects.toThrow(/denied/i);

    const created = await createMemoryAndBuilding(
      {
        category: 'other',
        title: 'Quiet Harbor Lamp',
        story: 'Standing by the stone pier watching small boats rock gently in gold light.',
        eventYear: 2024,
        emotionTags: ['peace'],
        buildingType: 'lighthouse',
        districtId: 'quiet-gardens',
        privacy: 'public',
      },
      regularUser
    );

    await submitMemoryReport(
      { memoryId: created.memory.id, reason: 'Needs gentle review' },
      adminUser.id
    );

    const repGroups = await getAdminReports(adminUser);
    expect(repGroups.some((r) => r.memoryId === created.memory.id)).toBe(true);

    await performAdminModerationAction(
      {
        memoryId: created.memory.id,
        action: 'hide',
        reason: 'personal_info',
        reviewNote: 'Please remove full street address.',
      },
      adminUser
    );

    const log = await getAdminAuditLog(adminUser);
    expect(log[0].action).toBe('hide');

    const notifs = await getOwnerNotifications(regularUser.id);
    expect(notifs.some((n) => n.memoryId === created.memory.id)).toBe(true);

    // Hidden memory never returns in search
    const searchAfterHide = await searchPublicMemories({
      ...BASE_FILTERS,
      query: 'Quiet Harbor Lamp',
    });
    expect(searchAfterHide.total).toBe(0);
  });
});

describe('Phase 5A & 5B Connections, Echoes, Weather, Unfinished, Tree & Recap', () => {
  beforeEach(() => {
    installLocalWindow();
  });

  it('computes constellations, echoes without repeats, and artistic weather', async () => {
    const buildings = await getCityBuildings(null);
    const first = buildings[0];

    const connections = await fetchConnectedMemories(first.memoryId, buildings);
    expect(connections.length).toBeGreaterThan(0);
    expect(connections.length).toBeLessThanOrEqual(5);

    const echo1 = await fetchEchoMemory(first.memoryId, [], buildings);
    expect(echo1).not.toBeNull();
    const echo2 = await fetchEchoMemory(first.memoryId, [echo1!.memoryId], buildings);
    expect(echo2?.memoryId).not.toBe(echo1?.memoryId);

    const weather = computeCityWeather([['nostalgia'], ['nostalgia'], ['nostalgia'], ['peace']]);
    expect(weather.dominant).toBe('nostalgia');
    expect(computeCityWeather([['nostalgia'], ['peace']]).dominant).toBe('mixed');
  });

  it('advances Unfinished Building stages, keeps Tree visibility OFF by default, and builds Annual Recap', async () => {
    const admin = (await updateProfileDisplayName(
      (await sendMagicLinkSignIn('admin@example.com')).user!.id,
      'Caretaker'
    ))!;

    const treeDefaults = await getTreeSettings(admin.id);
    expect(treeDefaults.isPublic).toBe(false);

    await saveTreeSettings(admin.id, { isPublic: true });
    expect((await getTreeSettings(admin.id)).isPublic).toBe(true);

    const unfinished = await createMemoryAndBuilding(
      {
        kind: 'unfinished',
        category: 'growth',
        title: 'Write My Grandfather’s Sea Stories',
        story: 'Started gathering cassette tapes from his wooden trunk.',
        eventYear: 2026,
        emotionTags: ['hope'],
        buildingType: 'monument',
        districtId: 'dream-district',
        privacy: 'public',
      },
      admin
    );
    expect(unfinished.building.constructionStage).toBe(0);

    const stage1 = await addMemoryChapter(
      unfinished.memory.id,
      'Transcribed Tape One',
      'Heard him laugh about his first winter ship.',
      admin
    );
    expect(stage1).toBe(1);

    await markUnfinishedCompleted(unfinished.memory.id, admin);

    const buildings = await getCityBuildings(admin.id);
    await createAdminLandmark(
      {
        year: 2026,
        title: 'The 2026 Harbor Obelisk',
        inscription: 'For every story raised in twilight.',
        districtId: 'quiet-gardens',
      },
      admin,
      buildings
    );

    const recap = await getAnnualRecapData(2026, admin.id);
    expect(recap.totalMemories).toBeGreaterThan(0);
    expect(recap.landmarks.some((l) => l.title === 'The 2026 Harbor Obelisk')).toBe(true);
    expect(recap.personal?.memoriesAdded).toBe(1);
  });
});
