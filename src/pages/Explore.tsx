import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, SlidersHorizontal } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { AnimeGrid } from "../components/anime/AnimeGrid";
import { Button } from "../components/common/Button";
import { animeService } from "../services/anime.service";
import { searchService } from "../services/search.service";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { getErrorMessage } from "../services/api";

export function Explore() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const sort = params.get("sort") ?? "popular";
  const genre = params.get("genre") ?? "";
  const type = params.get("type") ?? "";
  const debouncedQuery = useDebouncedValue(query, 350);
  const canSearch = debouncedQuery.trim().length >= 3;

  const genresQuery = useQuery({
    queryKey: ["genres"],
    queryFn: animeService.getGenres,
  });

  const catalogQuery = useQuery({
    queryKey: ["anime", "browse", sort, genre, type],
    queryFn: () => animeService.browse({
      page: 1,
      limit: 24,
      sort: sort as "popular" | "top_rated" | "newest" | "title",
      genre: genre || undefined,
      anime_type: type ? (type as "TV" | "MOVIE") : undefined,
    }),
    enabled: !canSearch,
  });

  const searchQuery = useQuery({
    queryKey: ["search", debouncedQuery, genre, type],
    queryFn: () => searchService.hybrid({
      query: debouncedQuery,
      top_k: 24,
      genre: genre || undefined,
      anime_type: type ? (type as "TV" | "MOVIE") : undefined,
    }),
    enabled: canSearch,
  });

  const items = useMemo(
    () => canSearch
      ? searchQuery.data?.results ?? []
      : catalogQuery.data?.items ?? [],
    [canSearch, searchQuery.data, catalogQuery.data],
  );
  const loading = canSearch ? searchQuery.isLoading : catalogQuery.isLoading;
  const error = canSearch ? searchQuery.error : catalogQuery.error;

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">THE CATALOG</p>
          <h1>Explore anime</h1>
          <p>Search by title or find a story by the way it feels.</p>
        </div>
        <span className="page-heading__icon"><SlidersHorizontal /></span>
      </header>

      <div className="explore-toolbar panel">
        <label className="field-control explore-toolbar__search">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => updateParam("q", event.target.value)}
            placeholder="Search a title or describe a story..."
            aria-label="Search catalog"
          />
        </label>
        <select
          className="select-control"
          value={sort}
          onChange={(event) => updateParam("sort", event.target.value)}
          aria-label="Sort anime"
        >
          <option value="popular">Most popular</option>
          <option value="top_rated">Top rated</option>
          <option value="newest">Newest</option>
          <option value="title">Title A–Z</option>
        </select>
        <select
          className="select-control"
          value={genre}
          onChange={(event) => updateParam("genre", event.target.value)}
          aria-label="Filter by genre"
        >
          <option value="">All genres</option>
          {(genresQuery.data ?? []).map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
        <select
          className="select-control"
          value={type}
          onChange={(event) => updateParam("type", event.target.value)}
          aria-label="Filter by format"
        >
          <option value="">All formats</option>
          <option value="TV">TV</option>
          <option value="MOVIE">Movie</option>
        </select>
        <Button
          variant="ghost"
          type="button"
          onClick={() => setParams({})}
        >
          Reset
        </Button>
      </div>

      <div className="results-heading">
        <h2>{canSearch ? "Search results" : "Browse the catalog"}</h2>
        <span>{items.length} titles</span>
      </div>
      {error && (
        <div className="notice notice--error" role="alert">
          {getErrorMessage(error)}
        </div>
      )}
      <AnimeGrid
        items={items}
        loading={loading}
        emptyText={canSearch
          ? "No matches yet. Try another title or story description."
          : "No titles match those filters."}
      />
      {!canSearch && (catalogQuery.data?.total_pages ?? 1) > 1 && (
        <div className="pagination">
          <span>Showing page 1 of {catalogQuery.data?.total_pages}</span>
          <span className="muted-copy">More titles are available through the API.</span>
        </div>
      )}
    </div>
  );
}
