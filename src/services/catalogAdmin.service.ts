import axios from "axios";
import api from "./api";

export type CatalogAnimeType = "TV" | "MOVIE" | "ONA" | "OVA" | "SPECIAL";
export type CatalogAnimeStatus = "FINISHED" | "ONGOING" | "UPCOMING";
export type MetadataProvider = "anilist" | "mal" | "tmdb";
export type SyncFrequency = "daily" | "weekly";
export type IndexJobStatus =
  | "pending"
  | "processing"
  | "indexed"
  | "failed"
  | "not_eligible";

export interface AdminPage<T> {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
  items: T[];
}

export interface AdminAnime {
  id: number;
  title: string;
  english_title: string | null;
  japanese_title: string | null;
  synonyms: string[];
  type: string | null;
  status: string | null;
  episodes: number | null;
  year: number | null;
  season: string | null;
  duration_seconds: number | null;
  synopsis: string | null;
  content_rating: string | null;
  score: number | null;
  mal_score: number | null;
  mal_scored_by: number | null;
  mal_members: number | null;
  tmdb_score: number | null;
  tmdb_vote_count: number | null;
  tmdb_synopsis: string | null;
  tmdb_poster_url: string | null;
  tmdb_banner_url: string | null;
  tmdb_certifications: Array<Record<string, unknown>> | null;
  source_material: string | null;
  mal_id: number | null;
  anilist_id: number | null;
  anidb_id: number | null;
  kitsu_id: number | null;
  tmdb_id: number | null;
  tmdb_media_type: string | null;
  tmdb_season_number: number | null;
  tmdb_content_review_required: boolean | null;
  poster_url: string | null;
  thumbnail_url: string | null;
  banner_url: string | null;
  genres: string[];
  themes: string[];
  studios: string[];
  producers: string[];
  tags: string[];
  is_archived: boolean;
  archived_at: string | null;
  archived_by: number | null;
  duplicate_of: number | null;
  created_by: number | null;
  updated_by: number | null;
  created_at: string;
  updated_at: string;
  enrichment_sources: Record<string, unknown>;
}

export type AnimeWriteBody = Partial<
  Omit<
    AdminAnime,
    | "id"
    | "is_archived"
    | "archived_at"
    | "archived_by"
    | "duplicate_of"
    | "created_by"
    | "updated_by"
    | "created_at"
    | "updated_at"
    | "enrichment_sources"
  >
> & {
  title: string;
  type: CatalogAnimeType;
  status: CatalogAnimeStatus;
  duplicate_override?: boolean;
  source_attribution?: Record<string, unknown>;
};

export type AnimeUpdateBody = Partial<AnimeWriteBody>;

export interface AnimeListParams {
  page: number;
  page_size: number;
  search?: string;
  anime_type?: string;
  status?: string;
  year?: number;
  genre?: string;
  archived?: boolean;
}

export interface DuplicateMatch {
  anime: AdminAnime;
  matched_on: string[];
}

export interface DuplicateCheckBody {
  title?: string;
  english_title?: string | null;
  japanese_title?: string | null;
  mal_id?: number | null;
  anilist_id?: number | null;
  anidb_id?: number | null;
  kitsu_id?: number | null;
  tmdb_id?: number | null;
  exclude_anime_id?: number | null;
}

export interface ProviderStatus {
  provider: string;
  enabled: boolean;
  available: boolean;
  storage_allowed: boolean;
  ai_processing_allowed: boolean;
  reason?: string | null;
}

export interface ProviderAvailability {
  providers: Record<string, ProviderStatus>;
}

