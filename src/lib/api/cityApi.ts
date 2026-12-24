import { DEFAULT_DISTRICTS } from '@/config/cityDistricts';
import type {
  CustomPlot,
  PlacedWorldElement,
  PlotBridgeSpec,
  UserWorldLayoutData,
} from '@/config/expansionPlots';
import { getElementMemoryRecord, toElementMemoryDetail } from '@/data/elementMemories';
import { SEED_DATASET } from '@/data/seedDataset';
import { findNextFreeBuildingSlot, screenContentSafety } from '@/lib/cityLayout';
import { sanitizePlainText, withRetry } from '@/lib/sanitize';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type {
  AuthUser,
  BuildingType,
  CityBuilding,
  CreateMemoryPayload,
  CreateMemoryResult,
  District,
  DistrictId,
  DistrictVisualTheme,
  MemoryCategory,
  MemoryDetail,
  MemoryKind,
  MemoryMedia,
  MemoryPrivacy,
  MemoryStatus,
  ReportPayload,
  UpdateMemoryPayload,
} from '@/lib/api/types';

export const AUTO_APPROVE =
  (import.meta.env.VITE_AUTO_APPROVE as string | undefined) !== 'false';

export const LOCAL_PHASE3_STORE_KEY = 'city_phase3_user_memories_v1';

export interface LocalUserData {
  memories: MemoryDetail[];
  buildings: CityBuilding[];
  savedByUser: Record<string, string[]>;
  reports: {
    id: string;
    memoryId: string;
    reporterId: string;
    reason: string;
    dismissed?: boolean;
    createdAt: string;
  }[];
  seedOverrides?: Record<string, Partial<MemoryDetail>>;
  moderationLog?: {
    id: string;
    adminId: string;
    adminName: string;
    memoryId: string | null;
    memoryTitle?: string;
    action: string;
    reason?: string | null;
    createdAt: string;
  }[];
  notifications?: {
    id: string;
    userId: string;
    memoryId: string | null;
    kind: string;
    title: string;
    body: string;
    readAt: string | null;
    createdAt: string;
  }[];
  blockedUserIds?: string[];
  idempotencyRecords?: Record<string, { memoryId: string; buildingId: string }>;
  treeSettingsByUser?: Record<string, { isPublic: boolean; branchNames: Record<string, string> }>;
  contactRequests?: {
    id: string;
    kind: 'removal' | 'privacy' | 'accessibility' | 'general';
    memoryId?: string;
    replyEmail: string;
    message: string;
    createdAt: string;
  }[];
  landmarks?: {
    id: string;
    year: number;
    title: string;
    inscription: string;
    districtId: DistrictId;
    buildingType: BuildingType;
    posX: number;
    posZ: number;
    createdAt: string;
  }[];
}

export function readLocalUserData(): LocalUserData {
  if (typeof window === 'undefined') {
    return { memories: [], buildings: [], savedByUser: {}, reports: [] };
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_PHASE3_STORE_KEY);
    if (!raw) return { memories: [], buildings: [], savedByUser: {}, reports: [] };
    return JSON.parse(raw) as LocalUserData;
  } catch {
    return { memories: [], buildings: [], savedByUser: {}, reports: [] };
  }
}

export function writeLocalUserData(data: LocalUserData) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_PHASE3_STORE_KEY, JSON.stringify(data));
  } catch {
    throw new Error('Unable to save memories. Check browser storage and free space.')
  }
}

export async function getDistricts(): Promise<District[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('districts')
      .select('id, name, description, visual_theme, sort_order')
      .order('sort_order', { ascending: true });

    if (error) {
      throw new Error(`Unable to reach districts: ${error.message}`);
    }

    if (data && data.length > 0) {
      return data.map((row) => {
        const id = row.id as DistrictId;
        const fallbackTheme = DEFAULT_DISTRICTS.find((d) => d.id === id)?.visualTheme;
        const rawTheme = (row.visual_theme ?? {}) as Partial<DistrictVisualTheme>;
        return {
          id,
          name: row.name as string,
          description: row.description as string,
          visualTheme: {
            lightColor: rawTheme.lightColor ?? fallbackTheme?.lightColor ?? '#D6B574',
            accentColor: rawTheme.accentColor ?? fallbackTheme?.accentColor ?? '#D6B574',
            fogDensity: rawTheme.fogDensity ?? fallbackTheme?.fogDensity ?? 0.012,
            ambientMood: rawTheme.ambientMood ?? fallbackTheme?.ambientMood ?? 'Evening mist',
            subtitle: rawTheme.subtitle ?? fallbackTheme?.subtitle ?? '',
            sensitiveNote: rawTheme.sensitiveNote ?? fallbackTheme?.sensitiveNote,
          },
          sortOrder: row.sort_order as number,
        };
      });
    }
  }

  return DEFAULT_DISTRICTS;
}

const SEED_MEMORY_IDS = SEED_DATASET.buildings.map((b) => b.memoryId);

