import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, BookmarkPlus, Heart, Star } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { AnimeCarousel } from "../components/anime/AnimeCarousel";
import { Button } from "../components/common/Button";
import { Loader } from "../components/common/Loader";
import { animeService } from "../services/anime.service";
import { libraryService } from "../services/library.service";
import { getErrorMessage } from "../services/api";
import { useAuth } from "../hooks/useAuth";

export function AnimeDetails() {
  const { id } = useParams();
  const animeId = Number(id);
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const [notice, setNotice] = useState("");

  const animeQuery = useQuery({
    queryKey: ["anime", animeId],
    queryFn: () => animeService.getById(animeId),
    enabled: Number.isInteger(animeId) && animeId > 0,
  });
  const similarQuery = useQuery({
    queryKey: ["anime", animeId, "similar"],
    queryFn: () => animeService.getSimilar(animeId),
    enabled: animeQuery.isSuccess,
  });

  const favoriteMutation = useMutation({
    mutationFn: () => libraryService.setFavorite(animeId, true),
    onSuccess: () => {
      setNotice("Added to your favorites.");
      void queryClient.invalidateQueries({ queryKey: ["library"] });
    },
    onError: (error) => setNotice(getErrorMessage(error)),
  });
  const watchMutation = useMutation({
    mutationFn: () => libraryService.setWatchStatus(animeId, "plan_to_watch"),
    onSuccess: () => {
      setNotice("Added to your watchlist.");
      void queryClient.invalidateQueries({ queryKey: ["library"] });
    },
    onError: (error) => setNotice(getErrorMessage(error)),
  });

  if (animeQuery.isLoading) return <Loader label="Opening anime details" />;
  if (animeQuery.error || !animeQuery.data) {
    return (
      <div className="page-stack">
        <Link className="back-link" to="/explore"><ArrowLeft size={16} /> Back to explore</Link>
        <div className="notice notice--error">
          {animeQuery.error ? getErrorMessage(animeQuery.error) : "Anime not found."}
        </div>
      </div>
    );
  }

  const anime = animeQuery.data;

  return (
    <div className="page-stack">
      <Link className="back-link" to="/explore"><ArrowLeft size={16} /> Back to explore</Link>
      <section className="anime-detail">
        <div className="anime-detail__poster">
          {anime.poster_url
            ? <img src={anime.poster_url} alt={`${anime.title} poster`} />
            : <div className="anime-detail__placeholder">R</div>}
        </div>
        <div className="anime-detail__content">
          <p className="eyebrow">{anime.type ?? "ANIME"}{anime.year ? ` · ${anime.year}` : ""}</p>
          <h1>{anime.title}</h1>
          {anime.original_title && anime.original_title !== anime.title && (
            <p className="anime-detail__original">{anime.original_title}</p>
          )}
          <div className="anime-detail__stats">
            <span><Star size={15} fill="currentColor" /> {anime.score?.toFixed(1) ?? "—"}</span>
            {anime.episodes && <span>{anime.episodes} episodes</span>}
            {anime.status && <span>{anime.status}</span>}
          </div>
          <div className="tag-row">
            {anime.genres?.map((genre) => <span className="tag" key={genre}>{genre}</span>)}
          </div>
          <p className="anime-detail__synopsis">
            {anime.synopsis || "A synopsis is not available for this title yet."}
          </p>
          {isAuthenticated ? (
            <div className="button-row">
              <Button onClick={() => watchMutation.mutate()} disabled={watchMutation.isPending}>
                <BookmarkPlus size={16} /> Add to watchlist
              </Button>
              <Button
                variant="secondary"
                onClick={() => favoriteMutation.mutate()}
                disabled={favoriteMutation.isPending}
              >
                <Heart size={16} /> Favorite
              </Button>
            </div>
          ) : (
            <p className="muted-copy">
              <Link to="/login">Sign in</Link> to save this title to your library.
            </p>
          )}
          {notice && <p className="form-message">{notice}</p>}
        </div>
      </section>
      <AnimeCarousel
        title="If this is your kind of story"
        subtitle="YOU MIGHT ALSO LIKE"
        items={similarQuery.data ?? []}
        loading={similarQuery.isLoading}
      />
    </div>
  );
}
