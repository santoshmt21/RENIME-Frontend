import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { animeService } from "../../services/anime.service";
import { AnimeCarousel } from "../anime/AnimeCarousel";

export function PopularSection() {
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({
    queryKey: ["anime", "popular"],
    queryFn: () => animeService.getPopular(1, 12),
  });

  return (
    <div id="popular">
      <AnimeCarousel
        title="Popular right now"
        subtitle="THE COMMUNITY'S CURRENT OBSESSION"
        items={data?.items ?? []}
        loading={isLoading}
        onViewAll={() => navigate("/explore?sort=popular")}
      />
    </div>
  );
}
