import type { Anime, SearchMode, SearchResponse } from "../types";
import { api } from "./api";

export interface SearchFilters {
  query: string;
  top_k?: number;
  genre?: string;
  anime_type?: "TV" | "MOVIE";
  min_score?: number;
  year?: number;
}

export const searchService = {
  async hybrid(
    filters: SearchFilters,
    mode: SearchMode = "balanced",
  ): Promise<SearchResponse> {
    const { data } = await api.post<SearchResponse>("/search/hybrid", {
      ...filters,
      mode,
    });
    return data;
  },

  async semantic(filters: SearchFilters): Promise<SearchResponse> {
    const { data } = await api.post<SearchResponse>(
      "/search/semantic",
      filters,
    );
    return data;
  },

  async similar(id: number, topK = 8): Promise<Anime[]> {
    const { data } = await api.get<{ recommendations: Anime[] }>(
      `/anime/${id}/similar`,
      { params: { top_k: topK } },
    );
    return data.recommendations;
  },
};
