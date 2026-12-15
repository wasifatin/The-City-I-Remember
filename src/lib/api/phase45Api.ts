import { detectCrisisSignals, STARTER_COLLECTIONS } from '@/config/collectionsConfig';
import { SEED_DATASET } from '@/data/seedDataset';
import {
  getLocalConnectionsForMemory,
  pickLocalEcho,
} from '@/lib/similarity';
import { findNextFreeBuildingSlot } from '@/lib/cityLayout';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  AUTO_APPROVE,
  readLocalUserData,
  writeLocalUserData,
} from '@/lib/api/cityApi';
import type {
  AnnualRecapData,
  AuthUser,
  BuildingType,
  CityBuilding,
  CityLandmark,
  CollectionInfo,
  DistrictId,
  EchoResult,
  MemoryCategory,
  MemoryChapter,
  MemoryConnectionItem,
  MemoryDetail,
  MemoryStatus,
  ModerationAuditEntry,
  ModerationQueueItem,
  ModerationStats,
  OwnerNotification,
  ReportGroup,
  SearchFilters,
  SearchResultItem,
  TreeSettings,
} from '@/lib/api/types';

// Rate limit for Echoes per session
const echoTimestampQueue: number[] = [];

function getApprovedLocalAndSeedMemories(): MemoryDetail[] {
  const local = readLocalUserData();
  const overrides = local.seedOverrides ?? {};

  const seedApproved = Object.values(SEED_DATASET.memoriesById)
    .map((m) => {
      const ov = overrides[m.id];
      return ov ? { ...m, ...ov } : m;
    })
    .filter((m) => m.status === 'approved' && m.privacy !== 'private');

  return seedApproved;
}

// ============================================================================
// PHASE 4: FULL-TEXT SEARCH, DISCOVER & ARCHIVE COLLECTIONS
// ============================================================================

