import type { SearchCreator, SearchGroup } from '@/types/catalog';
import type { LiveEvent } from '@/types/live';
import { apiEnabled, apiRequest as request } from '@/utils/api-client';

export type GlobalSearch = { creators: SearchCreator[]; groups: SearchGroup[]; lives: LiveEvent[] };

export const searchApi = {
  enabled: apiEnabled,
  search(query: string, signal?: AbortSignal) { return request<GlobalSearch>(`/v1/search?q=${encodeURIComponent(query)}`, { signal }); },
};
