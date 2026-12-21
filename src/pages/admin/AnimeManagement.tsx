import {
  Archive,
  ArrowDown,
  ArrowUp,
  Edit3,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import {
  catalogAdminService,
  catalogQueryKeys,
  getCatalogApiError,
  getCatalogApiStatus,
  getDuplicateMatchesFromError,
  type AdminAnime,
  type AnimeListParams,
  type AnimeWriteBody,
  type CatalogAnimeStatus,
  type CatalogAnimeType,
  type DuplicateCheckBody,
  type DuplicateMatch,
  type IndexJob,
} from "../../services/catalogAdmin.service";
import {
  CatalogEmpty,
  CatalogError,
  CatalogLoading,
  CatalogPagination,
  CatalogNotice,
  catalogInputClass,
} from "../../components/admin/CatalogUi";

type SortField = "title" | "type" | "year" | "status" | "genres";
type ArchiveFilter = "active" | "archived" | "all";

interface AnimeFormModel {
  title: string;
  english_title: string;
  japanese_title: string;
  synonyms: string;
  type: CatalogAnimeType;
  status: CatalogAnimeStatus;
  episodes: string;
  year: string;
  season: string;
  duration_seconds: string;
  synopsis: string;
  content_rating: string;
  source_material: string;
  mal_id: string;
  anilist_id: string;
  anidb_id: string;
  kitsu_id: string;
  tmdb_id: string;
  tmdb_media_type: string;
  tmdb_season_number: string;
  poster_url: string;
  thumbnail_url: string;
  banner_url: string;
  genres: string;
  themes: string;
  studios: string;
  producers: string;
  tags: string;
}

const EMPTY_FORM: AnimeFormModel = {
  title: "",
  english_title: "",
  japanese_title: "",
  synonyms: "",
  type: "TV",
  status: "UPCOMING",
  episodes: "",
  year: "",
  season: "",
  duration_seconds: "",
  synopsis: "",
  content_rating: "",
  source_material: "",
  mal_id: "",
  anilist_id: "",
  anidb_id: "",
  kitsu_id: "",
  tmdb_id: "",
  tmdb_media_type: "",
  tmdb_season_number: "",
  poster_url: "",
  thumbnail_url: "",
  banner_url: "",
  genres: "",
  themes: "",
  studios: "",
  producers: "",
  tags: "",
};

function toForm(anime?: AdminAnime): AnimeFormModel {
  if (!anime) return EMPTY_FORM;
  const text = (value: string | null | undefined) => value ?? "";
  const number = (value: number | null | undefined) =>
    value === null || value === undefined ? "" : String(value);
  return {
    title: anime.title,
    english_title: text(anime.english_title),
    japanese_title: text(anime.japanese_title),
    synonyms: anime.synonyms.join(", "),
    type: (anime.type as CatalogAnimeType | null) ?? "TV",
    status: (anime.status as CatalogAnimeStatus | null) ?? "UPCOMING",
    episodes: number(anime.episodes),
    year: number(anime.year),
    season: text(anime.season),
    duration_seconds: number(anime.duration_seconds),
    synopsis: text(anime.synopsis),
    content_rating: text(anime.content_rating),
    source_material: text(anime.source_material),
    mal_id: number(anime.mal_id),
    anilist_id: number(anime.anilist_id),
    anidb_id: number(anime.anidb_id),
    kitsu_id: number(anime.kitsu_id),
    tmdb_id: number(anime.tmdb_id),
    tmdb_media_type: text(anime.tmdb_media_type),
    tmdb_season_number: number(anime.tmdb_season_number),
    poster_url: text(anime.poster_url),
    thumbnail_url: text(anime.thumbnail_url),
    banner_url: text(anime.banner_url),
    genres: anime.genres.join(", "),
    themes: anime.themes.join(", "),
    studios: anime.studios.join(", "),
    producers: anime.producers.join(", "),
    tags: anime.tags.join(", "),
  };
}

function parseList(value: string): string[] {
  return [...new Set(
    value
      .split(/[\n,|]/)
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => item.toLocaleLowerCase()),
  )].map((normalized) =>
    value
      .split(/[\n,|]/)
      .map((item) => item.trim())
      .find((item) => item.toLocaleLowerCase() === normalized) ?? normalized,
  );
}