function filterAndSortMemories(
  pool: MemoryDetail[],
  filters: SearchFilters,
  page: number,
  pageSize: number
): { items: SearchResultItem[]; total: number } {
  const collection =
    filters.collectionId !== 'all'
      ? STARTER_COLLECTIONS.find((c) => c.id === filters.collectionId)
      : undefined;

  const qTerms = filters.query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const filtered = pool.filter((m) => {
    if (collection && !collection.memoryIds.includes(m.id)) return false;
    if (filters.category !== 'all' && m.category !== filters.category) return false;
    if (filters.districtId !== 'all' && m.districtId !== filters.districtId) return false;
    if (m.eventYear < filters.yearMin || m.eventYear > filters.yearMax) return false;
    if (
      filters.emotionTag !== 'all' &&
      !m.emotionTags.some((t) => t.toLowerCase() === filters.emotionTag.toLowerCase())
    ) {
      return false;
    }
    if (filters.buildingType !== 'all' && m.buildingType !== filters.buildingType) return false;

    if (qTerms.length > 0) {
      const hay = `${m.title} ${m.story} ${m.category} ${m.eventYear} ${m.emotionTags.join(' ')}`.toLowerCase();
      return qTerms.every((term) => hay.includes(term));
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (filters.sort === 'oldest_event') return a.eventYear - b.eventYear;
    if (filters.sort === 'random') {
      const ha = (a.title.length * 31 + a.eventYear) % 97;
      const hb = (b.title.length * 31 + b.eventYear) % 97;
      return ha - hb;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  const items = sorted.slice(page * pageSize, (page + 1) * pageSize).map((m) => ({
    id: m.id,
    title: m.title,
    excerpt: m.story.slice(0, 220),
    category: m.category,
    eventYear: m.eventYear,
    emotionTags: m.emotionTags,
    privacy: m.privacy,
    featured: m.featured,
    kind: m.kind,
    createdAt: m.createdAt,
    districtId: m.districtId,
    buildingType: m.buildingType,
    mediaUrl: m.media[0]?.mediaUrl,
  }));

  return { items, total: sorted.length };
}

export async function searchPublicMemories(
  filters: SearchFilters,
  page = 0,
  pageSize = 16,
  userId?: string | null
): Promise<{ items: SearchResultItem[]; total: number }> {
  if (userId) {
    const mine = (await getMyMemoriesList(userId)).filter(
      (m) => m.status !== 'rejected' && m.status !== 'hidden'
    );
    return filterAndSortMemories(mine, filters, page, pageSize);
  }

  const collection =
    filters.collectionId !== 'all'
      ? STARTER_COLLECTIONS.find((c) => c.id === filters.collectionId)
      : undefined;

  // Logged-out overview stays scoped strictly to the curated demo memories.
  if (!userId) {
    return filterAndSortMemories(getApprovedLocalAndSeedMemories(), filters, page, pageSize);
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('search_public_memories', {
      p_query: filters.query.trim() || null,
      p_category: filters.category === 'all' ? null : filters.category,
      p_district_id: filters.districtId === 'all' ? null : filters.districtId,
      p_year_min: filters.yearMin,
      p_year_max: filters.yearMax,
      p_emotion_tag: filters.emotionTag === 'all' ? null : filters.emotionTag,
      p_building_type: filters.buildingType === 'all' ? null : filters.buildingType,
      p_sort: filters.sort,
      p_limit: collection ? 60 : pageSize,
      p_offset: collection ? 0 : page * pageSize,
    });

    if (!error && data) {
      let rows = (data as Record<string, unknown>[]).map((r) => ({
        id: r.id as string,
        title: r.title as string,
        excerpt: r.excerpt as string,
        category: r.category as MemoryCategory,
        eventYear: r.event_year as number,
        emotionTags: (r.emotion_tags as string[]) ?? [],
        privacy: r.privacy as MemoryDetail['privacy'],
        featured: Boolean(r.featured),
        createdAt: r.created_at as string,
        districtId: r.district_id as DistrictId,
        buildingType: r.building_type as BuildingType,
      }));
      let total = Number((data[0] as { total_count?: number } | undefined)?.total_count ?? rows.length);

      if (collection) {
        const set = new Set(collection.memoryIds);
        rows = rows.filter((r) => set.has(r.id));
        total = rows.length;
        rows = rows.slice(page * pageSize, (page + 1) * pageSize);
      }

      return { items: rows, total };
    }
  }

  return filterAndSortMemories(getApprovedLocalAndSeedMemories(), filters, page, pageSize);
}

export async function getCollections(): Promise<CollectionInfo[]> {
  if (isSupabaseConfigured && supabase) {
    const [{ data: cols }, { data: links }] = await Promise.all([
      supabase.from('collections').select('id, title, description').order('sort_order'),
      supabase.from('collection_memories').select('collection_id, memory_id'),
    ]);

    if (cols && cols.length > 0) {
      return cols.map((c) => ({
        id: c.id as string,
        title: c.title as string,
        description: c.description as string,
        memoryIds: (links ?? [])
          .filter((l) => l.collection_id === c.id)
          .map((l) => l.memory_id as string),
      }));
    }
  }
  return STARTER_COLLECTIONS;
}

export async function getDiscoverFeed(
  tab: 'featured' | 'recent',
  limit = 8,
  offset = 0,
  userId?: string | null
): Promise<{ items: SearchResultItem[]; hasMore: boolean }> {
  if (userId) {
    const mine = (await getMyMemoriesList(userId))
      .filter((m) => m.status !== 'rejected' && m.status !== 'hidden')
      .filter((m) => (tab === 'featured' ? m.featured || m.isMilestone : true))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const items = mine.slice(offset, offset + limit).map((m) => ({
      id: m.id,
      title: m.title,
      excerpt: m.story.slice(0, 180),
      category: m.category,
      eventYear: m.eventYear,
      emotionTags: m.emotionTags,
      privacy: m.privacy,
      featured: m.featured,
      createdAt: m.createdAt,
      districtId: m.districtId,
      buildingType: m.buildingType,
      mediaUrl: m.media[0]?.mediaUrl,
    }));
    return { items, hasMore: offset + limit < mine.length };
  }

  const pool = getApprovedLocalAndSeedMemories();
  const filtered =
    tab === 'featured' ? pool.filter((m) => m.featured) : pool;

  const sorted = [...filtered].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  if (isSupabaseConfigured && supabase) {
    const seedIds = Object.keys(SEED_DATASET.memoriesById);
    let query = supabase
      .from('public_memories')
      .select(
        'id, title, story, category, event_year, emotion_tags, privacy, featured, created_at'
      )
      .in('id', seedIds)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit);

    if (tab === 'featured') {
      query = query.eq('featured', true);
    }

    const { data } = await query;
    if (data && data.length > 0) {
      const ids = data.map((d) => d.id as string);
      const { data: blds } = await supabase
        .from('buildings')
        .select('memory_id, district_id, building_type')
        .in('memory_id', ids);
      const bMap = new Map(
        (blds ?? []).map((b) => [
          b.memory_id as string,
          { districtId: b.district_id as DistrictId, buildingType: b.building_type as BuildingType },
        ])
      );

      const items = data.slice(0, limit).map((r) => {
        const b = bMap.get(r.id as string);
        return {
          id: r.id as string,
          title: r.title as string,
          excerpt: (r.story as string).slice(0, 180),
          category: r.category as MemoryCategory,
          eventYear: r.event_year as number,
          emotionTags: (r.emotion_tags as string[]) ?? [],
          privacy: r.privacy as MemoryDetail['privacy'],
          featured: Boolean(r.featured),
          createdAt: r.created_at as string,
          districtId: b?.districtId ?? 'childhood-lane',
          buildingType: b?.buildingType ?? 'house',
        };
      });
      return { items, hasMore: data.length > limit };
    }
  }

  const pageItems = sorted.slice(offset, offset + limit).map((m) => ({
    id: m.id,
    title: m.title,
    excerpt: m.story.slice(0, 180),
    category: m.category,
    eventYear: m.eventYear,
    emotionTags: m.emotionTags,
    privacy: m.privacy,
    featured: m.featured,
    createdAt: m.createdAt,
    districtId: m.districtId,
    buildingType: m.buildingType,
    mediaUrl: m.media[0]?.mediaUrl,
  }));

  return { items: pageItems, hasMore: offset + limit < sorted.length };
}

// ============================================================================
// PHASE 4: MY MEMORIES, TOMBSTONES, NOTIFICATIONS, DATA EXPORT & ACCOUNT DELETE
// ============================================================================

export async function getMyMemoriesList(userId: string): Promise<MemoryDetail[]> {
  if (isSupabaseConfigured && supabase) {
    const { data: memRows, error } = await supabase
      .from('memories')
      .select(
        'id, user_id, title, story, category, event_year, emotion_tags, privacy, status, kind, is_milestone, featured, review_note, care_flagged, created_at'
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);
    const ids = (memRows ?? []).map((r) => r.id as string);
    if (ids.length === 0) return [];

    const [{ data: blds }, { data: chaps }] = await Promise.all([
      supabase
        .from('buildings')
        .select('memory_id, district_id, building_type, construction_stage')
        .in('memory_id', ids),
      supabase
        .from('memory_chapters')
        .select('*')
        .in('memory_id', ids)
        .order('chapter_number', { ascending: true }),
    ]);

    const bMap = new Map((blds ?? []).map((b) => [b.memory_id as string, b]));
    const cMap = new Map<string, MemoryChapter[]>();
    for (const c of chaps ?? []) {
      const list = cMap.get(c.memory_id as string) ?? [];
      list.push({
        id: c.id as string,
        memoryId: c.memory_id as string,
        chapterNumber: c.chapter_number as number,
        title: c.title as string,
        text: c.text as string,
        createdAt: c.created_at as string,
      });
      cMap.set(c.memory_id as string, list);
    }

    return (memRows ?? []).map((row) => {
      const b = bMap.get(row.id as string);
      return {
        id: row.id as string,
        userId,
        authorDisplayName: 'You',
        isOwner: true,
        title: row.title as string,
        story: row.story as string,
        category: row.category as MemoryCategory,
        eventYear: row.event_year as number,
        emotionTags: (row.emotion_tags as string[]) ?? [],
        privacy: row.privacy as MemoryDetail['privacy'],
        status: row.status as MemoryStatus,
        kind: (row.kind as MemoryDetail['kind']) ?? 'memory',
        constructionStage: Number(b?.construction_stage ?? 5),
        isMilestone: Boolean(row.is_milestone),
        featured: Boolean(row.featured),
        reviewNote: (row.review_note as string | null) ?? null,
        careFlagged: Boolean(row.care_flagged),
        createdAt: row.created_at as string,
        districtId: (b?.district_id as DistrictId) ?? 'childhood-lane',
        buildingType: (b?.building_type as BuildingType) ?? 'house',
        media: [],
        chapters: cMap.get(row.id as string) ?? [],
      };
    });
  }

  const local = readLocalUserData();
  return local.memories
    .filter((m) => m.userId === userId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export interface SavedStoryEntry {
  memoryId: string;
  isTombstone: boolean;
  memory?: MemoryDetail;
}

export async function getSavedStoriesWithTombstones(
  savedIds: string[],
  userId: string
): Promise<SavedStoryEntry[]> {
  const results: SavedStoryEntry[] = [];
  for (const id of savedIds) {
    if (isSupabaseConfigured && supabase) {
      const { data: pub } = await supabase
        .from('public_memories')
        .select('id, title, story, category, event_year, emotion_tags, privacy, status, featured, created_at')
        .eq('id', id)
        .maybeSingle();

      if (!pub) {
        results.push({ memoryId: id, isTombstone: true });
        continue;
      }
      const { data: bld } = await supabase
        .from('buildings')
        .select('district_id, building_type')
        .eq('memory_id', id)
        .maybeSingle();

      results.push({
        memoryId: id,
        isTombstone: false,
        memory: {
          id: pub.id as string,
          userId: null,
          authorDisplayName: pub.privacy === 'anonymous' ? 'A visitor' : 'Resident',
          title: pub.title as string,
          story: pub.story as string,
          category: pub.category as MemoryCategory,
          eventYear: pub.event_year as number,
          emotionTags: (pub.emotion_tags as string[]) ?? [],
          privacy: pub.privacy as MemoryDetail['privacy'],
          status: pub.status as MemoryStatus,
          featured: Boolean(pub.featured),
          createdAt: pub.created_at as string,
          districtId: (bld?.district_id as DistrictId) ?? 'childhood-lane',
          buildingType: (bld?.building_type as BuildingType) ?? 'house',
          media: [],
        },
      });
      continue;
    }

    const seed = SEED_DATASET.memoriesById[id];
    const local = readLocalUserData();
    const ov = local.seedOverrides?.[id];
    if (seed && (!ov?.status || ov.status === 'approved')) {
      results.push({ memoryId: id, isTombstone: false, memory: ov ? { ...seed, ...ov } : seed });
      continue;
    }

    const localMem = local.memories.find((m) => m.id === id);
    if (
      !localMem ||
      (localMem.privacy === 'private' && localMem.userId !== userId) ||
      (localMem.status !== 'approved' && localMem.userId !== userId)
    ) {
      results.push({ memoryId: id, isTombstone: true });
    } else {
      results.push({
        memoryId: id,
        isTombstone: false,
        memory: {
          ...localMem,
          authorDisplayName:
            localMem.privacy === 'anonymous' ? 'A visitor' : localMem.authorDisplayName,
        },
      });
    }
  }
  return results;
}

export async function getOwnerNotifications(userId: string): Promise<OwnerNotification[]> {
  if (isSupabaseConfigured && supabase) {
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20);
    return (data ?? []).map((n) => ({
      id: n.id as string,
      userId: n.user_id as string,
      memoryId: (n.memory_id as string | null) ?? null,
      kind: n.kind as string,
      title: n.title as string,
      body: n.body as string,
      readAt: (n.read_at as string | null) ?? null,
      createdAt: n.created_at as string,
    }));
  }

  const local = readLocalUserData();
  return (local.notifications ?? []).filter((n) => n.userId === userId);
}

export async function markNotificationsRead(userId: string): Promise<void> {
  const now = new Date().toISOString();
  if (isSupabaseConfigured && supabase) {
    await supabase
      .from('notifications')
      .update({ read_at: now })
      .eq('user_id', userId)
      .is('read_at', null);
    return;
  }

  const local = readLocalUserData();
  writeLocalUserData({
    ...local,
    notifications: (local.notifications ?? []).map((n) =>
      n.userId === userId && !n.readAt ? { ...n, readAt: now } : n
    ),
  });
}

export async function exportUserMemoriesJson(userId: string): Promise<string> {
  const memories = await getMyMemoriesList(userId);
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      project: 'The City I Remember',
      memories,
    },
    null,
    2
  );
}

export async function deleteAccountAndAllData(userId: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { data: paths, error } = await supabase.rpc('delete_own_account');
    if (error) throw new Error(error.message);
    if (Array.isArray(paths) && paths.length > 0) {
      await supabase.storage
        .from('memory-media')
        .remove(paths as string[])
        .catch(() => undefined);
    }
    return;
  }

  const local = readLocalUserData();
  const ownedIds = new Set(local.memories.filter((m) => m.userId === userId).map((m) => m.id));
  const nextSaved = { ...local.savedByUser };
  delete nextSaved[userId];
  const nextTrees = { ...(local.treeSettingsByUser ?? {}) };
  delete nextTrees[userId];
  const nextIdem: Record<string, { memoryId: string; buildingId: string }> = {};
  for (const [k, v] of Object.entries(local.idempotencyRecords ?? {})) {
    if (!k.startsWith(`${userId}:`)) nextIdem[k] = v;
  }
  writeLocalUserData({
    ...local,
    memories: local.memories.filter((m) => m.userId !== userId),
    buildings: local.buildings.filter((b) => !ownedIds.has(b.memoryId)),
    savedByUser: nextSaved,
    treeSettingsByUser: nextTrees,
    idempotencyRecords: nextIdem,
    notifications: (local.notifications ?? []).filter((n) => n.userId !== userId),
  });
}

// ============================================================================
// PHASE 4: ADMIN MODERATION DASHBOARD & AUDIT LOG
// ============================================================================

export async function getAdminModerationQueue(
  statusFilter: MemoryStatus | 'all',
  adminUser: AuthUser
): Promise<ModerationQueueItem[]> {
  if (!adminUser.isAdmin) throw new Error('Access denied.');

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('admin_moderation_queue', {
      p_status: statusFilter === 'all' ? null : statusFilter,
    });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: Record<string, unknown>) => ({
      id: r.id as string,
      title: r.title as string,
      story: r.story as string,
      category: r.category as MemoryCategory,
      eventYear: r.event_year as number,
      emotionTags: (r.emotion_tags as string[]) ?? [],
      privacy: r.privacy as MemoryDetail['privacy'],
      status: r.status as MemoryStatus,
      featured: Boolean(r.featured),
      reviewNote: (r.review_note as string | null) ?? null,
      careFlagged: Boolean(r.care_flagged) || detectCrisisSignals(`${r.title} ${r.story}`),
      createdAt: r.created_at as string,
      districtId: r.district_id as DistrictId,
      buildingType: r.building_type as BuildingType,
      authorId: (r.author_id as string | null) ?? null,
      authorUsername: (r.author_username as string | null) ?? 'Seed / Unlinked',
    }));
  }

  const local = readLocalUserData();
  const overrides = local.seedOverrides ?? {};
  const combined: MemoryDetail[] = [
    ...local.memories,
    ...Object.values(SEED_DATASET.memoriesById).map((m) =>
      overrides[m.id] ? { ...m, ...overrides[m.id] } : m
    ),
  ];

  return combined
    .filter((m) => m.privacy !== 'private' && (statusFilter === 'all' || m.status === statusFilter))
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
    .map((m) => ({
      id: m.id,
      title: m.title,
      story: m.story,
      category: m.category,
      eventYear: m.eventYear,
      emotionTags: m.emotionTags,
      privacy: m.privacy,
      status: m.status,
      featured: m.featured,
      reviewNote: m.reviewNote,
      careFlagged: Boolean(m.careFlagged) || detectCrisisSignals(`${m.title} ${m.story}`),
      createdAt: m.createdAt,
      districtId: m.districtId,
      buildingType: m.buildingType,
      authorId: m.userId,
      authorUsername: m.authorDisplayName,
      mediaUrl: m.media[0]?.mediaUrl,
    }));
}