export async function getCityBuildings(currentUserId?: string | null): Promise<CityBuilding[]> {
  if (isSupabaseConfigured && supabase) {
    if (currentUserId) {
      const { data: ownRows, error: ownErr } = await supabase
        .from('memories')
        .select(
          'id, title, category, emotion_tags, event_year, privacy, status, featured, kind, is_milestone, created_at'
        )
        .eq('user_id', currentUserId)
        .not('status', 'in', '(rejected,hidden)');

      if (ownErr) throw new Error(`Unable to load your city memories: ${ownErr.message}`);
      if (!ownRows || ownRows.length === 0) {
        return [];
      }

      const ownIds = ownRows.map((r) => r.id as string);
      const { data: buildingRows, error: bErr } = await supabase
        .from('buildings')
        .select(
          'id, memory_id, building_type, district_id, pos_x, pos_z, rotation_y, scale, construction_stage'
        )
        .in('memory_id', ownIds);

      if (bErr) throw new Error(`Unable to load your city buildings: ${bErr.message}`);

      const bMap = new Map((buildingRows ?? []).map((b) => [b.memory_id as string, b]));
      const result: CityBuilding[] = [];
      for (const row of ownRows) {
        const b = bMap.get(row.id as string);
        if (!b) continue;
        result.push({
          id: b.id as string,
          memoryId: row.id as string,
          buildingType: b.building_type as BuildingType,
          districtId: b.district_id as DistrictId,
          posX: Number(b.pos_x),
          posZ: Number(b.pos_z),
          rotationY: Number(b.rotation_y),
          scale: Number(b.scale ?? 1),
          title: row.title as string,
          category: row.category as MemoryCategory,
          emotionTags: (row.emotion_tags as string[]) ?? [],
          eventYear: row.event_year as number,
          privacy: row.privacy as MemoryPrivacy,
          featured: Boolean(row.featured),
          status: row.status as MemoryStatus,
          kind: (row.kind as MemoryKind) ?? 'memory',
          constructionStage: Number(b.construction_stage ?? 5),
          isMilestone: Boolean(row.is_milestone),
          createdAt: row.created_at as string,
          isOwner: true,
        });
      }
      return result;
    }

    // Logged-out overview: showcase curated demo city
    const [{ data: buildingRows, error: bErr }, { data: publicMemoryRows, error: mErr }] =
      await Promise.all([
        supabase
          .from('buildings')
          .select(
            'id, memory_id, building_type, district_id, pos_x, pos_z, rotation_y, scale, construction_stage'
          )
          .in('memory_id', SEED_MEMORY_IDS),
        supabase
          .from('public_memories')
          .select(
            'id, user_id, title, category, emotion_tags, event_year, privacy, status, featured, created_at'
          )
          .in('id', SEED_MEMORY_IDS),
      ]);

    if (bErr) throw new Error(`Unable to load city landmarks: ${bErr.message}`);
    if (mErr) throw new Error(`Unable to load public memory directory: ${mErr.message}`);

    const memMap = new Map<
      string,
      {
        title: string;
        category?: MemoryCategory;
        emotionTags?: string[];
        eventYear: number;
        privacy: MemoryPrivacy;
        status: MemoryStatus;
        featured: boolean;
        createdAt?: string;
      }
    >();

    for (const row of publicMemoryRows ?? []) {
      memMap.set(row.id as string, {
        title: row.title as string,
        category: row.category as MemoryCategory,
        emotionTags: (row.emotion_tags as string[]) ?? [],
        eventYear: row.event_year as number,
        privacy: row.privacy as MemoryPrivacy,
        status: row.status as MemoryStatus,
        featured: Boolean(row.featured),
        createdAt: row.created_at as string,
      });
    }

    const result: CityBuilding[] = [];
    for (const b of buildingRows ?? []) {
      const mem = memMap.get(b.memory_id as string);
      if (!mem) continue;
      result.push({
        id: b.id as string,
        memoryId: b.memory_id as string,
        buildingType: b.building_type as BuildingType,
        districtId: b.district_id as DistrictId,
        posX: Number(b.pos_x),
        posZ: Number(b.pos_z),
        rotationY: Number(b.rotation_y),
        scale: Number(b.scale ?? 1),
        title: mem.title,
        category: mem.category,
        emotionTags: mem.emotionTags,
        eventYear: mem.eventYear,
        privacy: mem.privacy,
        featured: mem.featured,
        status: mem.status,
        kind: 'memory',
        constructionStage: Number(b.construction_stage ?? 5),
        createdAt: mem.createdAt,
        isOwner: false,
      });
    }
    return result;
  }

  await new Promise((resolve) => setTimeout(resolve, 100));
  const local = readLocalUserData();
  const overrides = local.seedOverrides ?? {};

  if (currentUserId) {
    return local.buildings
      .filter((b) => {
        const mem = local.memories.find((m) => m.id === b.memoryId);
        if (!mem) return false;
        return mem.userId === currentUserId && mem.status !== 'rejected' && mem.status !== 'hidden';
      })
      .map((b) => {
        const mem = local.memories.find((m) => m.id === b.memoryId)!;
        return {
          ...b,
          category: mem.category,
          emotionTags: mem.emotionTags,
          status: mem.status,
          kind: mem.kind ?? 'memory',
          constructionStage: mem.constructionStage ?? 5,
          isMilestone: mem.isMilestone,
          createdAt: mem.createdAt,
          isOwner: true,
        };
      });
  }

  return SEED_DATASET.buildings
    .map((b) => {
      const ov = overrides[b.memoryId];
      if (!ov) return b;
      return {
        ...b,
        title: ov.title ?? b.title,
        status: ov.status ?? b.status,
        featured: ov.featured ?? b.featured,
      };
    })
    .filter((b) => (b.status ?? 'approved') === 'approved');
}

