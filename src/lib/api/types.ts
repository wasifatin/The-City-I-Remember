export type DistrictId =
  | 'childhood-lane'
  | 'garden-of-bonds'
  | 'learning-quarter'
  | 'forgotten-station'
  | 'dream-district'
  | 'quiet-gardens'
  | 'grove';

export type MemoryCategory =
  | 'childhood'
  | 'friendship'
  | 'family'
  | 'love'
  | 'education'
  | 'travel'
  | 'achievement'
  | 'loss'
  | 'growth'
  | 'peaceful_moments'
  | 'other';

export type MemoryPrivacy = 'public' | 'anonymous' | 'private';
export type MemoryStatus = 'pending' | 'approved' | 'rejected' | 'hidden';
export type MemoryKind = 'memory' | 'unfinished';

export type BuildingType =
  | 'house'
  | 'garden'
  | 'lighthouse'
  | 'observatory'
  | 'cafe'
  | 'lantern'
  | 'fountain'
  | 'school'
  | 'college'
  | 'university'
  | 'mosque'
  | 'playground'
  | 'bazaar'
  | 'shaheed_monument'
  | 'station'
  | 'monument'
  | 'lake';

export type AppRoute =
  | '/'
  | '/archive'
  | '/my-memories'
  | '/admin'
  | '/recap'
  | '/about'
  | '/privacy'
  | '/terms'
  | '/guidelines'
  | '/contact'
  | '/support'
  | '/credits'
  | '/404'
  | '/500';

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  avatarUrl?: string;
  isAdmin?: boolean;
  isBlocked?: boolean;
  needsDisplayNamePrompt?: boolean;
}

export interface DistrictVisualTheme {
  lightColor: string;
  accentColor: string;
  fogDensity: number;
  ambientMood: string;
  subtitle: string;
  sensitiveNote?: string;
}

export interface District {
  id: DistrictId;
  name: string;
  description: string;
  visualTheme: DistrictVisualTheme;
  sortOrder: number;
}

export interface CityBuilding {
  id: string;
  memoryId: string;
  buildingType: BuildingType;
  districtId: DistrictId;
  posX: number;
  posZ: number;
  rotationY: number;
  scale: number;
  title: string;
  eventYear: number;
  category?: MemoryCategory;
  emotionTags?: string[];
  privacy: MemoryPrivacy;
  featured: boolean;
  status?: MemoryStatus;
  kind?: MemoryKind;
  constructionStage?: number; // 0..5 (5 = complete or regular building)
  isMilestone?: boolean;
  isOwner?: boolean;
  createdAt?: string;
}

export interface MemoryMedia {
  id: string;
  memoryId: string;
  mediaUrl: string;
  mediaType: 'image' | 'letter' | 'drawing';
  createdAt: string;
}

export interface MemoryChapter {
  id: string;
  memoryId: string;
  chapterNumber: number;
  title: string;
  text: string;
  createdAt: string;
}

export interface MemoryDetail {
  id: string;
  userId: string | null;
  authorDisplayName: string;
  isOwner?: boolean;
  title: string;
  story: string;
  category: MemoryCategory;
  eventYear: number;
  emotionTags: string[];
  privacy: MemoryPrivacy;
  status: MemoryStatus;
  kind?: MemoryKind;
  constructionStage?: number;
  isMilestone?: boolean;
  featured: boolean;
  reviewNote?: string | null;
  careFlagged?: boolean;
  createdAt: string;
  districtId: DistrictId;
  buildingType: BuildingType;
  media: MemoryMedia[];
  chapters?: MemoryChapter[];
}

export interface MemoryDraft {
  kind?: MemoryKind;
  category: MemoryCategory;
  title: string;
  story: string;
  eventYear: number;
  emotionTags: string[];
  photoDataUrl?: string;
  photoName?: string;
  photos?: { dataUrl: string; name: string }[];
  buildingType: BuildingType;
  districtId: DistrictId;
  privacy: MemoryPrivacy;
  isMilestone?: boolean;
  stepIndex: number;
  updatedAt: string;
}