export async function performAdminModerationAction(
  payload: {
    memoryId: string;
    action: 'approve' | 'reject' | 'hide' | 'feature' | 'unfeature' | 'care_flag' | 'redact';
    reason?: string;
    reviewNote?: string;
    redactedStory?: string;
  },
  adminUser: AuthUser
): Promise<void> {
  if (!adminUser.isAdmin) throw new Error('Access denied.');

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.rpc('admin_moderate_memory', {
      p_memory_id: payload.memoryId,
      p_action: payload.action,
      p_reason: payload.reason ?? null,
      p_review_note: payload.reviewNote ?? null,
      p_redacted_story: payload.redactedStory ?? null,
    });
    if (error) throw new Error(error.message);
    return;
  }

  const local = readLocalUserData();
  const isSeed = Boolean(SEED_DATASET.memoriesById[payload.memoryId]);
  let targetUserId: string | null = null;
  let targetTitle = '';

  const applyUpdate = (m: MemoryDetail): MemoryDetail => {
    targetUserId = m.userId;
    targetTitle = m.title;
    if (payload.action === 'approve') return { ...m, status: 'approved', reviewNote: null };
    if (payload.action === 'reject') return { ...m, status: 'rejected', reviewNote: payload.reviewNote };
    if (payload.action === 'hide') return { ...m, status: 'hidden', reviewNote: payload.reviewNote };
    if (payload.action === 'feature') return { ...m, featured: true };
    if (payload.action === 'unfeature') return { ...m, featured: false };
    if (payload.action === 'care_flag') return { ...m, careFlagged: true };
    if (payload.action === 'redact' && payload.redactedStory) {
      return { ...m, story: payload.redactedStory };
    }
    return m;
  };

  let nextMemories = local.memories;
  const nextOverrides = { ...(local.seedOverrides ?? {}) };

  if (isSeed) {
    const base = SEED_DATASET.memoriesById[payload.memoryId];
    const current = nextOverrides[payload.memoryId]
      ? { ...base, ...nextOverrides[payload.memoryId] }
      : base;
    nextOverrides[payload.memoryId] = applyUpdate(current);
  } else {
    nextMemories = local.memories.map((m) => (m.id === payload.memoryId ? applyUpdate(m) : m));
  }

  const nextLog = [
    {
      id: `audit-${Date.now()}`,
      adminId: adminUser.id,
      adminName: adminUser.username,
      memoryId: payload.memoryId,
      memoryTitle: targetTitle,
      action: payload.action,
      reason: payload.reason ?? payload.reviewNote ?? null,
      createdAt: new Date().toISOString(),
    },
    ...(local.moderationLog ?? []),
  ];

  const nextNotifications = [...(local.notifications ?? [])];
  if (targetUserId && ['approve', 'reject', 'hide', 'care_flag'].includes(payload.action)) {
    nextNotifications.unshift({
      id: `notif-${Date.now()}`,
      userId: targetUserId,
      memoryId: payload.memoryId,
      kind: payload.action,
      title:
        payload.action === 'approve'
          ? `Lit in the city: ${targetTitle}`
          : payload.action === 'reject'
            ? `Needs changes: ${targetTitle}`
            : payload.action === 'hide'
              ? `Visibility paused: ${targetTitle}`
              : `Care resources for: ${targetTitle}`,
      body: payload.reviewNote ?? payload.reason ?? 'Reviewed by a city caretaker.',
      readAt: null,
      createdAt: new Date().toISOString(),
    });
  }

  writeLocalUserData({
    ...local,
    memories: nextMemories,
    seedOverrides: nextOverrides,
    moderationLog: nextLog,
    notifications: nextNotifications,
  });
}