function parseNullableInteger(
  value: string,
  label: string,
  minimum: number,
  maximum = Number.MAX_SAFE_INTEGER,
): number | null {
  if (!value.trim()) return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < minimum || number > maximum) {
    throw new Error(`${label} must be a whole number between ${minimum} and ${maximum}.`);
  }
  return number;
}

function formToBody(
  form: AnimeFormModel,
  duplicateOverride: boolean,
): AnimeWriteBody {
  if (!form.title.trim()) throw new Error("Title is required.");
  if (!form.type || !form.status) throw new Error("Type and release status are required.");
  const validateImageUrl = (value: string, label: string) => {
    if (!value.trim()) return;
    try {
      if (new URL(value.trim()).protocol !== "https:") throw new Error();
    } catch {
      throw new Error(`${label} must be a valid HTTPS URL.`);
    }
  };
  validateImageUrl(form.poster_url, "Poster URL");
  validateImageUrl(form.thumbnail_url, "Thumbnail URL");
  validateImageUrl(form.banner_url, "Banner URL");

  const body: AnimeWriteBody = {
    title: form.title.trim(),
    type: form.type,
    status: form.status,
    english_title: form.english_title.trim() || null,
    japanese_title: form.japanese_title.trim() || null,
    synonyms: parseList(form.synonyms),
    episodes: parseNullableInteger(form.episodes, "Episodes", 0),
    year: parseNullableInteger(form.year, "Year", 1800, 2200),
    season: form.season || null,
    duration_seconds: parseNullableInteger(form.duration_seconds, "Duration", 0),
    synopsis: form.synopsis.trim() || null,
    content_rating: form.content_rating.trim() || null,
    source_material: form.source_material.trim() || null,
    mal_id: parseNullableInteger(form.mal_id, "MAL ID", 1),
    anilist_id: parseNullableInteger(form.anilist_id, "AniList ID", 1),
    anidb_id: parseNullableInteger(form.anidb_id, "AniDB ID", 1),
    kitsu_id: parseNullableInteger(form.kitsu_id, "Kitsu ID", 1),
    tmdb_id: parseNullableInteger(form.tmdb_id, "TMDB ID", 1),
    tmdb_media_type: form.tmdb_media_type.trim() || null,
    tmdb_season_number: parseNullableInteger(
      form.tmdb_season_number,
      "TMDB season number",
      0,
    ),
    poster_url: form.poster_url.trim() || null,
    thumbnail_url: form.thumbnail_url.trim() || null,
    banner_url: form.banner_url.trim() || null,
    genres: parseList(form.genres),
    themes: parseList(form.themes),
    studios: parseList(form.studios),
    producers: parseList(form.producers),
    tags: parseList(form.tags),
    duplicate_override: duplicateOverride,
  };
  return body;
}

function makeDuplicateBody(
  form: AnimeFormModel,
  animeId?: number,
): DuplicateCheckBody {
  return {
    title: form.title.trim() || undefined,
    english_title: form.english_title.trim() || null,
    japanese_title: form.japanese_title.trim() || null,
    mal_id: parseNullableInteger(form.mal_id, "MAL ID", 1),
    anilist_id: parseNullableInteger(form.anilist_id, "AniList ID", 1),
    anidb_id: parseNullableInteger(form.anidb_id, "AniDB ID", 1),
    kitsu_id: parseNullableInteger(form.kitsu_id, "Kitsu ID", 1),
    tmdb_id: parseNullableInteger(form.tmdb_id, "TMDB ID", 1),
    exclude_anime_id: animeId ?? null,
  };
}

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-[#B4B4BD]">{label}</span>
      {children}
    </label>
  );
}

