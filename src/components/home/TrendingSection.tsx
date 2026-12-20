import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { animeService } from "../../services/anime.service";
import { AnimeCarousel } from "../anime/AnimeCarousel";

export function TrendingSection() {
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({
    queryKey: ["anime", "latest"],
    queryFn: () => animeService.getLatest(1, 12),
  });

  return (
    <AnimeCarousel
      title="Fresh from the watchlist"
      subtitle="NEWLY ADDED TO THE CATALOG"
      items={data?.items ?? []}
      loading={isLoading}
      onViewAll={() => navigate("/explore?sort=newest")}
    />
  );
}