export interface CreateMemoryPayload {
  kind?: MemoryKind;
  category: MemoryCategory;
  title: string;
  story: string;
  eventYear: number;
  emotionTags: string[];
  buildingType: BuildingType;
  districtId: DistrictId;
  privacy: MemoryPrivacy;
  isMilestone?: boolean;
  photoBlob?: Blob;
  photoDataUrl?: string;
  extraPhotos?: { blob?: Blob; dataUrl: string }[];
  idempotencyKey?: string;
}

export interface CreateMemoryResult {
  memory: MemoryDetail;
  building: CityBuilding;
}

export interface UpdateMemoryPayload {
  memoryId: string;
  title: string;
  story: string;
  eventYear: number;
  privacy: MemoryPrivacy;
  buildingType: BuildingType;
  isMilestone?: boolean;
}

export interface ReportPayload {
  memoryId: string;
  reason: string;
}

export interface SearchFilters {
  query: string;
  category: MemoryCategory | 'all';
  districtId: DistrictId | 'all';
  yearMin: number;
  yearMax: number;
  emotionTag: string | 'all';
  buildingType: BuildingType | 'all';
  collectionId: string | 'all';
  sort: 'newest' | 'oldest_event' | 'random';
}

export interface SearchResultItem {
  id: string;
  title: string;
  excerpt: string;
  category: MemoryCategory;
  eventYear: number;
  emotionTags: string[];
  privacy: MemoryPrivacy;
  featured: boolean;
  kind?: MemoryKind;
  createdAt: string;
  districtId: DistrictId;
  buildingType: BuildingType;
  mediaUrl?: string;
}

export interface CollectionInfo {
  id: string;
  title: string;
  description: string;
  memoryIds: string[];
}

export interface ModerationQueueItem {
  id: string;
  title: string;
  story: string;
  category: MemoryCategory;
  eventYear: number;
  emotionTags: string[];
  privacy: MemoryPrivacy;
  status: MemoryStatus;
  featured: boolean;
  reviewNote?: string | null;
  careFlagged: boolean;
  createdAt: string;
  districtId: DistrictId;
  buildingType: BuildingType;
  authorId: string | null;
  authorUsername: string;
  mediaUrl?: string;
}

export interface ReportGroup {
  memoryId: string;
  memoryTitle: string;
  memoryStatus: MemoryStatus;
  authorId: string | null;
  authorUsername: string;
  count: number;
  reasons: string[];
  latestAt: string;
}

export interface ModerationAuditEntry {
  id: string;
  adminId: string;
  adminName: string;
  memoryId: string | null;
  memoryTitle?: string;
  action: string;
  reason?: string | null;
  createdAt: string;
}

export interface ModerationStats {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  hidden: number;
  newThisWeek: number;
  openReports: number;
  byDistrict: { districtId: DistrictId; count: number }[];
  byCategory: { category: MemoryCategory; count: number }[];
}

export interface OwnerNotification {
  id: string;
  userId: string;
  memoryId: string | null;
  kind: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface MemoryConnectionItem {
  memoryId: string;
  relatedMemoryId: string;
  title: string;
  eventYear: number;
  districtId: DistrictId;
  score: number;
  reason: string;
}

export interface EchoResult {
  memoryId: string;
  title: string;
  eventYear: number;
  districtId: DistrictId;
  reason: string;
}

export interface TreeSettings {
  userId: string;
  isPublic: boolean;
  branchNames: Record<string, string>;
}

export interface CityLandmark {
  id: string;
  year: number;
  title: string;
  inscription: string;
  districtId: DistrictId;
  buildingType: BuildingType;
  posX: number;
  posZ: number;
  createdAt: string;
}

export interface AnnualRecapData {
  year: number;
  totalMemories: number;
  unfinishedCompleted: number;
  topCategories: { category: MemoryCategory; count: number }[];
  topEmotions: { emotion: string; count: number }[];
  districts: { districtId: DistrictId; count: number }[];
  busiestMonth: string;
  landmarks: CityLandmark[];
  personal: {
    memoriesAdded: number;
    topDistrict: DistrictId | null;
    milestonesCount: number;
  } | null;
}