function ImagePreview({
  src,
  alt,
  landscape = false,
}: {
  src: string;
  alt: string;
  landscape?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (!src.trim()) return null;
  return (
    <div className={`overflow-hidden rounded-lg border border-[#30303B] bg-[#09090D] ${landscape ? "aspect-video" : "aspect-[2/3]"}`}>
      {!failed ? (
        <img
          src={src}
          alt={alt}
          className="h-full w-full object-cover"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="grid h-full place-items-center px-2 text-center text-xs text-[#777783]">
          Preview unavailable
        </div>
      )}
    </div>
  );
}

function AnimeEditor({
  anime,
  onClose,
  onSave,
}: {
  anime?: AdminAnime;
  onClose: () => void;
  onSave: (payload: AnimeWriteBody) => Promise<void>;
}) {
  const [form, setForm] = useState(() => toForm(anime));
  const [formError, setFormError] = useState("");
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);
  const [duplicateOverride, setDuplicateOverride] = useState(false);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);

  const update = <K extends keyof AnimeFormModel>(
    key: K,
    value: AnimeFormModel[K],
  ) => setForm((current) => ({ ...current, [key]: value }));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    setChecking(true);
    try {
      const body = formToBody(form, duplicateOverride);
      const duplicateRequest = makeDuplicateBody(form, anime?.id);
      const duplicateResult =
        await catalogAdminService.checkDuplicates(duplicateRequest);
      setDuplicates(duplicateResult.matches);
      if (duplicateResult.matches.length > 0 && !duplicateOverride) {
        setFormError(
          "Possible duplicate records were found. Review the matches and explicitly enable the duplicate override to continue.",
        );
        return;
      }

      setSaving(true);
      await onSave(body);
    } catch (error) {
      const matches = getDuplicateMatchesFromError(error);
      if (matches.length > 0) setDuplicates(matches);
      setFormError(getCatalogApiError(error));
    } finally {
      setChecking(false);
      setSaving(false);
    }
  };

  const pending = checking || saving;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-black/80 p-3 backdrop-blur-sm sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !pending) onClose();
      }}
    >
      <form
        className="my-auto w-full max-w-5xl space-y-5 rounded-2xl border border-[#30303B] bg-[#111118] p-5 shadow-2xl sm:p-7"
        role="dialog"
        aria-modal="true"
        aria-labelledby="anime-editor-title"
        onSubmit={handleSubmit}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#EF233C]">
              Catalog record
            </p>
            <h2 id="anime-editor-title" className="mt-1 text-2xl font-bold">
              {anime ? `Edit ${anime.title}` : "Add anime"}
            </h2>
          </div>
          <button
            type="button"
            className="rounded-lg border border-[#30303B] px-3 py-2 text-sm text-[#A1A1AA] hover:text-white"
            onClick={onClose}
            disabled={pending}
          >
            Close
          </button>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_220px]">
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Primary / original title">
                <input
                  className={catalogInputClass}
                  value={form.title}
                  onChange={(event) => update("title", event.target.value)}
                  maxLength={500}
                  required
                />
              </Field>
              <Field label="English title">
                <input
                  className={catalogInputClass}
                  value={form.english_title}
                  onChange={(event) => update("english_title", event.target.value)}
                />
              </Field>
              <Field label="Japanese title">
                <input
                  className={catalogInputClass}
                  value={form.japanese_title}
                  onChange={(event) => update("japanese_title", event.target.value)}
                />
              </Field>
              <Field label="Alternative titles / synonyms">
                <input
                  className={catalogInputClass}
                  value={form.synonyms}
                  onChange={(event) => update("synonyms", event.target.value)}
                  placeholder="Comma, pipe or newline separated"
                />
              </Field>
            </div>

            <Field label="Synopsis">
              <textarea
                className={`${catalogInputClass} min-h-28 resize-y`}
                value={form.synopsis}
                onChange={(event) => update("synopsis", event.target.value)}
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Type">
                <select
                  className={catalogInputClass}
                  value={form.type}
                  onChange={(event) =>
                    update("type", event.target.value as CatalogAnimeType)
                  }
                  required
                >
                  {["TV", "MOVIE", "ONA", "OVA", "SPECIAL"].map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </Field>
              <Field label="Release status">
                <select
                  className={catalogInputClass}
                  value={form.status}
                  onChange={(event) =>
                    update("status", event.target.value as CatalogAnimeStatus)
                  }
                  required
                >
                  {["FINISHED", "ONGOING", "UPCOMING"].map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </Field>
              <Field label="Season">
                <select
                  className={catalogInputClass}
                  value={form.season}
                  onChange={(event) => update("season", event.target.value)}
                >
                  <option value="">Not specified</option>
                  {["WINTER", "SPRING", "SUMMER", "FALL"].map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </Field>
              <Field label="Year">
                <input
                  className={catalogInputClass}
                  type="number"
                  min="1800"
                  max="2200"
                  step="1"
                  value={form.year}
                  onChange={(event) => update("year", event.target.value)}
                />
              </Field>
              <Field label="Episodes">
                <input
                  className={catalogInputClass}
                  type="number"
                  min="0"
                  step="1"
                  value={form.episodes}
                  onChange={(event) => update("episodes", event.target.value)}
                />
              </Field>
              <Field label="Duration (seconds)">
                <input
                  className={catalogInputClass}
                  type="number"
                  min="0"
                  step="1"
                  value={form.duration_seconds}
                  onChange={(event) => update("duration_seconds", event.target.value)}
                />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Genres">
                <input
                  className={catalogInputClass}
                  value={form.genres}
                  onChange={(event) => update("genres", event.target.value)}
                  placeholder="Action, Drama"
                />
              </Field>
              <Field label="Themes">
                <input
                  className={catalogInputClass}
                  value={form.themes}
                  onChange={(event) => update("themes", event.target.value)}
                />
              </Field>
              <Field label="Studios">
                <input
                  className={catalogInputClass}
                  value={form.studios}
                  onChange={(event) => update("studios", event.target.value)}
                />
              </Field>
              <Field label="Producers">
                <input
                  className={catalogInputClass}
                  value={form.producers}
                  onChange={(event) => update("producers", event.target.value)}
                />
              </Field>
              <Field label="Tags">
                <input
                  className={catalogInputClass}
                  value={form.tags}
                  onChange={(event) => update("tags", event.target.value)}
                />
              </Field>
              <Field label="Content rating">
                <input
                  className={catalogInputClass}
                  value={form.content_rating}
                  onChange={(event) => update("content_rating", event.target.value)}
                />
              </Field>
              <Field label="Source material">
                <input
                  className={catalogInputClass}
                  value={form.source_material}
                  onChange={(event) => update("source_material", event.target.value)}
                />
              </Field>
            </div>

            <div className="rounded-xl border border-[#24242E] bg-[#0C0C12] p-4">
              <h3 className="mb-3 text-sm font-semibold">External identifiers</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                {([
                  ["mal_id", "MAL ID"],
                  ["anilist_id", "AniList ID"],
                  ["anidb_id", "AniDB ID"],
                  ["kitsu_id", "Kitsu ID"],
                  ["tmdb_id", "TMDB ID"],
                  ["tmdb_season_number", "TMDB season number"],
                ] as const).map(([field, label]) => (
                  <Field key={field} label={label}>
                    <input
                      className={catalogInputClass}
                      type="number"
                      min={field === "tmdb_season_number" ? "0" : "1"}
                      value={form[field]}
                      onChange={(event) => update(field, event.target.value)}
                    />
                  </Field>
                ))}
                <Field label="TMDB media type">
                  <select
                    className={catalogInputClass}
                    value={form.tmdb_media_type}
                    onChange={(event) => update("tmdb_media_type", event.target.value)}
                  >
                    <option value="">Not specified</option>
                    <option value="movie">Movie</option>
                    <option value="tv">TV</option>
                  </select>
                </Field>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Poster URL">
                <input
                  className={catalogInputClass}
                  type="url"
                  value={form.poster_url}
                  onChange={(event) => update("poster_url", event.target.value)}
                  placeholder="https://..."
                />
              </Field>
              <Field label="Landscape banner URL">
                <input
                  className={catalogInputClass}
                  type="url"
                  value={form.banner_url}
                  onChange={(event) => update("banner_url", event.target.value)}
                  placeholder="https://..."
                />
              </Field>
              <Field label="Thumbnail URL">
                <input
                  className={catalogInputClass}
                  type="url"
                  value={form.thumbnail_url}
                  onChange={(event) => update("thumbnail_url", event.target.value)}
                  placeholder="https://..."
                />
              </Field>
            </div>
          </div>

          <aside className="grid grid-cols-2 gap-3 self-start lg:grid-cols-1">
            <div>
              <p className="mb-2 text-xs font-medium text-[#B4B4BD]">Poster preview</p>
              <ImagePreview src={form.poster_url} alt="Anime poster preview" />
            </div>
            <div>
              <p className="mb-2 text-xs font-medium text-[#B4B4BD]">Banner preview</p>
              <ImagePreview
                src={form.banner_url}
                alt="Anime banner preview"
                landscape
              />
            </div>
          </aside>
        </div>

        {duplicates.length > 0 && (
          <div className="space-y-3 rounded-xl border border-[#FBBF24]/35 bg-[#FBBF24]/10 p-4">
            <div>
              <p className="font-semibold text-[#FDE68A]">
                Possible duplicate{duplicates.length > 1 ? "s" : ""} found
              </p>
              <p className="mt-1 text-xs text-[#FDE68A]/80">
                Confirm the existing record before explicitly overriding this warning.
              </p>
            </div>
            <ul className="space-y-2 text-sm">
              {duplicates.map(({ anime: match, matched_on }) => (
                <li key={match.id} className="rounded-lg bg-black/20 p-3">
                  <span className="font-medium">{match.title}</span>
                  <span className="ml-2 text-xs text-[#FDE68A]/80">
                    ID {match.id} · Matched on {matched_on.join(", ")}
                  </span>
                </li>
              ))}
            </ul>
            <label className="flex items-start gap-2 text-sm text-[#FDE68A]">
              <input
                className="mt-1 accent-[#EF233C]"
                type="checkbox"
                checked={duplicateOverride}
                onChange={(event) => setDuplicateOverride(event.target.checked)}
              />
              I have reviewed these matches and explicitly approve this duplicate.
            </label>
          </div>
        )}

        {formError && (
          <div
            className="rounded-xl border border-[#EF233C]/35 bg-[#EF233C]/10 p-3 text-sm text-[#FF9AA4]"
            role="alert"
          >
            {formError}
          </div>
        )}
        <div className="flex flex-col-reverse justify-end gap-3 border-t border-[#24242E] pt-4 sm:flex-row">
          <button
            type="button"
            className="rounded-xl border border-[#30303B] px-5 py-3 text-sm hover:bg-white/5"
            onClick={onClose}
            disabled={pending}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-xl bg-[#EF233C] px-5 py-3 text-sm font-semibold hover:bg-[#FF4757] disabled:cursor-not-allowed disabled:opacity-60"
            disabled={pending}
          >
            {checking ? "Checking duplicates…" : saving ? "Saving…" : anime ? "Save changes" : "Create anime"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function AnimeManagement({
  onUnauthorized,
}: {
  onUnauthorized: () => void;
}) {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [year, setYear] = useState("");
  const [genre, setGenre] = useState("");
  const [archiveFilter, setArchiveFilter] = useState<ArchiveFilter>("active");
  const [sortField, setSortField] = useState<SortField>("title");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [editorAnime, setEditorAnime] = useState<AdminAnime | null | undefined>();
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState<unknown>(null);
  const [reasonId, setReasonId] = useState<number | null>(null);
  const [archiveReason, setArchiveReason] = useState("");

  const debouncedSearch = useDebouncedValue(search.trim(), 300);
  const yearValue = year.trim() ? Number(year) : undefined;
  const params: AnimeListParams = {
    page,
    page_size: 25,
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    ...(type ? { anime_type: type } : {}),
    ...(status ? { status } : {}),
    ...(Number.isInteger(yearValue) ? { year: yearValue } : {}),
    ...(genre.trim() ? { genre: genre.trim() } : {}),
    ...(archiveFilter !== "all"
      ? { archived: archiveFilter === "archived" }
      : {}),
  };
  const animeQuery = useQuery({
    queryKey: catalogQueryKeys.animeList(params),
    queryFn: () => catalogAdminService.listAnime(params),
    placeholderData: keepPreviousData,
  });
  const indexingQuery = useQuery({
    queryKey: catalogQueryKeys.indexJobList({ page: 1, page_size: 100 }),
    queryFn: () =>
      catalogAdminService.listIndexJobs({ page: 1, page_size: 100 }),
  });

  const saveAnime = useMutation({
    mutationFn: async ({
      anime,
      payload,
    }: {
      anime?: AdminAnime;
      payload: AnimeWriteBody;
    }) => anime
      ? catalogAdminService.updateAnime(anime.id, payload)
      : catalogAdminService.createAnime(payload),
    onSuccess: async (_saved, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.anime() }),
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.indexJobs() }),
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.audit() }),
      ]);
      setEditorAnime(undefined);
      setNotice(variables.anime ? "Anime record updated." : "Anime record created.");
      setActionError(null);
    },
  });

  const archiveAnime = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      catalogAdminService.archiveAnime(id, reason),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.anime() }),
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.indexJobs() }),
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.audit() }),
      ]);
      setReasonId(null);
      setArchiveReason("");
      setNotice("Anime archived. The catalog record was retained.");
      setActionError(null);
    },
    onError: setActionError,
  });

  const restoreAnime = useMutation({
    mutationFn: (id: number) => catalogAdminService.restoreAnime(id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.anime() }),
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.indexJobs() }),
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.audit() }),
      ]);
      setNotice("Anime restored.");
      setActionError(null);
    },
    onError: setActionError,
  });

  const jobsByAnime = useMemo(() => {
    const jobs = [...(indexingQuery.data?.items ?? [])].sort(
      (left, right) => right.updated_at.localeCompare(left.updated_at),
    );
    const latest = new Map<number, IndexJob>();
    for (const job of jobs) {
      if (!latest.has(job.anime_id)) latest.set(job.anime_id, job);
    }
    return latest;
  }, [indexingQuery.data]);

  const sortedItems = useMemo(() => {
    const items = [...(animeQuery.data?.items ?? [])];
    const compare = (left: AdminAnime, right: AdminAnime) => {
      const a = left[sortField] ?? "";
      const b = right[sortField] ?? "";
      const result =
        typeof a === "number" && typeof b === "number"
          ? a - b
          : String(Array.isArray(a) ? a.join(", ") : a).localeCompare(
              String(Array.isArray(b) ? b.join(", ") : b),
            );
      return result * (sortDirection === "asc" ? 1 : -1);
    };
    return items.sort(compare);
  }, [animeQuery.data?.items, sortDirection, sortField]);

  const changeFilter = (setter: (value: string) => void, value: string) => {
    setter(value);
    setPage(1);
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((direction) => direction === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const handleSave = async (payload: AnimeWriteBody) => {
    try {
      await saveAnime.mutateAsync({ anime: editorAnime ?? undefined, payload });
    } catch (error) {
      if (getCatalogApiStatus(error) === 401) onUnauthorized();
      throw error;
    }
  };

  const toggleArchive = (anime: AdminAnime) => {
    setNotice("");
    setActionError(null);
    if (anime.is_archived) {
      if (!window.confirm(`Restore "${anime.title}" to the active catalog?`)) return;
      restoreAnime.mutate(anime.id);
      return;
    }
    if (!window.confirm(`Archive "${anime.title}"? This hides it from active catalog views but does not delete it.`)) {
      return;
    }
    setReasonId(anime.id);
  };

  const submitArchive = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (reasonId === null) return;
    archiveAnime.mutate({ id: reasonId, reason: archiveReason.trim() });
  };

  const error = animeQuery.error ?? indexingQuery.error ?? actionError;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-[#A1A1AA]">
            Search, review and maintain catalog records without permanently deleting titles.
          </p>
          <p className="mt-1 text-xs text-[#777783]">
            Total anime:{" "}
            <span className="font-semibold tabular-nums text-[#F5F5F7]">
              {animeQuery.isLoading ? "…" : animeQuery.data?.total ?? "—"}
            </span>
          </p>
        </div>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-xl bg-[#EF233C] px-4 py-3 text-sm font-semibold hover:bg-[#FF4757]"
          onClick={() => {
            setEditorAnime(null);
          }}
        >
          <Plus size={17} /> Add anime
        </button>
      </div>

      {notice && <CatalogNotice>{notice}</CatalogNotice>}
      {error ? (
        <CatalogError
          error={error}
          onUnauthorized={onUnauthorized}
          onRetry={() => {
            void animeQuery.refetch();
            void indexingQuery.refetch();
          }}
        />
      ) : null}

      <div className="grid gap-3 rounded-2xl border border-[#24242E] bg-[#111118] p-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="relative sm:col-span-2 lg:col-span-1">
          <span className="sr-only">Search anime</span>
          <Search size={16} className="absolute left-3 top-3 text-[#777783]" />
          <input
            className={`${catalogInputClass} pl-9`}
            value={search}
            onChange={(event) => changeFilter(setSearch, event.target.value)}
            placeholder="Search title or alias..."
            maxLength={200}
          />
        </label>
        <select
          className={catalogInputClass}
          value={type}
          onChange={(event) => changeFilter(setType, event.target.value)}
          aria-label="Filter by anime type"
        >
          <option value="">All types</option>
          {["TV", "MOVIE", "ONA", "OVA", "SPECIAL"].map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
        <select
          className={catalogInputClass}
          value={status}
          onChange={(event) => changeFilter(setStatus, event.target.value)}
          aria-label="Filter by release status"
        >
          <option value="">All release statuses</option>
          {["FINISHED", "ONGOING", "UPCOMING"].map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
        <input
          className={catalogInputClass}
          type="number"
          min="1800"
          max="2200"
          value={year}
          onChange={(event) => changeFilter(setYear, event.target.value)}
          placeholder="Filter by year"
          aria-label="Filter by year"
        />
        <input
          className={catalogInputClass}
          value={genre}
          onChange={(event) => changeFilter(setGenre, event.target.value)}
          placeholder="Filter by genre"
          aria-label="Filter by genre"
          maxLength={100}
        />
        <select
          className={catalogInputClass}
          value={archiveFilter}
          onChange={(event) => {
            setArchiveFilter(event.target.value as ArchiveFilter);
            setPage(1);
          }}
          aria-label="Filter archived records"
        >
          <option value="active">Active catalog</option>
          <option value="archived">Archived only</option>
          <option value="all">Active and archived</option>
        </select>
      </div>

      {animeQuery.isLoading && !animeQuery.data ? (
        <CatalogLoading label="Loading anime catalog" />
      ) : animeQuery.data?.items.length === 0 ? (
        <CatalogEmpty
          title="No anime records found"
          description="Adjust the search or filters, or add a new catalog record."
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-[#24242E] bg-[#111118]">
            <table className="w-full min-w-[970px] border-collapse text-left text-sm">
              <thead className="border-b border-[#24242E] bg-[#0C0C12] text-xs uppercase tracking-wide text-[#A1A1AA]">
                <tr>
                  <th className="px-4 py-3">
                    <SortButton field="title" current={sortField} direction={sortDirection} onClick={toggleSort}>Anime</SortButton>
                  </th>
                  <th className="px-4 py-3">
                    <SortButton field="type" current={sortField} direction={sortDirection} onClick={toggleSort}>Type</SortButton>
                  </th>
                  <th className="px-4 py-3">
                    <SortButton field="year" current={sortField} direction={sortDirection} onClick={toggleSort}>Year</SortButton>
                  </th>
                  <th className="px-4 py-3">
                    <SortButton field="genres" current={sortField} direction={sortDirection} onClick={toggleSort}>Genres</SortButton>
                  </th>
                  <th className="px-4 py-3">
                    <SortButton field="status" current={sortField} direction={sortDirection} onClick={toggleSort}>Release status</SortButton>
                  </th>
                  <th className="px-4 py-3">AI index</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#24242E]">
                {sortedItems.map((anime) => {
                  const indexJob = jobsByAnime.get(anime.id);
                  return (
                    <tr key={anime.id} className="align-middle hover:bg-white/[0.025]">
                      <td className="px-4 py-3">
                        <div className="flex min-w-[240px] items-center gap-3">
                          <img
                            src={anime.poster_url ?? anime.thumbnail_url ?? ""}
                            alt=""
                            className="h-16 w-11 rounded-md bg-[#24242E] object-cover"
                            loading="lazy"
                            onError={(event) => {
                              event.currentTarget.style.visibility = "hidden";
                            }}
                          />
                          <div className="min-w-0">
                            <p className="max-w-[260px] truncate font-semibold text-[#F5F5F7]">
                              {anime.title}
                            </p>
                            {anime.english_title && anime.english_title !== anime.title && (
                              <p className="max-w-[260px] truncate text-xs text-[#A1A1AA]">
                                {anime.english_title}
                              </p>
                            )}
                            <p className="mt-1 text-[10px] text-[#777783]">ID {anime.id}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#D4D4D8]">{anime.type ?? "—"}</td>
                      <td className="px-4 py-3 tabular-nums text-xs text-[#D4D4D8]">{anime.year ?? "—"}</td>
                      <td className="max-w-56 px-4 py-3">
                        <p className="line-clamp-2 text-xs text-[#A1A1AA]">
                          {anime.genres.length ? anime.genres.join(", ") : "—"}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge archived={anime.is_archived}>
                          {anime.is_archived ? "Archived" : anime.status ?? "Unknown"}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3">
                        <IndexBadge status={indexJob?.status} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            className="rounded-lg border border-[#30303B] p-2 text-[#A1A1AA] hover:text-white"
                            onClick={() => {
                              setEditorAnime(anime);
                            }}
                            aria-label={`Edit ${anime.title}`}
                            title="Edit"
                          >
                            <Edit3 size={15} />
                          </button>
                          {anime.is_archived ? (
                            <button
                              type="button"
                              className="rounded-lg border border-[#22C55E]/30 p-2 text-[#86EFAC] hover:bg-[#22C55E]/10"
                              onClick={() => toggleArchive(anime)}
                              aria-label={`Restore ${anime.title}`}
                              title="Restore"
                            >
                              <RotateCcw size={15} />
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="rounded-lg border border-[#FBBF24]/30 p-2 text-[#FDE68A] hover:bg-[#FBBF24]/10"
                              onClick={() => toggleArchive(anime)}
                              aria-label={`Archive ${anime.title}`}
                              title="Archive"
                            >
                              <Archive size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {animeQuery.data && (
            <CatalogPagination
              page={animeQuery.data.page}
              totalPages={animeQuery.data.total_pages}
              onPageChange={setPage}
              disabled={animeQuery.isPlaceholderData}
            />
          )}
        </>
      )}

      {reasonId !== null && (
        <div
          className="fixed inset-0 z-[85] grid place-items-center bg-black/80 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setReasonId(null);
          }}
        >
          <form
            className="w-full max-w-lg space-y-4 rounded-2xl border border-[#30303B] bg-[#111118] p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="archive-title"
            onSubmit={submitArchive}
          >
            <h2 id="archive-title" className="text-xl font-bold">Archive anime</h2>
            <p className="text-sm text-[#A1A1AA]">
              This record remains in the catalog and can be restored later.
            </p>
            <Field label="Reason (optional)">
              <textarea
                className={`${catalogInputClass} min-h-24 resize-y`}
                value={archiveReason}
                onChange={(event) => setArchiveReason(event.target.value)}
                maxLength={1000}
              />
            </Field>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                className="rounded-lg border border-[#30303B] px-4 py-2.5 text-sm"
                onClick={() => setReasonId(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#EF233C] px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
                disabled={archiveAnime.isPending}
              >
                {archiveAnime.isPending ? "Archiving…" : "Confirm archive"}
              </button>
            </div>
          </form>
        </div>
      )}

      {editorAnime !== undefined && (
        <AnimeEditor
          anime={editorAnime ?? undefined}
          onClose={() => {
            if (!saveAnime.isPending) setEditorAnime(undefined);
          }}
          onSave={handleSave}
        />
      )}
    </section>
  );
}

function SortButton({
  field,
  current,
  direction,
  onClick,
  children,
}: {
  field: SortField;
  current: SortField;
  direction: "asc" | "desc";
  onClick: (field: SortField) => void;
  children: ReactNode;
}) {
  const Icon = current === field
    ? direction === "asc" ? ArrowUp : ArrowDown
    : null;
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1.5 hover:text-white"
      onClick={() => onClick(field)}
    >
      {children}
      {Icon && <Icon size={12} />}
    </button>
  );
}

function StatusBadge({
  archived,
  children,
}: {
  archived: boolean;
  children: ReactNode;
}) {
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-semibold ${
      archived ? "bg-[#FBBF24]/15 text-[#FDE68A]" : "bg-[#22C55E]/15 text-[#86EFAC]"
    }`}>
      {children}
    </span>
  );
}

function IndexBadge({ status }: { status?: IndexJob["status"] }) {
  if (!status) {
    return (
      <span className="whitespace-nowrap text-[10px] text-[#777783]">
        No recent job
      </span>
    );
  }
  const classes: Record<IndexJob["status"], string> = {
    indexed: "bg-[#22C55E]/15 text-[#86EFAC]",
    pending: "bg-[#FBBF24]/15 text-[#FDE68A]",
    processing: "bg-[#60A5FA]/15 text-[#93C5FD]",
    failed: "bg-[#EF233C]/15 text-[#FF9AA4]",
    not_eligible: "bg-[#71717A]/20 text-[#D4D4D8]",
  };
  return (
    <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-semibold ${classes[status]}`}>
      {status.replace("_", " ")}
    </span>
  );
}
