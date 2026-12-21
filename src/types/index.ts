export type WatchStatus =
  | "watching"
  | "completed"
  | "plan_to_watch"
  | "on_hold"
  | "dropped";

export type SearchMode = "fast" | "balanced" | "deep";
export type UserRole = "user" | "admin";

export interface Anime {
  id: number;
  mal_id?: number | null;
  title: string;
  original_title?: string;
  english_title?: string | null;
  japanese_title?: string | null;
  type?: string | null;
  status?: string | null;
  episodes?: number | null;
  year?: number | null;
  season?: string | null;
  score?: number | null;
  rating_count?: number | null;
  members?: number | null;
  poster_url?: string | null;
  thumbnail_url?: string | null;
  banner_url?: string | null;
  content_rating?: string | null;
  genres: string[];
  synopsis?: string | null;
  studios?: string[];
  producers?: string[];
  themes?: string[];
  favorites?: number | null;
  rank?: number | null;
  popularity_rank?: number | null;
  alternative_titles?: string[];
  related_anime?: Anime[];
}

export interface AnimePage {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
  items: Anime[];
}

export interface User {
  id: number;
  username: string;
  email: string;
  role?: UserRole;
  created_at?: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: "bearer";
  user: User;
}

export interface LibraryEntry {
  anime: Anime;
  watch_status: WatchStatus | null;
  rating: number | null;
  is_favorite: boolean;
  updated_at: string;
}

export interface LibraryPage {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
  items: LibraryEntry[];
}

export interface LibraryStats {
  watchlist_total: number;
  watch_status: Record<WatchStatus, number>;
  favorites: number;
  rated_anime: number;
  average_rating: number | null;
}

export interface SearchResponse {
  engine: string;
  query: string;
  count: number;
  results: Anime[];
  mode?: SearchMode;
  diagnostics?: Record<string, number>;
  latency_ms?: number;
}

export interface EvaluationResult {
  model: string;
  users?: number;
  precision?: number;
  recall?: number;
  ndcg?: number;
  hit_rate?: number;
  mrr?: number;
  coverage?: number;
  weights?: Record<string, number>;
}

export interface EvaluationResponse {
  evaluation_type: string;
  test_users: number;
  top_k: number;
  selected_model: string;
  ndcg_improvement_percent: number;
  results: EvaluationResult[];
}

export interface AIResponse {
  engine?: string;
  question?: string;
  status: string;
  intent?: string;
  answer: string;
  sources: AnimeSource[];
  recommendations: AnimeSource[];
  latency_ms?: number;
  personalized?: boolean;
}

export interface AnimeSource extends Anime {
  anime_id: number;
  source_id: string;
  source_url?: string | null;
}

export interface AIStatus {
  rag_loaded: boolean;
  rag_version: string;
  llm_model: string | null;
}

export interface ApiErrorResponse {
  detail?: string;
}