export async function getUserWorldLayout(userId: string): Promise<(UserWorldLayoutData & { version: string }) | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  const { data, error } = await supabase
    .from('user_world_layouts')
    .select('starter_plot, custom_plots, custom_bridges, world_elements, building_positions, scene_transforms, updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const sp = data.starter_plot;
  const bp = data.building_positions;
  return {
    version: data.updated_at,
    sceneTransforms: data.scene_transforms ?? undefined,
    starterPlot:
      sp && typeof sp === 'object' && !Array.isArray(sp) ? (sp as CustomPlot) : null,
    customPlots: Array.isArray(data.custom_plots) ? (data.custom_plots as CustomPlot[]) : [],
    customBridges: Array.isArray(data.custom_bridges)
      ? (data.custom_bridges as PlotBridgeSpec[])
      : [],
    worldElements: Array.isArray(data.world_elements)
      ? (data.world_elements as PlacedWorldElement[])
      : [],
    buildingPositions:
      bp && typeof bp === 'object' && !Array.isArray(bp)
        ? (bp as Record<string, { x: number; z: number }>)
        : {},
  };
}

export async function saveUserWorldLayout(
  userId: string,
  layout: UserWorldLayoutData,
  expectedVersion: string | null = null,
  clearMemories = false
) {
  if (!isSupabaseConfigured || !supabase) return;
  const { data, error } = await supabase.rpc('commit_world_layout', {
    account_id: userId, expected_version: expectedVersion,
    layout_data: layout, clear_memories: clearMemories,
  });
  if (error || !data?.version) throw new Error(error?.message || 'Layout save failed');
  const paths = (data.paths ?? []).filter(Boolean) as string[];
  let cleanupFailed = false;
  if (paths.length) {
    try {
      const result = await supabase.storage.from('memory-media').remove(paths);
      cleanupFailed = Boolean(result.error);
    } catch {
      cleanupFailed = true;
    }
  }
  return { version: String(data.version), cleanupFailed };
}

export async function deleteAllUserMemories(userId: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { data: userMemories, error: listErr } = await supabase
      .from('memories')
      .select('id')
      .eq('user_id', userId);
    if (listErr) throw new Error(listErr.message);

    const ids = (userMemories ?? []).map((r) => r.id as string).filter(Boolean);
    if (ids.length === 0) return;

    const { data: mediaRows } = await supabase
      .from('media')
      .select('storage_path')
      .in('memory_id', ids);

    const { error: delErr } = await supabase
      .from('memories')
      .delete()
      .eq('user_id', userId);
    if (delErr) throw new Error(delErr.message);

    const paths = (mediaRows ?? [])
      .map((r) => r.storage_path as string | null)
      .filter((p): p is string => Boolean(p));
    if (paths.length > 0) {
      await supabase.storage.from('memory-media').remove(paths).catch(() => undefined);
    }
    return;
  }

  const local = readLocalUserData();
  const removedIds = new Set(local.memories.filter((m) => m.userId === userId).map((m) => m.id));
  const nextSaved: Record<string, string[]> = {};
  for (const [uid, ids] of Object.entries(local.savedByUser)) {
    nextSaved[uid] = uid === userId ? [] : ids.filter((id) => !removedIds.has(id));
  }
  writeLocalUserData({
    ...local,
    memories: local.memories.filter((m) => m.userId !== userId),
    buildings: local.buildings.filter((b) => !removedIds.has(b.memoryId)),
    savedByUser: nextSaved,
  });
}

async function resolveMediaUrls(
  memoryId: string,
  privacy: MemoryPrivacy,
  isOwner: boolean
): Promise<MemoryMedia[]> {
  if (!isSupabaseConfigured || !supabase) return [];

  const { data: rows } = await supabase
    .from('public_media')
    .select('id, memory_id, media_url, media_type, created_at')
    .eq('memory_id', memoryId);

  const mediaList: MemoryMedia[] = [];
  for (const med of rows ?? []) {
    let url = (med.media_url as string | null) ?? null;

    if (!url && privacy === 'anonymous' && !isOwner) {
      try {
        const { data: fnData } = await supabase.functions.invoke('memory-media-url', {
          body: { memoryId },
        });
        url = (fnData as { signedUrl?: string | null } | null)?.signedUrl ?? null;
      } catch {
        url = null;
      }
    } else if (url && url.startsWith('storage:')) {
      const path = url.slice('storage:'.length);
      const { data: signed } = await supabase.storage
        .from('memory-media')
        .createSignedUrl(path, 3600);
      url = signed?.signedUrl ?? null;
    }

    if (url) {
      mediaList.push({
        id: med.id as string,
        memoryId: med.memory_id as string,
        mediaUrl: url,
        mediaType: (med.media_type as 'image' | 'letter' | 'drawing') ?? 'image',
        createdAt: med.created_at as string,
      });
    }
  }
  return mediaList;
}

