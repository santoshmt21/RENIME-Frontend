import { useState } from "react";
import { Link } from "react-router-dom";
import { Bookmark, Star } from "lucide-react";
import type { Anime } from "../../types";

interface AnimeCardProps {
  anime: Anime;
  eyebrow?: string;
}

export function AnimeCard({ anime, eyebrow }: AnimeCardProps) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <Link className="anime-card" to={`/anime/${anime.id}`}>
      <div className="anime-card__poster">
        {anime.poster_url && !imageFailed ? (
          <img
            src={anime.poster_url}
            alt=""
            loading="lazy"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <div className="anime-card__placeholder">
            <span>R</span>
          </div>
        )}
        {eyebrow && <span className="anime-card__eyebrow">{eyebrow}</span>}
        <span className="anime-card__score">
          <Star size={13} fill="currentColor" />
          {anime.score?.toFixed(1) ?? "—"}
        </span>
        <span className="anime-card__bookmark" aria-hidden="true">
          <Bookmark size={16} />
        </span>
      </div>
      <div className="anime-card__body">
        <h3 title={anime.title}>{anime.title}</h3>
        <div className="anime-card__meta">
          <span>{anime.year ?? "Year unknown"}</span>
          {anime.type && <span>{anime.type}</span>}
          {anime.episodes && <span>{anime.episodes} eps</span>}
        </div>
        <div className="tag-row">
          {(anime.genres ?? []).slice(0, 2).map((genre) => (
            <span className="tag" key={genre}>{genre}</span>
          ))}
        </div>
      </div>
    </Link>
  );
}
