import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, Library, Star } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "../components/common/Button";
import { Loader } from "../components/common/Loader";
import { AnimeCard } from "../components/anime/AnimeCard";
import { libraryService } from "../services/library.service";
import type { WatchStatus } from "../types";
import { getErrorMessage } from "../services/api";
import { useAuth } from "../hooks/useAuth";

type LibraryTab = "watchlist" | "favorites";
const statuses: Array<{ value: WatchStatus | ""; label: string }> = [
  { value: "", label: "All statuses" },
  { value: "watching", label: "Watching" },
  { value: "completed", label: "Completed" },
  { value: "plan_to_watch", label: "Plan to watch" },
  { value: "on_hold", label: "On hold" },
  { value: "dropped", label: "Dropped" },
];

export function MyLibrary() {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<LibraryTab>("watchlist");
  const [status, setStatus] = useState<WatchStatus | "">("");

  const libraryQuery = useQuery({
    queryKey: ["library", tab, status],
    queryFn: () => tab === "favorites"
      ? libraryService.favorites()
      : libraryService.watchlist(status || undefined),
    enabled: isAuthenticated,
  });
  const statsQuery = useQuery({
    queryKey: ["library", "stats"],
    queryFn: libraryService.stats,
    enabled: isAuthenticated,
  });
  const removeFavorite = useMutation({
    mutationFn: (id: number) => libraryService.setFavorite(id, false),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["library"] }),
  });
  const removeWatch = useMutation({
    mutationFn: (id: number) => libraryService.removeFromWatchlist(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["library"] }),
  });

  if (!isAuthenticated) {
    return (
      <div className="auth-prompt panel">
        <span className="page-heading__icon"><Library /></span>
        <p className="eyebrow">YOUR PERSONAL SPACE</p>
        <h1>Keep your anime close.</h1>
        <p>Sign in to organize your watchlist, favorites, and ratings.</p>
        <Link className="button button--primary" to="/login">Sign in to your account</Link>
      </div>
    );
  }

  const entries = libraryQuery.data?.items ?? [];

  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">YOUR PERSONAL COLLECTION</p>
          <h1>My library</h1>
          <p>Everything you’re watching, saving, or coming back to.</p>
        </div>
        <span className="page-heading__icon"><Library /></span>
      </header>
      <div className="library-stats">
        <div className="panel library-stat"><Library size={18} /><span>Watchlist</span><strong>{statsQuery.data?.watchlist_total ?? "—"}</strong></div>
        <div className="panel library-stat"><Heart size={18} /><span>Favorites</span><strong>{statsQuery.data?.favorites ?? "—"}</strong></div>
        <div className="panel library-stat"><Star size={18} /><span>Rated</span><strong>{statsQuery.data?.rated_anime ?? "—"}</strong></div>
        <div className="panel library-stat"><Star size={18} /><span>Average rating</span><strong>{statsQuery.data?.average_rating?.toFixed(1) ?? "—"}</strong></div>
      </div>
      <div className="library-toolbar">
        <div className="tabs" role="tablist" aria-label="Library views">
          <button
            className={tab === "watchlist" ? "is-active" : ""}
            type="button"
            role="tab"
            aria-selected={tab === "watchlist"}
            onClick={() => setTab("watchlist")}
          >
            Watchlist
          </button>
          <button
            className={tab === "favorites" ? "is-active" : ""}
            type="button"
            role="tab"
            aria-selected={tab === "favorites"}
            onClick={() => setTab("favorites")}
          >
            Favorites
          </button>
        </div>
        {tab === "watchlist" && (
          <select
            className="select-control"
            value={status}
            onChange={(event) => setStatus(event.target.value as WatchStatus | "")}
            aria-label="Filter watch status"
          >
            {statuses.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}
          </select>
        )}
      </div>
      {libraryQuery.error && (
        <div className="notice notice--error">{getErrorMessage(libraryQuery.error)}</div>
      )}
      {libraryQuery.isLoading ? (
        <Loader label="Loading your library" />
      ) : entries.length ? (
        <div className="anime-grid">
          {entries.map((entry) => (
            <div className="library-card" key={entry.anime.id}>
              <AnimeCard anime={entry.anime} />
              <div className="library-card__actions">
                {entry.watch_status && <span className="tag">{entry.watch_status.replaceAll("_", " ")}</span>}
                {entry.rating != null && <span className="tag"><Star size={12} /> {entry.rating}/10</span>}
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => tab === "favorites"
                    ? removeFavorite.mutate(entry.anime.id)
                    : removeWatch.mutate(entry.anime.id)}
                >
                  Remove
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          Your {tab === "favorites" ? "favorites" : "watchlist"} is empty. Explore anime to add something you love.
        </div>
      )}
    </div>
  );
}