export async function getMemory(
  memoryId: string,
  currentUserId?: string | null
): Promise<MemoryDetail> {
  if (isSupabaseConfigured && supabase) {
    let row: Record<string, unknown> | null = null;
    let isOwner = false;

    const { data: pubRow, error: pubErr } = await supabase
      .from('public_memories')
      .select(
        'id, user_id, author_username, title, story, category, event_year, emotion_tags, privacy, status, featured, created_at'
      )
      .eq('id', memoryId)
      .maybeSingle();

    if (pubErr) throw new Error(`Could not open this story: ${pubErr.message}`);

    if (pubRow) {
      row = pubRow as Record<string, unknown>;
      isOwner = Boolean(currentUserId && pubRow.user_id === currentUserId);
    } else if (currentUserId) {
      const { data: ownRow, error: ownErr } = await supabase
        .from('memories')
        .select(
          'id, user_id, title, story, category, event_year, emotion_tags, privacy, status, featured, kind, is_milestone, review_note, care_flagged, created_at'
        )
        .eq('id', memoryId)
        .eq('user_id', currentUserId)
        .maybeSingle();
      if (ownErr) throw new Error(ownErr.message);
      if (ownRow) {
        row = { ...ownRow, author_username: null };
        isOwner = true;
      }
    }

    const [{ data: buildingRow }, { data: chapterRows }] = await Promise.all([
      supabase
        .from('buildings')
        .select('district_id, building_type, construction_stage')
        .eq('memory_id', memoryId)
        .maybeSingle(),
      supabase
        .from('memory_chapters')
        .select('id, memory_id, chapter_number, title, text, created_at')
        .eq('memory_id', memoryId)
        .order('chapter_number', { ascending: true }),
    ]);

    if (!row || !buildingRow) {
      throw new Error('This building seems quiet right now.');
    }

    const privacy = row.privacy as MemoryPrivacy;
    const media = await resolveMediaUrls(memoryId, privacy, isOwner);

    return {
      id: row.id as string,
      userId: privacy === 'anonymous' && !isOwner ? null : ((row.user_id as string | null) ?? null),
      authorDisplayName:
        privacy === 'anonymous'
          ? 'A visitor'
          : ((row.author_username as string | null) || 'A resident'),
      isOwner,
      title: row.title as string,
      story: row.story as string,
      category: row.category as MemoryCategory,
      eventYear: row.event_year as number,
      emotionTags: (row.emotion_tags as string[]) ?? [],
      privacy,
      status: row.status as MemoryStatus,
      kind: (row.kind as MemoryKind) ?? 'memory',
      constructionStage: Number(buildingRow.construction_stage ?? 5),
      isMilestone: Boolean(row.is_milestone),
      reviewNote: (row.review_note as string | null) ?? null,
      careFlagged: Boolean(row.care_flagged),
      featured: Boolean(row.featured),
      createdAt: row.created_at as string,
      districtId: buildingRow.district_id as DistrictId,
      buildingType: buildingRow.building_type as BuildingType,
      media,
      chapters: (chapterRows ?? []).map((c) => ({
        id: c.id as string,
        memoryId: c.memory_id as string,
        chapterNumber: c.chapter_number as number,
        title: c.title as string,
        text: c.text as string,
        createdAt: c.created_at as string,
      })),
    };
  }

  await new Promise((resolve) => setTimeout(resolve, 75));
  const local = readLocalUserData();
  const seedDetail = SEED_DATASET.memoriesById[memoryId];
  if (seedDetail) {
    const ov = local.seedOverrides?.[memoryId];
    if (ov?.status && ov.status !== 'approved') {
      throw new Error('This building is quietly resting right now.');
    }
    return ov ? { ...seedDetail, ...ov } : seedDetail;
  }

  const elemRecord = getElementMemoryRecord(memoryId);
  if (elemRecord) {
    const baseDetail = toElementMemoryDetail(elemRecord);
    const ov = local.seedOverrides?.[memoryId];
    return ov ? { ...baseDetail, ...ov } : baseDetail;
  }

  const localMem = local.memories.find((m) => m.id === memoryId);
  if (!localMem) {
    throw new Error('That memory could not be found in the city archive.');
  }

  const isOwner = Boolean(currentUserId && localMem.userId === currentUserId);
  if (localMem.privacy === 'private' && !isOwner) {
    throw new Error('This memory is private.');
  }
  if (localMem.status !== 'approved' && !isOwner) {
    throw new Error('This memory is not currently visible.');
  }

  return {
    ...localMem,
    userId: localMem.privacy === 'anonymous' && !isOwner ? null : localMem.userId,
    authorDisplayName:
      localMem.privacy === 'anonymous' ? 'A visitor' : localMem.authorDisplayName,
    isOwner,
  };
}

