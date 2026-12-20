import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { AnimeGrid } from "../components/anime/AnimeGrid";
import { recommendationService } from "../services/recommendation.service";
import { getErrorMessage } from "../services/api";

export function ForYou() {
  const query = useQuery({
    queryKey: ["recommendations", "personalized"],
    queryFn: () => recommendationService.personalized([], [], 24),
  });

  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">A GOOD PLACE TO START</p>
          <h1>Picked for your next watch</h1>
          <p>Recommendations from RENIME’s hybrid discovery engine.</p>
        </div>
        <span className="page-heading__icon"><Sparkles /></span>
      </header>
      {query.error && (
        <div className="notice notice--error" role="alert">{getErrorMessage(query.error)}</div>
      )}
      <AnimeGrid
        items={query.data?.recommendations}
        loading={query.isLoading}
        emptyText="There are no recommendations to show right now."
      />
      {query.data && (
        <p className="muted-copy centered-copy">
          {query.data.engine} · {query.data.latency_ms.toFixed(0)} ms
        </p>
      )}
    </div>
  );
}