export async function getAdminReports(adminUser: AuthUser): Promise<ReportGroup[]> {
  if (!adminUser.isAdmin) throw new Error('Access denied.');

  if (isSupabaseConfigured && supabase) {
    const { data: reps, error } = await supabase
      .from('reports')
      .select('id, memory_id, reason, created_at')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);

    const queue = await getAdminModerationQueue('all', adminUser);
    const qMap = new Map(queue.map((q) => [q.id, q]));
    const groups = new Map<string, ReportGroup>();

    for (const r of reps ?? []) {
      const mem = qMap.get(r.memory_id as string);
      const existing = groups.get(r.memory_id as string);
      if (existing) {
        existing.count += 1;
        if (!existing.reasons.includes(r.reason as string)) existing.reasons.push(r.reason as string);
      } else {
        groups.set(r.memory_id as string, {
          memoryId: r.memory_id as string,
          memoryTitle: mem?.title ?? 'Memory',
          memoryStatus: mem?.status ?? 'approved',
          authorId: mem?.authorId ?? null,
          authorUsername: mem?.authorUsername ?? 'Resident',
          count: 1,
          reasons: [r.reason as string],
          latestAt: r.created_at as string,
        });
      }
    }
    return Array.from(groups.values());
  }

  const local = readLocalUserData();
  const queue = await getAdminModerationQueue('all', adminUser);
  const qMap = new Map(queue.map((q) => [q.id, q]));
  const groups = new Map<string, ReportGroup>();

  for (const r of local.reports.filter((rep) => !rep.dismissed)) {
    const mem = qMap.get(r.memoryId);
    const existing = groups.get(r.memoryId);
    if (existing) {
      existing.count += 1;
      if (!existing.reasons.includes(r.reason)) existing.reasons.push(r.reason);
    } else {
      groups.set(r.memoryId, {
        memoryId: r.memoryId,
        memoryTitle: mem?.title ?? 'Memory',
        memoryStatus: mem?.status ?? 'approved',
        authorId: mem?.authorId ?? null,
        authorUsername: mem?.authorUsername ?? 'Resident',
        count: 1,
        reasons: [r.reason],
        latestAt: r.createdAt,
      });
    }
  }
  return Array.from(groups.values());
}