export async function createMemoryAndBuilding(
  payload: CreateMemoryPayload,
  user: AuthUser,
  onProgress?: (percent: number) => void
): Promise<CreateMemoryResult> {
  if (user.isBlocked) {
    throw new Error('Your posting ability is currently paused by a city caretaker.');
  }

  const title = sanitizePlainText(payload.title, 80);
  const story = sanitizePlainText(payload.story, 5000);
  const currentYear = new Date().getFullYear();

  if (title.length < 2 || title.length > 80) {
    throw new Error('Please give your memory a title between 2 and 80 characters.');
  }
  if (story.length < 10 || story.length > 5000) {
    throw new Error('Please share between 10 and 5000 characters for this memory.');
  }
  if (payload.eventYear < 1950 || payload.eventYear > currentYear) {
    throw new Error(`Please choose a year between 1950 and ${currentYear}.`);
  }

  const safety = screenContentSafety(title, story);
  if (!safety.ok) {
    throw new Error(safety.reason ?? 'Please soften your wording before building.');
  }

  const kind: MemoryKind = payload.kind ?? 'memory';
  const targetDistrict: DistrictId =
    kind === 'unfinished' ? 'dream-district' : payload.districtId;

  if (isSupabaseConfigured && supabase) {
    const sb = supabase;
    let storagePath: string | null = null;
    let mediaUrl: string | null = null;

    try {
      onProgress?.(20);
      if (payload.photoBlob) {
        const fileUuid =
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        storagePath = `${user.id}/${fileUuid}.webp`;

        onProgress?.(45);
        const targetPath = storagePath;
        const { error: uploadErr } = await withRetry(
          () =>
            sb.storage.from('memory-media').upload(targetPath, payload.photoBlob!, {
              contentType: 'image/webp',
              upsert: false,
            }),
          3,
          500
        );
        if (uploadErr) throw new Error(`Photo upload paused: ${uploadErr.message}`);
        mediaUrl = payload.privacy === 'anonymous' ? 'edge:signed' : `storage:${storagePath}`;
      }

      onProgress?.(75);
      const { data: rpcRows, error: rpcErr } = await supabase.rpc(
        'create_memory_with_building',
        {
          p_title: title,
          p_story: story,
          p_category: payload.category,
          p_event_year: payload.eventYear,
          p_emotion_tags: payload.emotionTags,
          p_privacy: payload.privacy,
          p_building_type: payload.buildingType,
          p_district_id: targetDistrict,
          p_media_url: mediaUrl,
          p_storage_path: storagePath,
          p_kind: kind,
          p_is_milestone: Boolean(payload.isMilestone),
          p_idempotency_key: payload.idempotencyKey ?? null,
        }
      );

      if (rpcErr || !rpcRows || rpcRows.length === 0) {
        throw new Error(rpcErr?.message ?? 'Could not place your building right now.');
      }

      const created = rpcRows[0] as {
        memory_id: string;
        building_id: string;
        pos_x: number;
        pos_z: number;
        rotation_y: number;
        scale: number;
        status: MemoryStatus;
      };

      onProgress?.(100);

      const building: CityBuilding = {
        id: created.building_id,
        memoryId: created.memory_id,
        buildingType: payload.buildingType,
        districtId: targetDistrict,
        posX: Number(created.pos_x),
        posZ: Number(created.pos_z),
        rotationY: Number(created.rotation_y),
        scale: Number(created.scale),
        title,
        category: payload.category,
        emotionTags: payload.emotionTags,
        eventYear: payload.eventYear,
        privacy: payload.privacy,
        featured: false,
        status: created.status,
        kind,
        constructionStage: kind === 'unfinished' ? 0 : 5,
        isMilestone: Boolean(payload.isMilestone),
        isOwner: true,
      };

      if (payload.extraPhotos && payload.extraPhotos.length > 0) {
        for (const extra of payload.extraPhotos) {
          await attachPhotoToMemory(created.memory_id, user, extra).catch(() => undefined);
        }
      }

      const memory = await getMemory(created.memory_id, user.id);
      return { memory, building };
    } catch (err) {
      if (storagePath) {
        await supabase.storage.from('memory-media').remove([storagePath]).catch(() => undefined);
      }
      throw err;
    }
  }

  onProgress?.(35);
  const local = readLocalUserData();
  if (local.blockedUserIds?.includes(user.id)) {
    throw new Error('Your posting ability is currently paused by a city caretaker.');
  }

  if (payload.idempotencyKey) {
    const prevKey = `${user.id}:${payload.idempotencyKey}`;
    const existingIds = local.idempotencyRecords?.[prevKey];
    if (existingIds) {
      const existingMem = local.memories.find((m) => m.id === existingIds.memoryId);
      const existingBld = local.buildings.find((b) => b.id === existingIds.buildingId);
      if (existingMem && existingBld) {
        onProgress?.(100);
        return { memory: existingMem, building: existingBld };
      }
    }
  }

  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const recentCount = local.memories.filter(
    (m) => m.userId === user.id && new Date(m.createdAt).getTime() > oneDayAgo
  ).length;
  if (recentCount >= 5) {
    throw new Error('You have placed five memories today. Rest a while and return tomorrow.');
  }

  const allExisting = [...SEED_DATASET.buildings, ...local.buildings];
  const memoryId =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `local-mem-${Date.now()}`;
  const buildingId = `bld-${memoryId}`;
  const slot = findNextFreeBuildingSlot(targetDistrict, allExisting, `${memoryId}:${title}`);
  const status: MemoryStatus =
    payload.privacy === 'private' || AUTO_APPROVE ? 'approved' : 'pending';
  const nowIso = new Date().toISOString();

  const media: MemoryMedia[] = [];
  if (payload.photoDataUrl) {
    media.push({
      id: `med-${memoryId}-0`,
      memoryId,
      mediaUrl: payload.photoDataUrl,
      mediaType: 'image',
      createdAt: nowIso,
    });
  }
  if (payload.extraPhotos && payload.extraPhotos.length > 0) {
    payload.extraPhotos.forEach((p, idx) => {
      media.push({
        id: `med-${memoryId}-${idx + 1}`,
        memoryId,
        mediaUrl: p.dataUrl,
        mediaType: 'image',
        createdAt: nowIso,
      });
    });
  }

  const detail: MemoryDetail = {
    id: memoryId,
    userId: user.id,
    authorDisplayName: payload.privacy === 'anonymous' ? 'A visitor' : user.username,
    isOwner: true,
    title,
    story,
    category: payload.category,
    eventYear: payload.eventYear,
    emotionTags: payload.emotionTags,
    privacy: payload.privacy,
    status,
    kind,
    constructionStage: kind === 'unfinished' ? 0 : 5,
    isMilestone: Boolean(payload.isMilestone),
    featured: false,
    createdAt: nowIso,
    districtId: targetDistrict,
    buildingType: payload.buildingType,
    media,
    chapters: [],
  };

  const building: CityBuilding = {
    id: buildingId,
    memoryId,
    buildingType: payload.buildingType,
    districtId: targetDistrict,
    posX: slot.posX,
    posZ: slot.posZ,
    rotationY: slot.rotationY,
    scale: slot.scale,
    title,
    category: payload.category,
    emotionTags: payload.emotionTags,
    eventYear: payload.eventYear,
    privacy: payload.privacy,
    featured: false,
    status,
    kind,
    constructionStage: kind === 'unfinished' ? 0 : 5,
    isMilestone: Boolean(payload.isMilestone),
    createdAt: nowIso,
    isOwner: true,
  };

  const nextIdem = payload.idempotencyKey
    ? {
        ...(local.idempotencyRecords ?? {}),
        [`${user.id}:${payload.idempotencyKey}`]: { memoryId, buildingId },
      }
    : local.idempotencyRecords;

  writeLocalUserData({
    ...local,
    memories: [detail, ...local.memories],
    buildings: [building, ...local.buildings],
    idempotencyRecords: nextIdem,
  });

  onProgress?.(100);
  return { memory: detail, building };
}

