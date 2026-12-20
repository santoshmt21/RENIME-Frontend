import { ExternalLink, Star } from "lucide-react";
import type { AnimeSource } from "../../types";

interface SourceCardProps {
  source: AnimeSource;
}

export function SourceCard({ source }: SourceCardProps) {
  return (
    <article className="source-card">
      <div className="source-card__index">{source.source_id}</div>
      <div className="source-card__content">
        <strong>{source.title}</strong>
        <div className="source-card__meta">
          {source.year && <span>{source.year}</span>}
          {source.score != null && (
            <span><Star size={12} /> {source.score.toFixed(1)}</span>
          )}
        </div>
        {source.synopsis && <p>{source.synopsis}</p>}
        <div className="tag-row">
          {(source.genres ?? []).slice(0, 3).map((genre) => (
            <span className="tag" key={genre}>{genre}</span>
          ))}
        </div>
      </div>
      {source.source_url && (
        <a
          className="source-card__link"
          href={source.source_url}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open ${source.title} source`}
        >
          <ExternalLink size={15} />
        </a>
      )}
    </article>
  );
}
