import { api } from "./api";

export interface SpotlightAnimeMetadata {
  id?: number;
  title?: string;
  original_title?: string | null;
  score?: number | null;
  score_source?: string | null;
  year?: number | null;
  episodes?: number | null;
  synopsis?: string | null;
  genres?: string[];
  studios?: string[];
}

export interface SpotlightItem {
  id: number;
  anime_id: number | null;
  title: string;
  image_url: string;
  description: string | null;
  content_type: "anime" | "movie" | "manga";
  external_url: string | null;
  custom_metadata: Record<string, unknown>;
  display_order: number;
  is_active: boolean;
  score?: number | null;
  score_source?: string | null;
  genres?: string[];
  studios?: string[];
  episodes?: number | null;
  year?: number | null;
  anime?: SpotlightAnimeMetadata | null;
}

export interface SpotlightPayload {
  anime_id: number | null;
  title: string;
  image_url: string;
  description: string | null;
  content_type: SpotlightItem["content_type"];
  external_url: string | null;
  custom_metadata: Record<string, unknown>;
  display_order: number;
  is_active: boolean;
}

export interface SiteSettings {
  intro_video_url?: string | null;
  intro_enabled?: boolean;
  spotlight_interval_ms?: number;
}

interface SpotlightResponse {
  total: number;
  items: SpotlightItem[];
}

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

const CACHE_TTL_MS = 30_000;
const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<unknown>>();
let cacheGeneration = 0;

async function cachedGet<T>(key: string, path: string): Promise<T> {
  const existing = cache.get(key);
  if (existing && existing.expiresAt > Date.now()) {
    return existing.value as T;
  }

  const pending = inFlight.get(key);
  if (pending) return pending as Promise<T>;

  const requestGeneration = cacheGeneration;
  const request = api.get<T>(path).then(({ data }) => {
    if (requestGeneration === cacheGeneration) {
      cache.set(key, { value: data, expiresAt: Date.now() + CACHE_TTL_MS });
    }
    return data;
  }).finally(() => {
    if (inFlight.get(key) === request) inFlight.delete(key);
  });
  inFlight.set(key, request);
  return request;
}

function normalizeSpotlightResponse(data: unknown): SpotlightResponse {
  const items = Array.isArray(data)
    ? data
    : typeof data === "object" && data !== null && "items" in data
      ? data.items
      : null;

  if (!Array.isArray(items)) {
    throw new Error("The Spotlight response has an invalid format.");
  }

  const sortedItems = [...items as SpotlightItem[]].sort(
    (left, right) =>
      left.display_order - right.display_order || left.id - right.id,
  );
  return {
    total: sortedItems.length,
    items: sortedItems,
  };
}

export function invalidateCmsCache(): void {
  cacheGeneration += 1;
  cache.clear();
  inFlight.clear();
}

export const cmsService = {
  async getPublicSpotlight(): Promise<SpotlightResponse> {
    const data = await cachedGet<unknown>("public-spotlight", "/spotlight");
    return normalizeSpotlightResponse(data);
  },

  getPublicSiteSettings(): Promise<SiteSettings> {
    return cachedGet("public-site-settings", "/site-settings");
  },

  async getAdminProfile(): Promise<Record<string, unknown>> {
    return (await api.get<Record<string, unknown>>("/admin/me")).data;
  },

  async getAdminSpotlight(): Promise<SpotlightItem[]> {
    const data = await cachedGet<unknown>(
      "admin-spotlight",
      "/admin/spotlight",
    );
    return normalizeSpotlightResponse(data).items;
  },

  getAdminSiteSettings(): Promise<SiteSettings> {
    return cachedGet("admin-site-settings", "/admin/site-settings");
  },

  async createSpotlight(payload: SpotlightPayload): Promise<SpotlightItem> {
    const { data } = await api.post<SpotlightItem>("/admin/spotlight", payload);
    invalidateCmsCache();
    return data;
  },

  async updateSpotlight(
    id: number,
    payload: SpotlightPayload,
  ): Promise<SpotlightItem> {
    const { data } = await api.put<SpotlightItem>(
      `/admin/spotlight/${id}`,
      payload,
    );
    invalidateCmsCache();
    return data;
  },

  async deleteSpotlight(id: number): Promise<void> {
    await api.delete(`/admin/spotlight/${id}`);
    invalidateCmsCache();
  },

  async setSpotlightVisibility(
    id: number,
    isActive: boolean,
  ): Promise<SpotlightItem> {
    const { data } = await api.patch<SpotlightItem>(
      `/admin/spotlight/${id}/visibility`,
      { is_active: isActive },
    );
    invalidateCmsCache();
    return data;
  },

  async reorderSpotlight(itemIds: number[]): Promise<SpotlightItem[]> {
    const { data } = await api.put<unknown>("/admin/spotlight/reorder", {
      item_ids: itemIds,
    });
    invalidateCmsCache();
    return normalizeSpotlightResponse(data).items;
  },

  async updateSiteSettings(
    settings: Partial<SiteSettings>,
  ): Promise<SiteSettings> {
    const { data } = await api.patch<SiteSettings>(
      "/admin/site-settings",
      settings,
    );
    invalidateCmsCache();
    return data;
  },
};