export async function updateOwnMemory(
  payload: UpdateMemoryPayload,
  user: AuthUser
): Promise<{ status: MemoryStatus }> {
  const title = sanitizePlainText(payload.title, 80);
  const story = sanitizePlainText(payload.story, 5000);
  if (title.length < 2 || title.length > 80) {
    throw new Error('Title must be between 2 and 80 characters.');
  }
  if (story.length < 10 || story.length > 5000) {
    throw new Error('Story must be at least 10 characters.');
  }
  const safety = screenContentSafety(title, story);
  if (!safety.ok) throw new Error(safety.reason);

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('update_own_memory', {
      p_memory_id: payload.memoryId,
      p_title: title,
      p_story: story,
      p_event_year: payload.eventYear,
      p_privacy: payload.privacy,
      p_building_type: payload.buildingType,
    });
    if (error) throw new Error(error.message);
    if (payload.isMilestone !== undefined) {
      await supabase
        .from('memories')
        .update({ is_milestone: payload.isMilestone })
        .eq('id', payload.memoryId)
        .eq('user_id', user.id);
    }
    const row = Array.isArray(data) ? data[0] : data;
    return { status: (row?.status as MemoryStatus) ?? 'approved' };
  }

  const local = readLocalUserData();
  const nextStatus: MemoryStatus =
    payload.privacy === 'private' || AUTO_APPROVE ? 'approved' : 'pending';

  writeLocalUserData({
    ...local,
    memories: local.memories.map((m) =>
      m.id === payload.memoryId && m.userId === user.id
        ? {
            ...m,
            title,
            story,
            eventYear: payload.eventYear,
            privacy: payload.privacy,
            buildingType: payload.buildingType,
            isMilestone: payload.isMilestone ?? m.isMilestone,
            authorDisplayName: payload.privacy === 'anonymous' ? 'A visitor' : user.username,
            status: nextStatus,
          }
        : m
    ),
    buildings: local.buildings.map((b) =>
      b.memoryId === payload.memoryId
        ? {
            ...b,
            title,
            eventYear: payload.eventYear,
            privacy: payload.privacy,
            buildingType: payload.buildingType,
            isMilestone: payload.isMilestone ?? b.isMilestone,
            status: nextStatus,
          }
        : b
    ),
  });

  return { status: nextStatus };
}

export async function deleteOwnMemory(memoryId: string, userId: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { data: mediaRows } = await supabase
      .from('media')
      .select('storage_path')
      .eq('memory_id', memoryId);

    const { error } = await supabase
      .from('memories')
      .delete()
      .eq('id', memoryId)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);

    const paths = (mediaRows ?? [])
      .map((r) => r.storage_path as string | null)
      .filter((p): p is string => Boolean(p));
    if (paths.length > 0) {
      await supabase.storage.from('memory-media').remove(paths).catch(() => undefined);
    }
    return;
  }

  const local = readLocalUserData();
  const nextSaved: Record<string, string[]> = {};
  for (const [uid, ids] of Object.entries(local.savedByUser)) {
    nextSaved[uid] = ids.filter((id) => id !== memoryId);
  }
  writeLocalUserData({
    ...local,
    memories: local.memories.filter((m) => !(m.id === memoryId && m.userId === userId)),
    buildings: local.buildings.filter((b) => b.memoryId !== memoryId),
    savedByUser: nextSaved,
  });
}

export async function getSavedMemoryIds(userId: string | null): Promise<string[]> {
  if (!userId) return [];
  if (isSupabaseConfigured && supabase) {
    const { data } = await supabase
      .from('saved_memories')
      .select('memory_id')
      .eq('user_id', userId);
    return (data ?? []).map((r) => r.memory_id as string);
  }
  const local = readLocalUserData();
  return local.savedByUser[userId] ?? [];
}

