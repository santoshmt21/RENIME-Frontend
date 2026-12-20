import type { Anime, AnimePage } from "../types";
import { api } from "./api";

export interface AnimeFilters {
  page?: number;
  limit?: number;
  search?: string;
  genre?: string;
  anime_type?: "TV" | "MOVIE";
  year?: number;
  min_score?: number;
  sort?: "popular" | "top_rated" | "newest" | "title";
}

export const animeService = {
  async browse(filters: AnimeFilters = {}): Promise<AnimePage> {
    const { data } = await api.get<AnimePage>("/anime", {
      params: filters,
    });
    return data;
  },

  async getById(id: number): Promise<Anime> {
    const { data } = await api.get<Anime>(`/anime/${id}`);
    return data;
  },

  async getPopular(page = 1, limit = 12): Promise<AnimePage> {
    const { data } = await api.get<AnimePage>("/anime/popular", {
      params: { page, limit },
    });
    return data;
  },

  async getTopRated(page = 1, limit = 12): Promise<AnimePage> {
    const { data } = await api.get<AnimePage>("/anime/top-rated", {
      params: { page, limit },
    });
    return data;
  },

  async getLatest(page = 1, limit = 12): Promise<AnimePage> {
    const { data } = await api.get<AnimePage>("/anime/latest", {
      params: { page, limit },
    });
    return data;
  },

  async getGenres(): Promise<string[]> {
    const { data } = await api.get<{ count: number; genres: string[] }>(
      "/genres",
    );
    return data.genres;
  },

  async getSimilar(id: number, topK = 8): Promise<Anime[]> {
    const { data } = await api.get<{ recommendations: Anime[] }>(
      `/anime/${id}/similar`,
      { params: { top_k: topK } },
    );
    return data.recommendations;
  },
};
