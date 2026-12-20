import type { Anime } from "../../types";
import { AnimeCard } from "./AnimeCard";
import { CardSkeleton } from "../common/Skeleton";

interface AnimeGridProps {
  items?: Anime[];
  loading?: boolean;
  emptyText?: string;
}

export function AnimeGrid({
  items = [],
  loading = false,
  emptyText = "No anime found.",
}: AnimeGridProps) {
  if (loading) {
    return (
      <div className="anime-grid">
        {Array.from({ length: 8 }, (_, index) => (
          <CardSkeleton key={index} />
        ))}
      </div>
    );
  }

  if (!items.length) return <div className="empty-state">{emptyText}</div>;

  return (
    <div className="anime-grid">
      {items.map((anime, index) => (
        <AnimeCard
          anime={anime}
          key={anime.id}
          eyebrow={index === 0 ? "Featured" : undefined}
        />
      ))}
    </div>
  );
}