export async function dismissReportsForMemory(memoryId: string, adminUser: AuthUser): Promise<void> {
  if (!adminUser.isAdmin) throw new Error('Access denied.');
  if (isSupabaseConfigured && supabase) {
    await supabase.from('reports').delete().eq('memory_id', memoryId);
    await supabase.from('moderation_actions').insert({
      admin_id: adminUser.id,
      memory_id: memoryId,
      action: 'dismiss_reports',
      reason: 'Reports reviewed and dismissed',
    });
    return;
  }

  const local = readLocalUserData();
  writeLocalUserData({
    ...local,
    reports: local.reports.map((r) => (r.memoryId === memoryId ? { ...r, dismissed: true } : r)),
    moderationLog: [
      {
        id: `audit-${Date.now()}`,
        adminId: adminUser.id,
        adminName: adminUser.username,
        memoryId,
        action: 'dismiss_reports',
        reason: 'Reports dismissed',
        createdAt: new Date().toISOString(),
      },
      ...(local.moderationLog ?? []),
    ],
  });
}

export async function blockAuthorAccount(authorId: string, adminUser: AuthUser): Promise<void> {
  if (!adminUser.isAdmin) throw new Error('Access denied.');
  if (isSupabaseConfigured && supabase) {
    await supabase.from('profiles').update({ is_blocked: true }).eq('id', authorId);
    await supabase.from('moderation_actions').insert({
      admin_id: adminUser.id,
      action: 'block_author',
      reason: `Paused posting for user ${authorId}`,
    });
    return;
  }

  const local = readLocalUserData();
  writeLocalUserData({
    ...local,
    blockedUserIds: Array.from(new Set([...(local.blockedUserIds ?? []), authorId])),
    moderationLog: [
      {
        id: `audit-${Date.now()}`,
        adminId: adminUser.id,
        adminName: adminUser.username,
        memoryId: null,
        action: 'block_author',
        reason: `Paused posting for ${authorId}`,
        createdAt: new Date().toISOString(),
      },
      ...(local.moderationLog ?? []),
    ],
  });
}