export interface ProviderRecord {
  title?: string;
  english_title?: string | null;
  japanese_title?: string | null;
  synonyms?: string[];
  type?: CatalogAnimeType | null;
  status?: CatalogAnimeStatus | null;
  episodes?: number | null;
  year?: number | null;
  season?: string | null;
  synopsis?: string | null;
  score?: number | null;
  mal_score?: number | null;
  mal_scored_by?: number | null;
  mal_members?: number | null;
  anilist_id?: number | null;
  mal_id?: number | null;
  anidb_id?: number | null;
  kitsu_id?: number | null;
  tmdb_id?: number | null;
  tmdb_media_type?: string | null;
  poster_url?: string | null;
  banner_url?: string | null;
  tmdb_poster_url?: string | null;
  tmdb_banner_url?: string | null;
  genres?: string[];
  themes?: string[];
  studios?: string[];
  producers?: string[];
  content_rating?: string | null;
  source_material?: string | null;
  tmdb_score?: number | null;
  tmdb_vote_count?: number | null;
  tmdb_synopsis?: string | null;
  tmdb_content_review_required?: boolean | null;
  tmdb_certifications?: Array<Record<string, unknown>> | null;
  source_attribution?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface ProviderSearchResult {
  provider: string;
  external_id: string;
  title: string;
  record: ProviderRecord;
}

export interface ProviderSearchResponse {
  provider: string;
  results: ProviderSearchResult[];
}

export interface ProviderPreview extends ProviderSearchResult {}

export interface IndexJob {
  id: number;
  anime_id: number;
  status: IndexJobStatus;
  attempts: number;
  error: string | null;
  generation_id: number | null;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  completed_at: string | null;
}

export interface IndexGeneration {
  id: number;
  parent_generation_id: number | null;
  status: string;
  artifact_path: string | null;
  manifest: Record<string, unknown>;
  created_at: string;
  activated_at: string | null;
}

export interface BulkPreviewRow {
  record_number: number;
  status: "valid" | "duplicate" | "invalid";
  errors: Array<{ field: string; message: string }>;
  duplicates: Array<{
    id: number;
    title: string;
    matched_on: string[];
  }>;
}

export interface BulkImportPreview {
  job_id: number;
  status: string;
  total_records: number;
  valid_records: number;
  duplicate_records: number;
  invalid_records: number;
  records: BulkPreviewRow[];
}

export type BulkApplyMode = "insert" | "skip" | "approved_update";

export interface BulkImportReport {
  job_id: number;
  status: string;
  inserted: number;
  updated: number;
  skipped: number;
  failed: number;
  records: Array<{
    record_number: number;
    status: string;
    anime_id?: number;
    errors: Array<{ field?: string; message: string }>;
  }>;
}

export interface BulkImportHistory {
  id: number;
  status: string;
  source_name: string | null;
  source_format: "csv" | "json";
  total_records: number;
  inserted_records: number;
  updated_records: number;
  skipped_records: number;
  failed_records: number;
  created_at: string;
  completed_at: string | null;
}

export interface SyncProviderConfig {
  provider: string;
  available: boolean;
  storage_allowed: boolean;
  enabled: boolean;
  frequency: SyncFrequency;
  require_review: true;
  queries: string[];
}

export interface SyncConfiguration {
  providers: SyncProviderConfig[];
}

export interface SyncHistoryItem {
  id: number;
  provider: string;
  status: string;
  discovered_count: number;
  updated_count: number;
  error: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
}

export interface SyncCandidate {
  provider: string;
  external_id: string;
  title: string;
  record: ProviderRecord;
  duplicates: Array<{
    anime_id: number;
    title: string;
    matched_on: string[];
  }>;
  review_status: string;
}

export interface SyncJob {
  id: number;
  provider: string;
  status: string;
  discovered_count: number;
  updated_count: number;
  report: {
    queries: string[];
    candidates: SyncCandidate[];
    errors: Array<Record<string, unknown>>;
  };
  error: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
}

export interface AuditLog {
  id: number;
  actor_id: number | null;
  action: string;
  entity_type: string;
  entity_id: number | null;
  details: Record<string, unknown>;
  created_at: string;
}

export const catalogQueryKeys = {
  root: ["admin", "catalog"] as const,
  anime: () => [...catalogQueryKeys.root, "anime"] as const,
  animeList: (params: AnimeListParams) =>
    [...catalogQueryKeys.anime(), params] as const,
  animeDetails: (id: number) =>
    [...catalogQueryKeys.anime(), id] as const,
  duplicates: (payload: DuplicateCheckBody) =>
    [...catalogQueryKeys.root, "duplicates", payload] as const,
  providers: () => [...catalogQueryKeys.root, "providers"] as const,
  providerSearch: (provider: string, query: string) =>
    [...catalogQueryKeys.providers(), provider, query] as const,
  providerPreview: (provider: string, externalId: string) =>
    [...catalogQueryKeys.providers(), provider, "preview", externalId] as const,
  indexJobs: () => [...catalogQueryKeys.root, "index", "jobs"] as const,
  indexJobList: (params: Record<string, unknown>) =>
    [...catalogQueryKeys.indexJobs(), params] as const,
  generations: () => [...catalogQueryKeys.root, "index", "generations"] as const,
  audit: () => [...catalogQueryKeys.root, "audit"] as const,
  auditList: (page: number, pageSize: number, animeId?: number) =>
    [...catalogQueryKeys.audit(), page, pageSize, animeId] as const,
  imports: () => [...catalogQueryKeys.root, "imports"] as const,
  importHistory: (page: number, pageSize: number) =>
    [...catalogQueryKeys.imports(), "history", page, pageSize] as const,
  sync: () => [...catalogQueryKeys.root, "sync"] as const,
  syncConfig: () => [...catalogQueryKeys.sync(), "config"] as const,
  syncHistory: (page: number, pageSize: number, provider?: string) =>
    [...catalogQueryKeys.sync(), "history", page, pageSize, provider] as const,
  syncJob: (id: number) => [...catalogQueryKeys.sync(), "job", id] as const,
};

export const catalogAdminService = {
  async listAnime(params: AnimeListParams): Promise<AdminPage<AdminAnime>> {
    const { data } = await api.get<AdminPage<AdminAnime>>(
      "/admin/catalog/anime",
      { params },
    );
    return data;
  },

  async getAnime(id: number): Promise<AdminAnime> {
    const { data } = await api.get<AdminAnime>(`/admin/catalog/anime/${id}`);
    return data;
  },

  async checkDuplicates(
    payload: DuplicateCheckBody,
  ): Promise<{ matches: DuplicateMatch[] }> {
    const { data } = await api.post<{ matches: DuplicateMatch[] }>(
      "/admin/catalog/anime/duplicates/check",
      payload,
    );
    return data;
  },

  async createAnime(payload: AnimeWriteBody): Promise<AdminAnime> {
    const { data } = await api.post<AdminAnime>(
      "/admin/catalog/anime",
      payload,
    );
    return data;
  },

  async updateAnime(id: number, payload: AnimeUpdateBody): Promise<AdminAnime> {
    const { data } = await api.put<AdminAnime>(
      `/admin/catalog/anime/${id}`,
      payload,
    );
    return data;
  },

  async archiveAnime(id: number, reason?: string): Promise<AdminAnime> {
    const { data } = await api.post<AdminAnime>(
      `/admin/catalog/anime/${id}/archive`,
      { reason: reason || null },
    );
    return data;
  },

  async restoreAnime(id: number, reason?: string): Promise<AdminAnime> {
    const { data } = await api.post<AdminAnime>(
      `/admin/catalog/anime/${id}/restore`,
      { reason: reason || null },
    );
    return data;
  },

  async listAuditLogs(params: {
    page: number;
    page_size: number;
    anime_id?: number;
  }): Promise<AdminPage<AuditLog>> {
    const { data } = await api.get<AdminPage<AuditLog>>(
      "/admin/catalog/audit-logs",
      { params },
    );
    return data;
  },

  async getProviders(): Promise<ProviderAvailability> {
    const { data } = await api.get<ProviderAvailability>(
      "/admin/catalog/providers",
    );
    return data;
  },

  async searchProvider(
    provider: MetadataProvider,
    query: string,
    limit = 10,
  ): Promise<ProviderSearchResponse> {
    const { data } = await api.get<ProviderSearchResponse>(
      `/admin/catalog/providers/${provider}/search`,
      { params: { q: query, limit } },
    );
    return data;
  },

  async previewProvider(
    provider: MetadataProvider,
    externalId: string,
  ): Promise<ProviderPreview> {
    const { data } = await api.get<ProviderPreview>(
      `/admin/catalog/providers/${provider}/preview`,
      { params: { external_id: externalId } },
    );
    return data;
  },

  async importProviderRecord(
    provider: MetadataProvider,
    payload: {
      external_id: string;
      approved: true;
      duplicate_override: boolean;
    },
  ): Promise<AdminAnime> {
    const { data } = await api.post<AdminAnime>(
      `/admin/catalog/providers/${provider}/import`,
      payload,
    );
    return data;
  },

  async listIndexJobs(params: {
    page: number;
    page_size: number;
    job_status?: IndexJobStatus;
  }): Promise<AdminPage<IndexJob>> {
    const { data } = await api.get<AdminPage<IndexJob>>(
      "/admin/catalog/index/jobs",
      { params },
    );
    return data;
  },

  async listGenerations(params: {
    page: number;
    page_size: number;
  }): Promise<AdminPage<IndexGeneration>> {
    const { data } = await api.get<AdminPage<IndexGeneration>>(
      "/admin/catalog/index/generations",
      { params },
    );
    return data;
  },

  async queueReindex(animeId: number): Promise<{
    job_id: number;
    anime_id: number;
    status: "pending";
  }> {
    const { data } = await api.post(
      `/admin/catalog/anime/${animeId}/reindex`,
    );
    return data;
  },

  async retryIndexJob(jobId: number): Promise<{
    job_id: number;
    anime_id: number;
    status: "pending";
  }> {
    const { data } = await api.post(
      `/admin/catalog/index/jobs/${jobId}/retry`,
    );
    return data;
  },

  async rollbackGeneration(generationId: number): Promise<{
    generation_id: number;
    status: "active";
  }> {
    const { data } = await api.post(
      `/admin/catalog/index/generations/${generationId}/rollback`,
    );
    return data;
  },

  async getImportTemplate(format: "csv" | "json"): Promise<Blob> {
    const { data } = await api.get<Blob>(
      `/admin/catalog/imports/template.${format}`,
      { responseType: "blob" },
    );
    return data;
  },

  async previewImport(
    content: string,
    format: "csv" | "json",
    sourceName: string,
  ): Promise<BulkImportPreview> {
    const { data } = await api.post<BulkImportPreview>(
      "/admin/catalog/imports/preview",
      content,
      {
        params: { source_format: format, source_name: sourceName },
        headers: {
          "Content-Type": format === "csv" ? "text/csv" : "application/json",
        },
      },
    );
    return data;
  },

  async applyImport(
    jobId: number,
    payload: {
      mode: BulkApplyMode;
      approved: true;
      approve_overwrites: boolean;
    },
  ): Promise<BulkImportReport> {
    const { data } = await api.post<BulkImportReport>(
      `/admin/catalog/imports/${jobId}/apply`,
      payload,
    );
    return data;
  },

  async listImportHistory(params: {
    page: number;
    page_size: number;
  }): Promise<AdminPage<BulkImportHistory>> {
    const { data } = await api.get<AdminPage<BulkImportHistory>>(
      "/admin/catalog/imports",
      { params },
    );
    return data;
  },

  async getSyncConfiguration(): Promise<SyncConfiguration> {
    const { data } = await api.get<SyncConfiguration>(
      "/admin/catalog/sync/config",
    );
    return data;
  },

  async updateSyncConfiguration(
    provider: MetadataProvider,
    payload: {
      enabled: boolean;
      frequency: SyncFrequency;
      queries: string[];
      require_review: true;
      approved: true;
    },
  ): Promise<Omit<SyncProviderConfig, "available" | "storage_allowed">> {
    const { data } = await api.put(
      `/admin/catalog/sync/config/${provider}`,
      payload,
    );
    return data;
  },

  async runSync(payload: {
    provider: MetadataProvider;
    queries: string[];
  }): Promise<{ job_id: number; status: "pending" }> {
    const { data } = await api.post(
      "/admin/catalog/sync/run",
      payload,
    );
    return data;
  },

  async runScheduledSync(): Promise<{
    job_ids: number[];
    total: number;
    skipped: Array<{ provider: string; reason: string }>;
  }> {
    const { data } = await api.post(
      "/admin/catalog/sync/scheduled/run",
    );
    return data;
  },

  async listSyncHistory(params: {
    page: number;
    page_size: number;
    provider?: MetadataProvider;
  }): Promise<AdminPage<SyncHistoryItem>> {
    const { data } = await api.get<AdminPage<SyncHistoryItem>>(
      "/admin/catalog/sync/history",
      { params },
    );
    return data;
  },

  async getSyncJob(jobId: number): Promise<SyncJob> {
    const { data } = await api.get<SyncJob>(
      `/admin/catalog/sync/jobs/${jobId}`,
    );
    return data;
  },

  async approveSyncCandidates(
    jobId: number,
    payload: {
      approved: true;
      decisions: Array<{
        candidate_index: number;
        action: "insert" | "update" | "skip";
        anime_id?: number;
        fields?: string[];
      }>;
    },
  ): Promise<{
    job_id: number;
    applied: Array<{
      candidate_index: number;
      anime_id?: number;
      status: string;
    }>;
  }> {
    const { data } = await api.post(
      `/admin/catalog/sync/jobs/${jobId}/approve`,
      payload,
    );
    return data;
  },
};

export function getCatalogApiError(error: unknown): string {
  if (!axios.isAxiosError(error)) {
    return error instanceof Error ? error.message : "The request failed.";
  }

  const status = error.response?.status;
  const responseData: unknown = error.response?.data;
  let detail: unknown;
  if (typeof responseData === "object" && responseData !== null && "detail" in responseData) {
    detail = responseData.detail;
  }

  if (typeof detail === "string" && detail.trim()) return detail;
  if (typeof detail === "object" && detail !== null && "message" in detail) {
    const message = detail.message;
    if (typeof message === "string" && message.trim()) return message;
  }
  if (Array.isArray(detail)) {
    const validationMessages = detail
      .map((item) => {
        if (typeof item !== "object" || item === null || !("msg" in item)) return null;
        const field = "loc" in item && Array.isArray(item.loc)
          ? item.loc.slice(1).join(".")
          : "";
        return typeof item.msg === "string"
          ? `${field ? `${field}: ` : ""}${item.msg}`
          : null;
      })
      .filter((message): message is string => message !== null);
    if (validationMessages.length > 0) return validationMessages.join(" ");
  }

  switch (status) {
    case 401:
      return "Your administrator session has expired. Sign in again.";
    case 403:
      return "Your account is not permitted to perform this administrator action.";
    case 404:
      return "The requested catalog record or job was not found.";
    case 409:
      return "The operation conflicts with existing data or the current job state.";
    case 413:
      return "The import file exceeds the backend size or record-count limit.";
    case 422:
      return "The backend rejected one or more request fields.";
    case 429:
      return "The service is receiving too many requests. Wait briefly and retry.";
    case 502:
      return "The metadata provider returned an invalid response. Retry later.";
    case 503:
      return "The catalog service or provider is temporarily unavailable.";
    default:
      return error.message || "The request failed.";
  }
}

export function getCatalogApiStatus(error: unknown): number | undefined {
  return axios.isAxiosError(error) ? error.response?.status : undefined;
}

export function getDuplicateMatchesFromError(error: unknown): DuplicateMatch[] {
  if (!axios.isAxiosError(error)) return [];
  const responseData: unknown = error.response?.data;
  if (
    typeof responseData !== "object"
    || responseData === null
    || !("detail" in responseData)
  ) {
    return [];
  }
  const detail = responseData.detail;
  if (
    typeof detail !== "object"
    || detail === null
    || !("duplicates" in detail)
    || !Array.isArray(detail.duplicates)
  ) {
    return [];
  }
  return detail.duplicates as DuplicateMatch[];
}