export async function toggleSavedMemory(
  memoryId: string,
  userId: string,
  currentlySaved: boolean
): Promise<boolean> {
  if (isSupabaseConfigured && supabase) {
    if (currentlySaved) {
      const { error } = await supabase
        .from('saved_memories')
        .delete()
        .eq('user_id', userId)
        .eq('memory_id', memoryId);
      if (error) throw new Error(error.message);
      return false;
    }
    const { error } = await supabase
      .from('saved_memories')
      .insert({ user_id: userId, memory_id: memoryId });
    if (error) throw new Error(error.message);
    return true;
  }

  const local = readLocalUserData();
  const current = local.savedByUser[userId] ?? [];
  const next = currentlySaved
    ? current.filter((id) => id !== memoryId)
    : Array.from(new Set([...current, memoryId]));
  writeLocalUserData({
    ...local,
    savedByUser: { ...local.savedByUser, [userId]: next },
  });
  return !currentlySaved;
}

export async function submitMemoryReport(
  payload: ReportPayload,
  userId: string | null
): Promise<{ submittedToDatabase: boolean; message: string }> {
  if (!userId) {
    throw new Error('Please sign in first so we can send your note to moderators.');
  }

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('reports').insert({
      memory_id: payload.memoryId,
      reporter_id: userId,
      reason: payload.reason,
    });
    if (error) throw new Error(error.message);
    return {
      submittedToDatabase: true,
      message: 'Thank you. Your note has been logged for moderator review.',
    };
  }

  const local = readLocalUserData();
  const recentReports = local.reports.filter(
    (r) =>
      r.reporterId === userId &&
      Date.now() - new Date(r.createdAt).getTime() < 24 * 60 * 60 * 1000
  );
  if (recentReports.length >= 10) {
    throw new Error('You have submitted several reports today. A caretaker will review them shortly.');
  }

  writeLocalUserData({
    ...local,
    reports: [
      ...local.reports,
      {
        id: `rep-${Date.now()}`,
        memoryId: payload.memoryId,
        reporterId: userId,
        reason: sanitizePlainText(payload.reason, 200),
        createdAt: new Date().toISOString(),
      },
    ],
  });
  return {
    submittedToDatabase: true,
    message: 'Thank you. Your note has been logged for care review.',
  };
}

export async function submitContactRequest(payload: {
  kind: 'removal' | 'privacy' | 'accessibility' | 'general';
  memoryId?: string;
  replyEmail: string;
  message: string;
}): Promise<{ message: string }> {
  const cleanEmail = sanitizePlainText(payload.replyEmail, 254);
  const cleanMessage = sanitizePlainText(payload.message, 2000);
  const cleanMemoryId = payload.memoryId ? sanitizePlainText(payload.memoryId, 64) : undefined;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please provide a valid email address so a caretaker can reply.');
  }
  if (cleanMessage.length < 10) {
    throw new Error('Please share a little more context (at least 10 characters).');
  }

  if (isSupabaseConfigured && supabase) {
    const isUuid =
      cleanMemoryId &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        cleanMemoryId
      );
    const { error } = await supabase.from('contact_requests').insert({
      request_kind: payload.kind,
      memory_id: isUuid ? cleanMemoryId : null,
      reply_email: cleanEmail,
      message: cleanMessage,
    });
    if (error) throw new Error(error.message);
    return {
      message:
        'Thank you. Your note has been received by the archive stewards. We respond calmly and promptly.',
    };
  }

  const local = readLocalUserData();
  writeLocalUserData({
    ...local,
    contactRequests: [
      ...(local.contactRequests ?? []),
      {
        id: `cnt-${Date.now()}`,
        kind: payload.kind,
        memoryId: cleanMemoryId,
        replyEmail: cleanEmail,
        message: cleanMessage,
        createdAt: new Date().toISOString(),
      },
    ],
  });
  return {
    message: 'Thank you. Your message has been logged in this local environment.',
  };
}

/**
 * Attaches an EXIF-stripped keepsake photograph to any selective place memory
 * (owner memory or shared landmark place) across all city sections.
 */
