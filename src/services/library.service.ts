import type {
  LibraryPage,
  LibraryStats,
  WatchStatus,
} from "../types";
import { api } from "./api";

export const libraryService = {
  async watchlist(
    watchStatus?: WatchStatus,
    page = 1,
    limit = 24,
  ): Promise<LibraryPage> {
    const { data } = await api.get<LibraryPage>("/users/watchlist", {
      params: { watch_status: watchStatus, page, limit },
    });
    return data;
  },

  async favorites(page = 1, limit = 24): Promise<LibraryPage> {
    const { data } = await api.get<LibraryPage>("/users/favorites", {
      params: { page, limit },
    });
    return data;
  },

  async setWatchStatus(
    animeId: number,
    watchStatus: WatchStatus | null,
  ): Promise<void> {
    await api.put(`/users/watchlist/${animeId}`, {
      watch_status: watchStatus,
    });
  },

  async removeFromWatchlist(animeId: number): Promise<void> {
    await api.delete(`/users/watchlist/${animeId}`);
  },

  async setFavorite(animeId: number, isFavorite: boolean): Promise<void> {
    await api.put(`/users/favorites/${animeId}`, {
      is_favorite: isFavorite,
    });
  },

  async setRating(animeId: number, rating: number | null): Promise<void> {
    await api.put(`/users/ratings/${animeId}`, { rating });
  },

  async stats(): Promise<LibraryStats> {
    const { data } = await api.get<LibraryStats>("/users/stats");
    return data;
  },
};