export async function getAdminAuditLog(adminUser: AuthUser): Promise<ModerationAuditEntry[]> {
  if (!adminUser.isAdmin) throw new Error('Access denied.');
  if (isSupabaseConfigured && supabase) {
    const { data } = await supabase
      .from('moderation_actions')
      .select('id, admin_id, memory_id, action, reason, created_at')
      .order('created_at', { ascending: false })
      .limit(50);
    return (data ?? []).map((r) => ({
      id: r.id as string,
      adminId: r.admin_id as string,
      adminName: 'Caretaker',
      memoryId: (r.memory_id as string | null) ?? null,
      action: r.action as string,
      reason: (r.reason as string | null) ?? null,
      createdAt: r.created_at as string,
    }));
  }

  return readLocalUserData().moderationLog ?? [];
}

export async function getAdminStats(adminUser: AuthUser): Promise<ModerationStats> {
  const all = await getAdminModerationQueue('all', adminUser);
  const reports = await getAdminReports(adminUser);
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

  const byDistrictMap = new Map<DistrictId, number>();
  const byCategoryMap = new Map<MemoryCategory, number>();

  for (const m of all) {
    byDistrictMap.set(m.districtId, (byDistrictMap.get(m.districtId) ?? 0) + 1);
    byCategoryMap.set(m.category, (byCategoryMap.get(m.category) ?? 0) + 1);
  }

  return {
    total: all.length,
    pending: all.filter((m) => m.status === 'pending').length,
    approved: all.filter((m) => m.status === 'approved').length,
    rejected: all.filter((m) => m.status === 'rejected').length,
    hidden: all.filter((m) => m.status === 'hidden').length,
    newThisWeek: all.filter((m) => new Date(m.createdAt).getTime() > weekAgo).length,
    openReports: reports.reduce((acc, r) => acc + r.count, 0),
    byDistrict: Array.from(byDistrictMap.entries()).map(([districtId, count]) => ({
      districtId,
      count,
    })),
    byCategory: Array.from(byCategoryMap.entries()).map(([category, count]) => ({
      category,
      count,
    })),
  };
}

// ============================================================================
// PHASE 5A: CONSTELLATION CONNECTIONS & ECHOES
// ============================================================================

export async function fetchConnectedMemories(
  memoryId: string,
  allBuildings: CityBuilding[]
): Promise<MemoryConnectionItem[]> {
  if (isSupabaseConfigured && supabase) {
    const { data } = await supabase
      .from('memory_connections')
      .select('memory_id, related_memory_id, score, reason')
      .eq('memory_id', memoryId)
      .order('score', { ascending: false })
      .limit(5);

    if (data && data.length > 0) {
      const bMap = new Map(allBuildings.map((b) => [b.memoryId, b]));
      const items: MemoryConnectionItem[] = [];
      for (const row of data) {
        const target = bMap.get(row.related_memory_id as string);
        if (!target || target.privacy === 'private' || target.status !== 'approved') continue;
        items.push({
          memoryId,
          relatedMemoryId: target.memoryId,
          title: target.title,
          eventYear: target.eventYear,
          districtId: target.districtId,
          score: Number(row.score),
          reason: row.reason as string,
        });
      }
      if (items.length > 0) return items;
    }
  }

  return getLocalConnectionsForMemory(memoryId, allBuildings, 5);
}

export async function fetchEchoMemory(
  sourceId: string,
  seenIds: string[],
  allBuildings: CityBuilding[],
  userId?: string | null
): Promise<EchoResult | null> {
  // Gentle client rate limit (max 15 echoes per 60 seconds)
  const now = Date.now();
  while (echoTimestampQueue.length > 0 && now - echoTimestampQueue[0] > 60_000) {
    echoTimestampQueue.shift();
  }
  if (echoTimestampQueue.length >= 15) {
    throw new Error('Take a quiet breath between echoes—try again in a moment.');
  }
  echoTimestampQueue.push(now);

  if (userId) {
    return pickLocalEcho(sourceId, seenIds, allBuildings);
  }

  if (isSupabaseConfigured && supabase) {
    const { data } = await supabase.rpc('find_echo_memory', {
      p_source_id: sourceId,
      p_seen_ids: seenIds,
    });
    if (data && Array.isArray(data) && data.length > 0) {
      const row = data[0] as {
        memory_id: string;
        title: string;
        event_year: number;
        district_id: DistrictId;
        reason: string;
      };
      return {
        memoryId: row.memory_id,
        title: row.title,
        eventYear: row.event_year,
        districtId: row.district_id,
        reason: row.reason,
      };
    }
    return null;
  }

  return pickLocalEcho(sourceId, seenIds, allBuildings);
}

