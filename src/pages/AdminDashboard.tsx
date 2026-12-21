import axios from "axios";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Activity,
  Check,
  Database,
  FileSearch,
  FileUp,
  ImagePlus,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Plus,
  RefreshCcw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { INTRO_VIDEO } from "../config/media";
import { animeAPI, getErrorMessage, TOKEN_STORAGE_KEY } from "../services/api";
import {
  cmsService,
  type SiteSettings,
  type SpotlightItem,
  type SpotlightPayload,
} from "../services/cms.service";
import type { Anime } from "../types";
import { ActivityLogs } from "./admin/ActivityLogs";
import { AIIndexManagement } from "./admin/AIIndexManagement";
import { AnimeManagement } from "./admin/AnimeManagement";
import { AutomaticUpdates } from "./admin/AutomaticUpdates";
import { BulkImport } from "./admin/BulkImport";
import { MetadataImport } from "./admin/MetadataImport";

type DashboardSection =
  | "overview"
  | "anime"
  | "metadata"
  | "indexing"
  | "bulk"
  | "sync"
  | "activity"
  | "spotlight"
  | "settings";
type AccessState = "checking" | "allowed" | "denied" | "error";
type SpotlightFormEntry = Pick<
  SpotlightItem,
  | "id"
  | "anime_id"
  | "title"
  | "image_url"
  | "description"
  | "content_type"
  | "external_url"
  | "custom_metadata"
  | "display_order"
  | "is_active"
> & { anime?: SpotlightItem["anime"] };

const CLOUDINARY_HOST = "res.cloudinary.com";
const CLOUDINARY_CLOUD = "dg2zafpm4";

function isCloudinaryMediaUrl(value: string, mediaType: "image" | "video"): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:"
      && url.hostname === CLOUDINARY_HOST
      && url.username === ""
      && url.password === ""
      && url.pathname.startsWith(`/${CLOUDINARY_CLOUD}/${mediaType}/upload/`);
  } catch {
    return false;
  }
}

function sortEntries(entries: SpotlightItem[]): SpotlightItem[] {
  return [...entries].sort(
    (left, right) =>
      left.display_order - right.display_order || left.id - right.id,
  );
}

function responseStatus(error: unknown): number | undefined {
  return axios.isAxiosError(error) ? error.response?.status : undefined;
}

function clearStoredSession(): void {
  window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  window.localStorage.removeItem("renime_user");
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-medium text-[#D4D4D8]">{label}</span>
      {children}
    </label>
  );
}

const inputClass =
  "w-full rounded-xl border border-[#30303B] bg-[#0C0C12] px-3.5 py-3 text-sm text-white outline-none transition focus:border-[#EF233C] focus:ring-2 focus:ring-[#EF233C]/20";

