import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getCityBuildings,
  getDistricts,
  getMemory,
  getSavedMemoryIds,
  toggleSavedMemory,
} from '@/lib/api/cityApi';
import {
  getAnnualRecapData,
  getCityLandmarks,
  getCollections,
  getDiscoverFeed,
  getMyMemoriesList,
  getOwnerNotifications,
  getTreeSettings,
  searchPublicMemories,
} from '@/lib/api/phase45Api';
import type { SearchFilters } from '@/lib/api/types';

export const cityQueryKeys = {
  districts: ['city', 'districts'] as const,
  buildings: (userId: string | null) => ['city', 'buildings', userId ?? 'anon'] as const,
  memory: (id: string | null, userId: string | null) =>
    ['city', 'memory', id, userId ?? 'anon'] as const,
  savedIds: (userId: string | null) => ['city', 'saved', userId ?? 'anon'] as const,
  search: (filters: SearchFilters, page: number, userId: string | null) =>
    ['city', 'search', filters, page, userId ?? 'anon'] as const,
  collections: ['city', 'collections'] as const,
  discover: (tab: 'featured' | 'recent', offset: number, userId: string | null) =>
    ['city', 'discover', tab, offset, userId ?? 'anon'] as const,
  myMemories: (userId: string | null) => ['city', 'my-memories', userId ?? 'anon'] as const,
  notifications: (userId: string | null) => ['city', 'notifications', userId ?? 'anon'] as const,
  treeSettings: (userId: string | null) => ['city', 'tree-settings', userId ?? 'anon'] as const,
  landmarks: ['city', 'landmarks'] as const,
  recap: (year: number, userId: string | null) => ['city', 'recap', year, userId ?? 'anon'] as const,
};

export function useDistrictsQuery() {
  return useQuery({
    queryKey: cityQueryKeys.districts,
    queryFn: getDistricts,
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });
}

export function useCityBuildingsQuery(userId: string | null) {
  return useQuery({
    queryKey: cityQueryKeys.buildings(userId),
    queryFn: () => getCityBuildings(userId),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}

export function useMemoryDetailQuery(memoryId: string | null, userId: string | null) {
  return useQuery({
    queryKey: cityQueryKeys.memory(memoryId, userId),
    queryFn: () => getMemory(memoryId!, userId),
    enabled: Boolean(memoryId),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}

export function useSavedMemoryIdsQuery(userId: string | null) {
  return useQuery({
    queryKey: cityQueryKeys.savedIds(userId),
    queryFn: () => getSavedMemoryIds(userId),
    enabled: Boolean(userId),
    staleTime: 5 * 60 * 1000,
  });
}

export function useSearchMemoriesQuery(
  filters: SearchFilters,
  page: number,
  enabled = true,
  userId: string | null = null
) {
  return useQuery({
    queryKey: cityQueryKeys.search(filters, page, userId),
    queryFn: () => searchPublicMemories(filters, page, 12, userId),
    enabled,
    staleTime: 60 * 1000,
  });
}

export function useCollectionsQuery() {
  return useQuery({
    queryKey: cityQueryKeys.collections,
    queryFn: getCollections,
    staleTime: 10 * 60 * 1000,
  });
}

export function useDiscoverFeedQuery(
  tab: 'featured' | 'recent',
  offset: number,
  enabled: boolean,
  userId: string | null = null
) {
  return useQuery({
    queryKey: cityQueryKeys.discover(tab, offset, userId),
    queryFn: () => getDiscoverFeed(tab, 8, offset, userId),
    enabled,
    staleTime: 2 * 60 * 1000,
  });
}

export function useMyMemoriesQuery(userId: string | null) {
  return useQuery({
    queryKey: cityQueryKeys.myMemories(userId),
    queryFn: () => getMyMemoriesList(userId!),
    enabled: Boolean(userId),
  });
}

export function useNotificationsQuery(userId: string | null) {
  return useQuery({
    queryKey: cityQueryKeys.notifications(userId),
    queryFn: () => getOwnerNotifications(userId!),
    enabled: Boolean(userId),
  });
}

export function useTreeSettingsQuery(userId: string | null) {
  return useQuery({
    queryKey: cityQueryKeys.treeSettings(userId),
    queryFn: () => getTreeSettings(userId!),
    enabled: Boolean(userId),
  });
}

export function useCityLandmarksQuery() {
  return useQuery({
    queryKey: cityQueryKeys.landmarks,
    queryFn: getCityLandmarks,
    staleTime: 5 * 60 * 1000,
  });
}

export function useAnnualRecapQuery(year: number, userId: string | null, enabled = true) {
  return useQuery({
    queryKey: cityQueryKeys.recap(year, userId),
    queryFn: () => getAnnualRecapData(year, userId),
    enabled,
    staleTime: 3 * 60 * 1000,
  });
}

export function useToggleSaveMutation(userId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      memoryId,
      currentlySaved,
    }: {
      memoryId: string;
      currentlySaved: boolean;
    }) => {
      if (!userId) throw new Error('Sign in required');
      return toggleSavedMemory(memoryId, userId, currentlySaved);
    },
    onMutate: async ({ memoryId, currentlySaved }) => {
      const key = cityQueryKeys.savedIds(userId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<string[]>(key) ?? [];
      const next = currentlySaved
        ? previous.filter((id) => id !== memoryId)
        : Array.from(new Set([...previous, memoryId]));
      queryClient.setQueryData(key, next);
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(cityQueryKeys.savedIds(userId), context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: cityQueryKeys.savedIds(userId) });
    },
  });
}