// ============================================================================
// PHASE 5B: UNFINISHED CHAPTERS, MEMORY TREE SETTINGS & ANNUAL RECAP LANDMARKS
// ============================================================================

export async function addMemoryChapter(
  memoryId: string,
  title: string,
  text: string,
  user: AuthUser
): Promise<number> {
  if (isSupabaseConfigured && supabase) {
    const { data: existing } = await supabase
      .from('memory_chapters')
      .select('chapter_number')
      .eq('memory_id', memoryId);

    const nextNum = (existing?.length ?? 0) + 1;
    const { error } = await supabase.from('memory_chapters').insert({
      memory_id: memoryId,
      chapter_number: nextNum,
      title: title.trim(),
      text: text.trim(),
    });
    if (error) throw new Error(error.message);

    const nextStage = Math.min(5, nextNum);
    await supabase
      .from('buildings')
      .update({ construction_stage: nextStage })
      .eq('memory_id', memoryId);

    if (!AUTO_APPROVE) {
      await supabase
        .from('memories')
        .update({ status: 'pending' })
        .eq('id', memoryId)
        .eq('user_id', user.id)
        .neq('privacy', 'private');
    }
    return nextStage;
  }

  const local = readLocalUserData();
  let nextStage = 1;
  writeLocalUserData({
    ...local,
    memories: local.memories.map((m) => {
      if (m.id !== memoryId || m.userId !== user.id) return m;
      const chapters = m.chapters ?? [];
      const chapterNum = chapters.length + 1;
      nextStage = Math.min(5, chapterNum);
      return {
        ...m,
        constructionStage: nextStage,
        status: m.privacy === 'private' || AUTO_APPROVE ? 'approved' : 'pending',
        chapters: [
          ...chapters,
          {
            id: `chap-${Date.now()}`,
            memoryId,
            chapterNumber: chapterNum,
            title: title.trim(),
            text: text.trim(),
            createdAt: new Date().toISOString(),
          },
        ],
      };
    }),
    buildings: local.buildings.map((b) =>
      b.memoryId === memoryId ? { ...b, constructionStage: nextStage } : b
    ),
  });
  return nextStage;
}

export async function deleteMemoryChapter(
  chapterId: string,
  memoryId: string,
  user: AuthUser
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    await supabase.from('memory_chapters').delete().eq('id', chapterId);
    return;
  }

  const local = readLocalUserData();
  writeLocalUserData({
    ...local,
    memories: local.memories.map((m) =>
      m.id === memoryId && m.userId === user.id
        ? { ...m, chapters: (m.chapters ?? []).filter((c) => c.id !== chapterId) }
        : m
    ),
  });
}

export async function markUnfinishedCompleted(memoryId: string, user: AuthUser): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    await supabase
      .from('buildings')
      .update({ construction_stage: 5 })
      .eq('memory_id', memoryId);
    await supabase
      .from('memories')
      .update({ is_milestone: true })
      .eq('id', memoryId)
      .eq('user_id', user.id);
    return;
  }

  const local = readLocalUserData();
  writeLocalUserData({
    ...local,
    memories: local.memories.map((m) =>
      m.id === memoryId && m.userId === user.id
        ? { ...m, constructionStage: 5, isMilestone: true }
        : m
    ),
    buildings: local.buildings.map((b) =>
      b.memoryId === memoryId ? { ...b, constructionStage: 5, isMilestone: true } : b
    ),
  });
}

export async function getTreeSettings(userId: string): Promise<TreeSettings> {
  if (isSupabaseConfigured && supabase) {
    const { data } = await supabase
      .from('tree_settings')
      .select('user_id, is_public, branch_names')
      .eq('user_id', userId)
      .maybeSingle();

    if (data) {
      return {
        userId,
        isPublic: Boolean(data.is_public),
        branchNames: (data.branch_names as Record<string, string>) ?? {},
      };
    }
  }

  const local = readLocalUserData();
  const saved = local.treeSettingsByUser?.[userId];
  return {
    userId,
    isPublic: saved?.isPublic ?? false, // Always OFF by default
    branchNames: saved?.branchNames ?? {},
  };
}

export async function saveTreeSettings(
  userId: string,
  patch: Partial<Pick<TreeSettings, 'isPublic' | 'branchNames'>>
): Promise<TreeSettings> {
  const current = await getTreeSettings(userId);
  const next: TreeSettings = {
    userId,
    isPublic: patch.isPublic ?? current.isPublic,
    branchNames: patch.branchNames ?? current.branchNames,
  };

  if (isSupabaseConfigured && supabase) {
    await supabase.from('tree_settings').upsert({
      user_id: userId,
      is_public: next.isPublic,
      branch_names: next.branchNames,
      updated_at: new Date().toISOString(),
    });
    return next;
  }

  const local = readLocalUserData();
  writeLocalUserData({
    ...local,
    treeSettingsByUser: {
      ...(local.treeSettingsByUser ?? {}),
      [userId]: { isPublic: next.isPublic, branchNames: next.branchNames },
    },
  });
  return next;
}

