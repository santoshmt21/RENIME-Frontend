import type { Anime } from "../types";
import { api } from "./api";

export interface PersonalizedRecommendations {
  engine: string;
  favorite_ids: number[];
  count: number;
  latency_ms: number;
  recommendations: Anime[];
}

export const recommendationService = {
  async personalized(
    favoriteIds: number[] = [],
    watchedIds: number[] = [],
    topK = 12,
  ): Promise<PersonalizedRecommendations> {
    const { data } = await api.post<PersonalizedRecommendations>(
      "/recommendations/personalized",
      {
        favorite_ids: favoriteIds,
        watched_ids: watchedIds,
        top_k: topK,
      },
    );
    return data;
  },
};