function SpotlightEditor({
  entry,
  defaultOrder,
  onClose,
  onSave,
}: {
  entry: SpotlightFormEntry | null;
  defaultOrder: number;
  onClose: () => void;
  onSave: (payload: SpotlightPayload) => Promise<void>;
}) {
  const [contentType, setContentType] =
    useState<SpotlightItem["content_type"]>(entry?.content_type ?? "anime");
  const [selectedAnime, setSelectedAnime] = useState<Anime | null>(
    entry?.anime_id
      ? {
          id: entry.anime_id,
          title: entry.title,
          genres: [],
        }
      : null,
  );
  const [query, setQuery] = useState(entry?.anime?.title ?? "");
  const [searchResults, setSearchResults] = useState<Anime[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [title, setTitle] = useState(entry?.title ?? "");
  const [imageUrl, setImageUrl] = useState(entry?.image_url ?? "");
  const [description, setDescription] = useState(entry?.description ?? "");
  const [externalUrl, setExternalUrl] = useState(entry?.external_url ?? "");
  const [displayOrder, setDisplayOrder] = useState(
    String(entry?.display_order ?? defaultOrder),
  );
  const [isActive, setIsActive] = useState(entry?.is_active ?? true);
  const [year, setYear] = useState(
    entry?.custom_metadata.year === undefined
      ? ""
      : String(entry.custom_metadata.year),
  );
  const [author, setAuthor] = useState(
    typeof entry?.custom_metadata.author === "string"
      ? entry.custom_metadata.author
      : "",
  );
  const [originalTitle, setOriginalTitle] = useState(
    typeof entry?.custom_metadata.original_title === "string"
      ? entry.custom_metadata.original_title
      : "",
  );
  const [metadataJson, setMetadataJson] = useState(
    JSON.stringify(entry?.custom_metadata ?? {}, null, 2),
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const trimmedQuery = query.trim();
    if (contentType === "manga" || trimmedQuery.length < 2) {
      setSearchResults([]);
      setSearchError("");
      setSearching(false);
      return;
    }

    let active = true;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError("");
      try {
        const response = await animeAPI.search(trimmedQuery, 8);
        if (active) setSearchResults(response.items);
      } catch (requestError) {
        if (active) setSearchError(getErrorMessage(requestError));
      } finally {
        if (active) setSearching(false);
      }
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [contentType, query]);

  const selectAnime = (anime: Anime) => {
    setSelectedAnime(anime);
    setQuery(anime.title);
    setSearchResults([]);
    if (!entry) setTitle(anime.title);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    const order = Number(displayOrder);
    if (!title.trim()) {
      setError("Enter a title.");
      return;
    }
    if (!isCloudinaryMediaUrl(imageUrl.trim(), "image")) {
      setError(`Use an HTTPS Cloudinary image URL from ${CLOUDINARY_CLOUD}.`);
      return;
    }
    if (contentType !== "manga" && !selectedAnime) {
      setError("Search for and select an anime catalog record.");
      return;
    }
    if (!Number.isInteger(order) || order < 0) {
      setError("Display order must be a non-negative whole number.");
      return;
    }
    if (externalUrl.trim()) {
      try {
        if (new URL(externalUrl.trim()).protocol !== "https:") {
          throw new Error();
        }
      } catch {
        setError("External URLs must use HTTPS.");
        return;
      }
    }

    let metadata: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(metadataJson);
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        throw new Error();
      }
      metadata = { ...parsed as Record<string, unknown> };
    } catch {
      setError("Custom metadata must be a valid JSON object.");
      return;
    }

    if (year.trim()) {
      const parsedYear = Number(year);
      if (!Number.isInteger(parsedYear) || parsedYear < 1800 || parsedYear > 2200) {
        setError("Enter a valid year between 1800 and 2200.");
        return;
      }
      metadata.year = parsedYear;
    } else {
      delete metadata.year;
    }
    if (author.trim()) metadata.author = author.trim();
    else delete metadata.author;
    if (originalTitle.trim()) metadata.original_title = originalTitle.trim();
    else delete metadata.original_title;

    setSaving(true);
    try {
      await onSave({
        anime_id: contentType === "manga" ? null : selectedAnime?.id ?? null,
        title: title.trim(),
        image_url: imageUrl.trim(),
        description: description.trim() || null,
        content_type: contentType,
        external_url: externalUrl.trim() || null,
        custom_metadata: metadata,
        display_order: order,
        is_active: isActive,
      });
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-black/80 p-3 backdrop-blur-sm sm:items-center sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <form
        className="my-auto w-full max-w-3xl space-y-5 rounded-2xl border border-[#30303B] bg-[#111118] p-5 shadow-2xl sm:p-7"
        role="dialog"
        aria-modal="true"
        aria-labelledby="spotlight-editor-title"
        onSubmit={submit}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#EF233C]">
              Spotlight content
            </p>
            <h2 id="spotlight-editor-title" className="mt-1 text-2xl font-bold">
              {entry ? "Edit entry" : "Add entry"}
            </h2>
          </div>
          <button
            type="button"
            className="rounded-lg p-2 text-[#A1A1AA] hover:bg-white/5 hover:text-white"
            onClick={onClose}
            aria-label="Close editor"
            disabled={saving}
          >
            <X size={20} />
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Content type">
            <select
              className={inputClass}
              value={contentType}
              onChange={(event) => {
                const next = event.target.value as SpotlightItem["content_type"];
                setContentType(next);
                if (next === "manga") {
                  setSelectedAnime(null);
                  setSearchResults([]);
                }
              }}
            >
              <option value="anime">Anime</option>
              <option value="movie">Movie</option>
              <option value="manga">Manga</option>
            </select>
          </Field>
          <Field label="Title">
            <input
              className={inputClass}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={500}
              required
            />
          </Field>
        </div>

        {contentType !== "manga" ? (
          <Field label="Catalog anime (search title, then select a result)">
            <div className="relative">
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-3.5 text-[#777783]"
              />
              <input
                className={`${inputClass} pl-9`}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setSelectedAnime(null);
                }}
                placeholder="Search the anime catalog..."
                autoComplete="off"
              />
            </div>
            {selectedAnime && (
              <p className="mt-2 text-xs text-[#86EFAC]">
                Selected: {selectedAnime.title} (ID {selectedAnime.id})
              </p>
            )}
            {searching && (
              <p className="mt-2 text-xs text-[#A1A1AA]">Searching catalog…</p>
            )}
            {searchError && (
              <p className="mt-2 text-xs text-[#FF7B86]" role="alert">
                {searchError}
              </p>
            )}
            {searchResults.length > 0 && (
              <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-[#30303B] bg-[#0C0C12]">
                {searchResults.map((anime) => (
                  <button
                    type="button"
                    key={anime.id}
                    className="flex w-full items-center justify-between gap-3 border-b border-[#24242E] px-3 py-2.5 text-left text-sm last:border-0 hover:bg-white/5"
                    onClick={() => selectAnime(anime)}
                  >
                    <span>{anime.title}</span>
                    <span className="text-xs text-[#A1A1AA]">
                      ID {anime.id} · {anime.type ?? "Anime"}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Field>
        ) : (
          <p className="rounded-xl border border-[#30303B] bg-[#0C0C12] p-3 text-sm text-[#A1A1AA]">
            Manga entries do not require an anime catalog ID.
          </p>
        )}

        <Field label="Cloudinary image URL">
          <input
            className={inputClass}
            type="url"
            value={imageUrl}
            onChange={(event) => setImageUrl(event.target.value)}
            placeholder={`https://${CLOUDINARY_HOST}/${CLOUDINARY_CLOUD}/image/upload/...`}
            required
          />
        </Field>
        {imageUrl && (
          <div className="overflow-hidden rounded-xl border border-[#30303B] bg-[#0C0C12]">
            <img
              src={imageUrl}
              alt="Spotlight preview"
              className="max-h-64 w-full object-cover"
              onError={(event) => {
                event.currentTarget.style.visibility = "hidden";
              }}
              onLoad={(event) => {
                event.currentTarget.style.visibility = "visible";
              }}
            />
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Description override (optional)">
            <textarea
              className={`${inputClass} min-h-28 resize-y`}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
          <Field label="External URL (optional, HTTPS)">
            <input
              className={inputClass}
              type="url"
              value={externalUrl}
              onChange={(event) => setExternalUrl(event.target.value)}
              placeholder="https://..."
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Year">
            <input
              className={inputClass}
              type="number"
              value={year}
              onChange={(event) => setYear(event.target.value)}
              placeholder="Optional"
            />
          </Field>
          <Field label="Author">
            <input
              className={inputClass}
              value={author}
              onChange={(event) => setAuthor(event.target.value)}
              placeholder="Optional"
            />
          </Field>
          <Field label="Original title">
            <input
              className={inputClass}
              value={originalTitle}
              onChange={(event) => setOriginalTitle(event.target.value)}
              placeholder="Optional"
            />
          </Field>
        </div>

        <Field label="Additional custom metadata (JSON object)">
          <textarea
            className={`${inputClass} min-h-28 resize-y font-mono text-xs`}
            value={metadataJson}
            onChange={(event) => setMetadataJson(event.target.value)}
            spellCheck={false}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Display order">
            <input
              className={inputClass}
              type="number"
              min="0"
              step="1"
              value={displayOrder}
              onChange={(event) => setDisplayOrder(event.target.value)}
              required
            />
          </Field>
          <label className="flex items-center gap-3 self-end rounded-xl border border-[#30303B] bg-[#0C0C12] px-4 py-3">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
              className="h-4 w-4 accent-[#EF233C]"
            />
            <span className="text-sm">Visible on the homepage</span>
          </label>
        </div>

        {error && (
          <div className="rounded-xl border border-[#EF233C]/40 bg-[#EF233C]/10 p-3 text-sm text-[#FF8A96]" role="alert">
            {error}
          </div>
        )}
        <div className="flex flex-col-reverse justify-end gap-3 border-t border-[#24242E] pt-4 sm:flex-row">
          <button
            type="button"
            className="rounded-xl border border-[#30303B] px-5 py-3 text-sm font-medium hover:bg-white/5"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#EF233C] px-5 py-3 text-sm font-semibold text-white hover:bg-[#FF4757] disabled:cursor-not-allowed disabled:opacity-60"
            disabled={saving}
          >
            {saving ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />}
            {saving ? "Saving…" : entry ? "Save changes" : "Create Spotlight"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function AdminDashboard() {
  const navigate = useNavigate();
  const [access, setAccess] = useState<AccessState>("checking");
  const [accessError, setAccessError] = useState("");
  const [retryAccess, setRetryAccess] = useState(0);
  const [adminName, setAdminName] = useState("Administrator");
  const [section, setSection] = useState<DashboardSection>("overview");
  const [items, setItems] = useState<SpotlightItem[]>([]);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [spotlightLoading, setSpotlightLoading] = useState(true);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [spotlightError, setSpotlightError] = useState("");
  const [settingsError, setSettingsError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [editorEntry, setEditorEntry] = useState<SpotlightFormEntry | null | undefined>();
  const [busyItem, setBusyItem] = useState<number | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [introUrl, setIntroUrl] = useState("");
  const [introEnabled, setIntroEnabled] = useState(true);
  const [spotlightInterval, setSpotlightInterval] = useState("7000");

  const navigateToLogin = useCallback(() => {
    clearStoredSession();
    navigate("/login", { replace: true, state: { from: "/admin" } });
  }, [navigate]);

  useEffect(() => {
    let active = true;
    const token =
      window.sessionStorage.getItem(TOKEN_STORAGE_KEY)
      || window.localStorage.getItem(TOKEN_STORAGE_KEY);

    if (!token) {
      navigateToLogin();
      return () => {
        active = false;
      };
    }

    setAccess("checking");
    setAccessError("");
    cmsService.getAdminProfile().then((profile) => {
      if (!active) return;
      const role = profile.role;
      if (role === "user" || profile.is_admin === false) {
        setAccess("denied");
        return;
      }
      setAdminName(
        typeof profile.username === "string" ? profile.username : "Administrator",
      );
      setAccess("allowed");
    }).catch((error: unknown) => {
      if (!active) return;
      if (responseStatus(error) === 401) {
        navigateToLogin();
      } else if (responseStatus(error) === 403) {
        setAccess("denied");
      } else {
        setAccessError(getErrorMessage(error));
        setAccess("error");
      }
    });

    return () => {
      active = false;
    };
  }, [navigateToLogin, retryAccess]);

  const loadAdminData = useCallback(async () => {
    setSpotlightLoading(true);
    setSettingsLoading(true);
    setSpotlightError("");
    setSettingsError("");

    const [spotlightResult, settingsResult] = await Promise.allSettled([
      cmsService.getAdminSpotlight(),
      cmsService.getAdminSiteSettings(),
    ]);

    if (spotlightResult.status === "fulfilled") {
      setItems(sortEntries(spotlightResult.value));
    } else if (responseStatus(spotlightResult.reason) === 401) {
      navigateToLogin();
    } else if (responseStatus(spotlightResult.reason) === 403) {
      setAccess("denied");
    } else {
      setSpotlightError(getErrorMessage(spotlightResult.reason));
    }
    if (settingsResult.status === "fulfilled") {
      setSettings(settingsResult.value);
      setIntroUrl(settingsResult.value.intro_video_url ?? INTRO_VIDEO);
      setIntroEnabled(settingsResult.value.intro_enabled !== false);
      setSpotlightInterval(
        String(settingsResult.value.spotlight_interval_ms ?? 7000),
      );
    } else if (responseStatus(settingsResult.reason) === 401) {
      navigateToLogin();
    } else if (responseStatus(settingsResult.reason) === 403) {
      setAccess("denied");
    } else {
      setSettingsError(getErrorMessage(settingsResult.reason));
    }

    setSpotlightLoading(false);
    setSettingsLoading(false);
  }, [navigateToLogin]);

  useEffect(() => {
    if (access === "allowed") void loadAdminData();
  }, [access, loadAdminData]);

  const activeCount = useMemo(
    () => items.filter((item) => item.is_active).length,
    [items],
  );
  const hiddenCount = items.length - activeCount;

  const handleLogout = () => {
    clearStoredSession();
    navigate("/login", { replace: true });
  };

  const showError = (error: unknown) => {
    if (responseStatus(error) === 401) {
      navigateToLogin();
      return;
    }
    if (responseStatus(error) === 403) {
      setAccess("denied");
      return;
    }
    setActionError(getErrorMessage(error));
    setNotice("");
  };

  const saveEntry = async (payload: SpotlightPayload) => {
    setActionError("");
    setNotice("");
    if (editorEntry) {
      const updated = await cmsService.updateSpotlight(editorEntry.id, payload);
      setItems((current) =>
        sortEntries(current.map((item) => item.id === updated.id ? updated : item)),
      );
      setNotice("Spotlight entry updated.");
    } else {
      const created = await cmsService.createSpotlight(payload);
      setItems((current) => sortEntries([...current, created]));
      setNotice("Spotlight entry created.");
    }
    setEditorEntry(undefined);
  };

  const toggleVisibility = async (item: SpotlightItem) => {
    setBusyItem(item.id);
    setActionError("");
    setNotice("");
    try {
      const updated = await cmsService.setSpotlightVisibility(
        item.id,
        !item.is_active,
      );
      setItems((current) =>
        current.map((entry) => entry.id === item.id ? updated : entry),
      );
      setNotice(updated.is_active ? "Spotlight entry is visible." : "Spotlight entry is hidden.");
    } catch (error) {
      showError(error);
    } finally {
      setBusyItem(null);
    }
  };

  const deleteEntry = async (item: SpotlightItem) => {
    if (!window.confirm(`Delete "${item.title}" from Spotlight? This will not delete the catalog record.`)) {
      return;
    }
    setBusyItem(item.id);
    setActionError("");
    setNotice("");
    try {
      await cmsService.deleteSpotlight(item.id);
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setNotice("Spotlight entry deleted.");
    } catch (error) {
      showError(error);
    } finally {
      setBusyItem(null);
    }
  };

  const moveEntry = async (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= items.length) return;
    const before = items;
    const reordered = [...items];
    [reordered[index], reordered[nextIndex]] = [reordered[nextIndex], reordered[index]];
    setItems(reordered);
    setActionError("");
    setNotice("");
    try {
      const saved = await cmsService.reorderSpotlight(
        reordered.map((item) => item.id),
      );
      setItems(sortEntries(saved));
      setNotice("Spotlight order saved.");
    } catch (error) {
      setItems(before);
      showError(error);
    }
  };

  const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setActionError("");
    setNotice("");
    const interval = Number(spotlightInterval);
    if (!Number.isInteger(interval) || interval < 3000 || interval > 30000) {
      setSettingsError("Carousel interval must be between 3,000 and 30,000 milliseconds.");
      return;
    }
    if (!isCloudinaryMediaUrl(introUrl.trim(), "video")) {
      setSettingsError(`Use an HTTPS Cloudinary video URL from ${CLOUDINARY_CLOUD}.`);
      return;
    }

    setSettingsError("");
    setSavingSettings(true);
    try {
      const updated = await cmsService.updateSiteSettings({
        intro_video_url: introUrl.trim(),
        intro_enabled: introEnabled,
        spotlight_interval_ms: interval,
      });
      setSettings(updated);
      setIntroUrl(updated.intro_video_url ?? introUrl.trim());
      setIntroEnabled(updated.intro_enabled !== false);
      setSpotlightInterval(String(updated.spotlight_interval_ms ?? interval));
      setNotice("Site settings saved.");
    } catch (error) {
      if (responseStatus(error) === 401) navigateToLogin();
      else if (responseStatus(error) === 403) setAccess("denied");
      else setSettingsError(getErrorMessage(error));
    } finally {
      setSavingSettings(false);
    }
  };

  const sections: {
    id: DashboardSection;
    label: string;
    icon: typeof LayoutDashboard;
  }[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "anime", label: "Anime management", icon: Database },
    { id: "metadata", label: "Metadata import", icon: FileSearch },
    { id: "indexing", label: "AI index management", icon: Sparkles },
    { id: "bulk", label: "Bulk import", icon: FileUp },
    { id: "sync", label: "Automatic updates", icon: RefreshCcw },
    { id: "activity", label: "Activity logs", icon: Activity },
    { id: "spotlight", label: "Spotlight", icon: ImagePlus },
    { id: "settings", label: "Site settings", icon: Settings },
  ];

  if (access === "checking") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#08080C] text-white">
        <div className="flex items-center gap-3 text-sm text-[#A1A1AA]" role="status">
          <LoaderCircle className="animate-spin text-[#EF233C]" />
          Verifying administrator access…
        </div>
      </main>
    );
  }

  if (access === "denied") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#08080C] px-5 text-white">
        <section className="max-w-md rounded-2xl border border-[#30303B] bg-[#111118] p-8 text-center">
          <ShieldCheck className="mx-auto mb-4 text-[#EF233C]" size={36} />
          <h1 className="text-2xl font-bold">Administrator access required</h1>
          <p className="mt-3 text-sm leading-6 text-[#A1A1AA]">
            Your account is not authorized to open the RENIME admin dashboard.
          </p>
          <button
            className="mt-6 rounded-xl bg-[#EF233C] px-5 py-3 text-sm font-semibold hover:bg-[#FF4757]"
            onClick={() => navigate("/home", { replace: true })}
          >
            Return to RENIME
          </button>
        </section>
      </main>
    );
  }

  if (access === "error") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#08080C] px-5 text-white">
        <section className="max-w-md rounded-2xl border border-[#30303B] bg-[#111118] p-8 text-center">
          <h1 className="text-2xl font-bold">Could not verify access</h1>
          <p className="mt-3 text-sm text-[#A1A1AA]" role="alert">{accessError}</p>
          <button
            className="mt-6 rounded-xl bg-[#EF233C] px-5 py-3 text-sm font-semibold"
            onClick={() => setRetryAccess((value) => value + 1)}
          >
            Retry
          </button>
        </section>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#08080C] text-[#F5F5F7]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-[#24242E] bg-[#0C0C12] p-5 md:flex">
        <button
          className="mb-9 flex items-center gap-3 text-left"
          onClick={() => navigate("/home")}
          type="button"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EF233C] font-black">R</span>
          <span>
            <span className="block font-bold tracking-wide">RENIME</span>
            <span className="text-[10px] uppercase tracking-[0.22em] text-[#A1A1AA]">Admin studio</span>
          </span>
        </button>
        <nav className="space-y-1" aria-label="Admin dashboard">
          {sections.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-sm font-medium transition ${
                section === id
                  ? "bg-[#EF233C]/15 text-white ring-1 ring-[#EF233C]/30"
                  : "text-[#A1A1AA] hover:bg-white/5 hover:text-white"
              }`}
              onClick={() => setSection(id)}
              type="button"
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </nav>
        <div className="mt-auto space-y-2 border-t border-[#24242E] pt-4">
          <button
            className="flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm text-[#D4D4D8] hover:bg-white/5"
            onClick={() => navigate("/home")}
            type="button"
          >
            <ArrowLeft size={17} /> Return to RENIME
          </button>
          <button
            className="flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm text-[#A1A1AA] hover:bg-white/5 hover:text-white"
            onClick={handleLogout}
            type="button"
          >
            <LogOut size={17} /> Sign out
          </button>
        </div>
      </aside>

      <main className="min-h-screen md:pl-64">
        <header className="sticky top-0 z-20 border-b border-[#24242E] bg-[#08080C]/90 px-4 py-4 backdrop-blur-xl sm:px-7">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#EF233C]">RENIME control room</p>
              <h1 className="mt-1 text-xl font-bold sm:text-2xl">
                {sections.find((item) => item.id === section)?.label}
              </h1>
            </div>
            <div className="flex items-center gap-2 text-xs text-[#A1A1AA]">
              <span className="hidden sm:inline">{adminName}</span>
              <button
                className="rounded-lg border border-[#30303B] p-2 hover:bg-white/5 md:hidden"
                aria-label="Return to RENIME"
                onClick={() => navigate("/home")}
                type="button"
              >
                <ArrowLeft size={17} />
              </button>
              <button
                className="rounded-lg border border-[#30303B] p-2 hover:bg-white/5 md:hidden"
                aria-label="Sign out"
                onClick={handleLogout}
                type="button"
              >
                <LogOut size={17} />
              </button>
            </div>
          </div>
          <nav className="mx-auto mt-4 flex max-w-7xl gap-2 overflow-x-auto md:hidden" aria-label="Admin sections">
            {sections.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
                  section === id ? "bg-[#EF233C] text-white" : "bg-[#14141C] text-[#A1A1AA]"
                }`}
                onClick={() => setSection(id)}
                type="button"
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </nav>
        </header>

        <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-7">
          {actionError && (
            <div className="flex items-start justify-between gap-3 rounded-xl border border-[#EF233C]/35 bg-[#EF233C]/10 p-4 text-sm text-[#FF9AA4]" role="alert">
              <span>{actionError}</span>
              <button onClick={() => setActionError("")} aria-label="Dismiss error"><X size={16} /></button>
            </div>
          )}
          {notice && (
            <div className="flex items-center gap-2 rounded-xl border border-[#22C55E]/30 bg-[#22C55E]/10 p-4 text-sm text-[#86EFAC]" role="status">
              <Check size={17} /> {notice}
            </div>
          )}

          {(section === "overview" || section === "spotlight") && (
            <>
              {section === "overview" && (
                <section>
                  <div className="mb-5">
                    <p className="text-sm text-[#A1A1AA]">A clear view of your curated homepage and media settings.</p>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {[
                      { label: "Total entries", value: spotlightLoading ? "—" : items.length, icon: ImagePlus, color: "text-[#F5F5F7]" },
                      { label: "Active", value: spotlightLoading ? "—" : activeCount, icon: Check, color: "text-[#86EFAC]" },
                      { label: "Hidden", value: spotlightLoading ? "—" : hiddenCount, icon: X, color: "text-[#FBBF24]" },
                    ].map(({ label, value, icon: Icon, color }) => (
                      <article key={label} className="rounded-2xl border border-[#24242E] bg-[#111118] p-5">
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-[#A1A1AA]">{label}</span>
                          <Icon className={color} size={19} />
                        </div>
                        <p className="mt-4 text-3xl font-bold tabular-nums">{value}</p>
                      </article>
                    ))}
                  </div>
                  {spotlightError && (
                    <ErrorPanel message={spotlightError} onRetry={() => void loadAdminData()} />
                  )}
                  {settingsError && (
                    <ErrorPanel message={settingsError} onRetry={() => void loadAdminData()} />
                  )}
                  <button
                    className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#EF233C] px-4 py-3 text-sm font-semibold hover:bg-[#FF4757]"
                    onClick={() => setSection("spotlight")}
                    type="button"
                  >
                    Manage Spotlight <ArrowLeft className="rotate-180" size={16} />
                  </button>
                </section>
              )}

              {section === "spotlight" && (
                <section>
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm text-[#A1A1AA]">Manage homepage features, visibility, and display order.</p>
                      <p className="mt-1 text-xs text-[#777783]">
                        Reordering includes every item, including hidden entries.
                      </p>
                    </div>
                    <button
                      className="inline-flex items-center gap-2 rounded-xl bg-[#EF233C] px-4 py-3 text-sm font-semibold hover:bg-[#FF4757]"
                      onClick={() => setEditorEntry(null)}
                      type="button"
                    >
                      <Plus size={17} /> Add Spotlight
                    </button>
                  </div>
                  {spotlightError ? (
                    <ErrorPanel message={spotlightError} onRetry={() => void loadAdminData()} />
                  ) : spotlightLoading ? (
                    <div className="space-y-3" role="status" aria-label="Loading Spotlight entries">
                      {[0, 1, 2].map((key) => (
                        <div key={key} className="h-28 animate-pulse rounded-2xl border border-[#24242E] bg-[#111118]" />
                      ))}
                    </div>
                  ) : items.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#30303B] p-10 text-center">
                      <ImagePlus className="mx-auto mb-3 text-[#777783]" />
                      <p className="font-semibold">No Spotlight entries yet</p>
                      <p className="mt-1 text-sm text-[#A1A1AA]">Create the first entry to feature it on the homepage.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {items.map((item, index) => (
                        <article
                          key={item.id}
                          className="grid gap-4 rounded-2xl border border-[#24242E] bg-[#111118] p-3 sm:grid-cols-[150px_minmax(0,1fr)_auto] sm:items-center sm:p-4"
                        >
                          <img
                            src={item.image_url}
                            alt={`${item.title} preview`}
                            className="h-36 w-full rounded-xl bg-[#0C0C12] object-cover sm:h-24 sm:w-[150px]"
                            loading="lazy"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="truncate text-base font-semibold">{item.title}</h2>
                              <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${
                                item.is_active
                                  ? "bg-[#22C55E]/15 text-[#86EFAC]"
                                  : "bg-[#FBBF24]/15 text-[#FCD34D]"
                              }`}>
                                {item.is_active ? "Active" : "Hidden"}
                              </span>
                            </div>
                            <p className="mt-1 text-xs capitalize text-[#A1A1AA]">
                              {item.content_type}
                              {item.score != null && (
                                <> · {item.score.toFixed(2)}{item.score_source ? ` · ${item.score_source}` : ""}</>
                              )}
                              {item.display_order != null && <> · Order {item.display_order}</>}
                            </p>
                            <p className="mt-1 truncate text-xs text-[#777783]">
                              Catalog ID: {item.anime_id ?? "Custom"} · Spotlight ID: {item.id}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                            <div className="flex rounded-lg border border-[#30303B]">
                              <button
                                type="button"
                                className="p-2 text-[#A1A1AA] hover:text-white disabled:opacity-30"
                                aria-label={`Move ${item.title} up`}
                                disabled={index === 0 || busyItem !== null}
                                onClick={() => void moveEntry(index, -1)}
                              >
                                <ArrowUp size={16} />
                              </button>
                              <button
                                type="button"
                                className="p-2 text-[#A1A1AA] hover:text-white disabled:opacity-30"
                                aria-label={`Move ${item.title} down`}
                                disabled={index === items.length - 1 || busyItem !== null}
                                onClick={() => void moveEntry(index, 1)}
                              >
                                <ArrowDown size={16} />
                              </button>
                            </div>
                            <button
                              type="button"
                              className="rounded-lg border border-[#30303B] p-2 text-[#A1A1AA] hover:text-white disabled:opacity-50"
                              onClick={() => void toggleVisibility(item)}
                              disabled={busyItem === item.id}
                              aria-label={`${item.is_active ? "Hide" : "Show"} ${item.title}`}
                            >
                              {busyItem === item.id
                                ? <LoaderCircle className="animate-spin" size={16} />
                                : item.is_active ? <X size={16} /> : <Check size={16} />}
                            </button>
                            <button
                              type="button"
                              className="rounded-lg border border-[#30303B] p-2 text-[#A1A1AA] hover:text-white"
                              onClick={() => setEditorEntry(item)}
                              aria-label={`Edit ${item.title}`}
                            >
                              <Settings size={16} />
                            </button>
                            <button
                              type="button"
                              className="rounded-lg border border-[#EF233C]/30 p-2 text-[#FF7B86] hover:bg-[#EF233C]/10"
                              onClick={() => void deleteEntry(item)}
                              aria-label={`Delete ${item.title}`}
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </>
          )}

          {section === "settings" && (
            <section className="max-w-3xl">
              <div className="mb-5">
                <p className="text-sm text-[#A1A1AA]">Configure the opening video and Spotlight carousel cadence.</p>
              </div>
              {settingsLoading ? (
                <div className="h-80 animate-pulse rounded-2xl border border-[#24242E] bg-[#111118]" role="status" aria-label="Loading site settings" />
              ) : settingsError && !settings ? (
                <ErrorPanel message={settingsError} onRetry={() => void loadAdminData()} />
              ) : (
                <form
                  className="space-y-6 rounded-2xl border border-[#24242E] bg-[#111118] p-5 sm:p-7"
                  onSubmit={saveSettings}
                >
                  <Field label="Intro video Cloudinary URL">
                    <input
                      className={inputClass}
                      type="url"
                      value={introUrl}
                      onChange={(event) => setIntroUrl(event.target.value)}
                      required
                    />
                  </Field>
                  {introUrl && (
                    <video
                      className="max-h-72 w-full rounded-xl bg-black"
                      controls
                      muted
                      playsInline
                      preload="metadata"
                      src={introUrl}
                    >
                      Your browser does not support video previews.
                    </video>
                  )}
                  <label className="flex items-center justify-between gap-4 rounded-xl border border-[#30303B] bg-[#0C0C12] p-4">
                    <span>
                      <span className="block text-sm font-semibold">Enable opening video</span>
                      <span className="mt-1 block text-xs text-[#A1A1AA]">
                        Disabled videos are not downloaded on the landing page.
                      </span>
                    </span>
                    <input
                      className="h-5 w-5 accent-[#EF233C]"
                      type="checkbox"
                      checked={introEnabled}
                      onChange={(event) => setIntroEnabled(event.target.checked)}
                    />
                  </label>
                  <Field label="Spotlight transition interval (3,000–30,000 ms)">
                    <input
                      className={inputClass}
                      type="number"
                      min="3000"
                      max="30000"
                      step="500"
                      value={spotlightInterval}
                      onChange={(event) => setSpotlightInterval(event.target.value)}
                      required
                    />
                  </Field>
                  {settingsError && (
                    <p className="text-sm text-[#FF8A96]" role="alert">{settingsError}</p>
                  )}
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#EF233C] px-5 py-3 text-sm font-semibold hover:bg-[#FF4757] disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={savingSettings}
                  >
                    {savingSettings
                      ? <LoaderCircle className="animate-spin" size={17} />
                      : <Save size={17} />}
                    {savingSettings ? "Saving…" : "Save site settings"}
                  </button>
                </form>
              )}
            </section>
          )}

          {section === "anime" && (
            <AnimeManagement onUnauthorized={navigateToLogin} />
          )}
          {section === "metadata" && (
            <MetadataImport onUnauthorized={navigateToLogin} />
          )}
          {section === "indexing" && (
            <AIIndexManagement onUnauthorized={navigateToLogin} />
          )}
          {section === "bulk" && (
            <BulkImport onUnauthorized={navigateToLogin} />
          )}
          {section === "sync" && (
            <AutomaticUpdates onUnauthorized={navigateToLogin} />
          )}
          {section === "activity" && (
            <ActivityLogs onUnauthorized={navigateToLogin} />
          )}
        </div>
      </main>

      {editorEntry !== undefined && (
        <SpotlightEditor
          entry={editorEntry}
          defaultOrder={items.reduce(
            (highest, item) => Math.max(highest, item.display_order),
            -1,
          ) + 1}
          onClose={() => setEditorEntry(undefined)}
          onSave={saveEntry}
        />
      )}
    </div>
  );
}

function ErrorPanel({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EF233C]/30 bg-[#EF233C]/10 p-4">
      <p className="text-sm text-[#FF9AA4]" role="alert">{message}</p>
      <button
        className="rounded-lg border border-[#EF233C]/40 px-3 py-2 text-xs font-semibold text-white hover:bg-[#EF233C]/15"
        onClick={onRetry}
        type="button"
      >
        Retry
      </button>
    </div>
  );
}