export async function getCityLandmarks(): Promise<CityLandmark[]> {
  if (isSupabaseConfigured && supabase) {
    const { data } = await supabase
      .from('city_landmarks')
      .select('*')
      .order('year', { ascending: false });
    return (data ?? []).map((r) => ({
      id: r.id as string,
      year: r.year as number,
      title: r.title as string,
      inscription: r.inscription as string,
      districtId: r.district_id as DistrictId,
      buildingType: r.building_type as BuildingType,
      posX: Number(r.pos_x),
      posZ: Number(r.pos_z),
      createdAt: r.created_at as string,
    }));
  }

  const local = readLocalUserData();
  return local.landmarks ?? [
    {
      id: 'landmark-2026-default',
      year: 2026,
      title: 'The 2026 Lantern Tower',
      inscription: 'Raised for everyone who placed a small honest story into the dark.',
      districtId: 'quiet-gardens',
      buildingType: 'lighthouse',
      posX: -1,
      posZ: 21.5,
      createdAt: '2026-12-01T00:00:00Z',
    },
  ];
}

export async function createAdminLandmark(
  payload: { year: number; title: string; inscription: string; districtId: DistrictId },
  adminUser: AuthUser,
  existingBuildings: CityBuilding[]
): Promise<CityLandmark> {
  if (!adminUser.isAdmin) throw new Error('Admin access required.');

  const slot = findNextFreeBuildingSlot(payload.districtId, existingBuildings, `landmark-${payload.year}`);

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('city_landmarks')
      .insert({
        year: payload.year,
        title: payload.title.trim(),
        inscription: payload.inscription.trim(),
        district_id: payload.districtId,
        building_type: 'monument',
        pos_x: slot.posX,
        pos_z: slot.posZ,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return {
      id: data.id as string,
      year: data.year as number,
      title: data.title as string,
      inscription: data.inscription as string,
      districtId: data.district_id as DistrictId,
      buildingType: data.building_type as BuildingType,
      posX: Number(data.pos_x),
      posZ: Number(data.pos_z),
      createdAt: data.created_at as string,
    };
  }

  const landmark: CityLandmark = {
    id: `landmark-${Date.now()}`,
    year: payload.year,
    title: payload.title.trim(),
    inscription: payload.inscription.trim(),
    districtId: payload.districtId,
    buildingType: 'monument',
    posX: slot.posX,
    posZ: slot.posZ,
    createdAt: new Date().toISOString(),
  };
  const local = readLocalUserData();
  writeLocalUserData({
    ...local,
    landmarks: [landmark, ...(local.landmarks ?? [])],
  });
  return landmark;
}

export async function getAnnualRecapData(
  year: number,
  userId: string | null
): Promise<AnnualRecapData> {
  const landmarks = (await getCityLandmarks()).filter((l) => l.year === year);

  if (isSupabaseConfigured && supabase) {
    const { data } = await supabase.rpc('get_annual_recap', { p_year: year });
    if (data) {
      const d = data as Omit<AnnualRecapData, 'landmarks'>;
      return { ...d, landmarks };
    }
  }

  const all = getApprovedLocalAndSeedMemories().filter(
    (m) => new Date(m.createdAt).getFullYear() === year || m.eventYear === year
  );

  const catMap = new Map<MemoryCategory, number>();
  const emoMap = new Map<string, number>();
  const distMap = new Map<DistrictId, number>();
  const monthMap = new Map<string, number>();

  for (const m of all) {
    catMap.set(m.category, (catMap.get(m.category) ?? 0) + 1);
    distMap.set(m.districtId, (distMap.get(m.districtId) ?? 0) + 1);
    for (const tag of m.emotionTags) {
      emoMap.set(tag, (emoMap.get(tag) ?? 0) + 1);
    }
    const monthName = new Date(m.createdAt).toLocaleString('en-US', { month: 'long' });
    monthMap.set(monthName, (monthMap.get(monthName) ?? 0) + 1);
  }

  const local = readLocalUserData();
  const unfinishedCompleted = local.memories.filter(
    (m) =>
      m.status === 'approved' &&
      m.privacy !== 'private' &&
      m.kind === 'unfinished' &&
      m.constructionStage === 5
  ).length;

  let personal: AnnualRecapData['personal'] = null;
  if (userId) {
    const mine = local.memories.filter((m) => m.userId === userId);
    const mineDist = new Map<DistrictId, number>();
    for (const m of mine) {
      mineDist.set(m.districtId, (mineDist.get(m.districtId) ?? 0) + 1);
    }
    const topDistrict =
      Array.from(mineDist.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    personal = {
      memoriesAdded: mine.filter((m) => new Date(m.createdAt).getFullYear() === year).length,
      topDistrict,
      milestonesCount: mine.filter((m) => m.isMilestone).length,
    };
  }

  return {
    year,
    totalMemories: all.length,
    unfinishedCompleted,
    topCategories: Array.from(catMap.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4),
    topEmotions: Array.from(emoMap.entries())
      .map(([emotion, count]) => ({ emotion, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4),
    districts: Array.from(distMap.entries())
      .map(([districtId, count]) => ({ districtId, count }))
      .sort((a, b) => b.count - a.count),
    busiestMonth:
      Array.from(monthMap.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'December',
    landmarks,
    personal,
  };
}
