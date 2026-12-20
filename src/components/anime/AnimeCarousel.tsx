import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Anime } from "../../types";
import { AnimeCard } from "./AnimeCard";

interface AnimeCarouselProps {
  title: string;
  subtitle?: string;
  items: Anime[];
  loading?: boolean;
  onViewAll?: () => void;
}

export function AnimeCarousel({
  title,
  subtitle,
  items,
  loading = false,
  onViewAll,
}: AnimeCarouselProps) {
  const id = title.toLowerCase().replace(/[^a-z0-9]+/g, "-");

  const scroll = (direction: -1 | 1) => {
    document.getElementById(id)?.scrollBy({
      left: direction * 720,
      behavior: "smooth",
    });
  };

  return (
    <section className="section-block">
      <div className="section-heading">
        <div>
          {subtitle && <p className="eyebrow">{subtitle}</p>}
          <h2>{title}</h2>
        </div>
        <div className="section-heading__actions">
          {onViewAll && (
            <button className="text-button" type="button" onClick={onViewAll}>
              View all
            </button>
          )}
          <button
            className="icon-button"
            type="button"
            aria-label={`Scroll ${title} left`}
            onClick={() => scroll(-1)}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            className="icon-button"
            type="button"
            aria-label={`Scroll ${title} right`}
            onClick={() => scroll(1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      {loading ? (
        <div className="anime-grid anime-grid--loading">
          {Array.from({ length: 5 }, (_, index) => (
            <div className="anime-card-skeleton" key={index}>
              <div className="skeleton anime-card-skeleton__poster" />
              <div className="skeleton anime-card-skeleton__line" />
            </div>
          ))}
        </div>
      ) : (
        <div className="anime-carousel" id={id}>
          {items.map((anime) => <AnimeCard anime={anime} key={anime.id} />)}
        </div>
      )}
    </section>
  );
}