export async function attachPhotoToMemory(
  memoryId: string,
  user: AuthUser,
  input: { blob?: Blob; dataUrl: string }
): Promise<MemoryMedia> {
  const nowIso = new Date().toISOString();

  if (isSupabaseConfigured && supabase) {
    if (!input.blob) {
      throw new Error('Please choose a valid JPG, PNG, or WebP photograph.');
    }
    const randomId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const storagePath = `${user.id}/places/${memoryId}/${randomId}.webp`;
    const { error: uploadErr } = await supabase.storage
      .from('memory-media')
      .upload(storagePath, input.blob, {
        contentType: 'image/webp',
        upsert: false,
      });
    if (uploadErr) {
      throw new Error(`Could not upload photograph: ${uploadErr.message}`);
    }

    const { data: inserted, error: insertErr } = await supabase
      .from('media')
      .insert({
        memory_id: memoryId,
        media_url: `storage:${storagePath}`,
        media_type: 'image',
        storage_path: storagePath,
      })
      .select('id, memory_id, media_url, media_type, created_at')
      .single();

    if (insertErr) {
      await supabase.storage.from('memory-media').remove([storagePath]).catch(() => undefined);
      throw new Error(`Could not save photograph record: ${insertErr.message}`);
    }

    return {
      id: inserted.id as string,
      memoryId: inserted.memory_id as string,
      mediaUrl: input.dataUrl,
      mediaType: 'image',
      createdAt: (inserted.created_at as string) ?? nowIso,
    };
  }

  const local = readLocalUserData();
  const newMedia: MemoryMedia = {
    id: `med-${user.id.slice(0, 8)}-${Date.now()}`,
    memoryId,
    mediaUrl: input.dataUrl,
    mediaType: 'image',
    createdAt: nowIso,
  };

  const isLocalMemory = local.memories.some((m) => m.id === memoryId);
  if (isLocalMemory) {
    writeLocalUserData({
      ...local,
      memories: local.memories.map((m) =>
        m.id === memoryId ? { ...m, media: [...m.media, newMedia] } : m
      ),
    });
    return newMedia;
  }

  const fallbackElement = getElementMemoryRecord(memoryId);
  const seedDetail =
    SEED_DATASET.memoriesById[memoryId] ??
    (fallbackElement ? toElementMemoryDetail(fallbackElement) : null);
  if (!seedDetail) {
    throw new Error('Could not find this memory to attach a photograph.');
  }

  const prevOv = local.seedOverrides?.[memoryId] ?? {};
  const prevMedia = prevOv.media ?? seedDetail.media;
  writeLocalUserData({
    ...local,
    seedOverrides: {
      ...(local.seedOverrides ?? {}),
      [memoryId]: {
        ...prevOv,
        media: [...prevMedia, newMedia],
      },
    },
  });

  return newMedia;
}

export async function removePhotoFromMemory(
  memoryId: string,
  mediaId: string,
  user: AuthUser
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { data: mediaRow } = await supabase
      .from('media')
      .select('storage_path')
      .eq('id', mediaId)
      .eq('memory_id', memoryId)
      .maybeSingle();

    const { error } = await supabase.from('media').delete().eq('id', mediaId);
    if (error) throw new Error(error.message);

    const path = mediaRow?.storage_path as string | null;
    if (path && path.startsWith(`${user.id}/`)) {
      await supabase.storage.from('memory-media').remove([path]).catch(() => undefined);
    }
    return;
  }

  const local = readLocalUserData();
  const isLocalMemory = local.memories.some((m) => m.id === memoryId);
  if (isLocalMemory) {
    writeLocalUserData({
      ...local,
      memories: local.memories.map((m) =>
        m.id === memoryId
          ? { ...m, media: m.media.filter((med) => med.id !== mediaId) }
          : m
      ),
    });
    return;
  }

  const fallbackElement = getElementMemoryRecord(memoryId);
  const seedDetail =
    SEED_DATASET.memoriesById[memoryId] ??
    (fallbackElement ? toElementMemoryDetail(fallbackElement) : null);
  if (!seedDetail) return;
  const prevOv = local.seedOverrides?.[memoryId] ?? {};
  const prevMedia = prevOv.media ?? seedDetail.media;
  writeLocalUserData({
    ...local,
    seedOverrides: {
      ...(local.seedOverrides ?? {}),
      [memoryId]: {
        ...prevOv,
        media: prevMedia.filter((med) => med.id !== mediaId),
      },
    },
  });
}

/**
 * Allows signed-in residents (e.g. linked Gmail account) to add a personal memory note
 * onto any city element (lamplight, mosque, train, tree, fountain, store, monument, or place).
 */
export async function addElementMemoryNote(
  memoryId: string,
  user: AuthUser,
  input: { title: string; text: string }
): Promise<void> {
  const title = sanitizePlainText(input.title, 80);
  const text = sanitizePlainText(input.text, 2000);
  if (title.length < 2 || text.length < 4) {
    throw new Error('Please write both a short heading and your memory note.');
  }
  const safety = screenContentSafety(title, text);
  if (!safety.ok) throw new Error(safety.reason);

  const local = readLocalUserData();
  const baseMem =
    local.memories.find((m) => m.id === memoryId) ??
    SEED_DATASET.memoriesById[memoryId] ??
    (() => {
      const el = getElementMemoryRecord(memoryId);
      return el ? toElementMemoryDetail(el) : null;
    })();

  if (!baseMem) {
    throw new Error('That city place could not be found.');
  }

  const nextNum =
    ((local.seedOverrides?.[memoryId]?.chapters ?? baseMem.chapters)?.length ?? 0) + 1;
  const chapter = {
    id: `note-${user.id.slice(0, 8)}-${Date.now()}`,
    memoryId,
    chapterNumber: nextNum,
    title: `${title} — ${user.username}`,
    text,
    createdAt: new Date().toISOString(),
  };

  const isLocalMemory = local.memories.some((m) => m.id === memoryId);
  if (isLocalMemory) {
    writeLocalUserData({
      ...local,
      memories: local.memories.map((m) =>
        m.id === memoryId ? { ...m, chapters: [...(m.chapters ?? []), chapter] } : m
      ),
    });
    return;
  }

  const prevOv = local.seedOverrides?.[memoryId] ?? {};
  const prevChapters = prevOv.chapters ?? baseMem.chapters ?? [];
  writeLocalUserData({
    ...local,
    seedOverrides: {
      ...(local.seedOverrides ?? {}),
      [memoryId]: {
        ...prevOv,
        chapters: [...prevChapters, chapter],
      },
    },
  });
}
