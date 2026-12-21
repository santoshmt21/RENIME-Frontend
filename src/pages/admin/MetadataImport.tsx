import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  catalogAdminService,
  catalogQueryKeys,
  getCatalogApiError,
  getCatalogApiStatus,
  getDuplicateMatchesFromError,
  type AdminAnime,
  type DuplicateMatch,
  type MetadataProvider,
  type ProviderAvailability,
  type ProviderPreview,
} from "../../services/catalogAdmin.service";
import {
  CatalogEmpty,
  CatalogError,
  CatalogLoading,
  CatalogNotice,
  catalogInputClass,
} from "../../components/admin/CatalogUi";

const PROVIDERS: MetadataProvider[] = ["anilist", "mal", "tmdb"];

function providerLabel(provider: string) {
  if (provider === "mal") return "MyAnimeList";
  if (provider === "anilist") return "AniList";
  if (provider === "tmdb") return "TMDB";
  return provider;
}

function statusText(provider: ProviderAvailability["providers"][string] | undefined) {
  if (!provider) return "Status not reported by backend";
  if (!provider.enabled) return "Disabled";
  if (!provider.available) return provider.reason || "Unavailable";
  if (!provider.storage_allowed) return "Search available; storage not permitted";
  return "Available for import";
}

function recordDuplicateInput(preview: ProviderPreview) {
  const record = preview.record;
  return {
    title: record.title ?? preview.title,
    english_title: record.english_title,
    japanese_title: record.japanese_title,
    mal_id: record.mal_id,
    anilist_id: record.anilist_id,
    anidb_id: record.anidb_id,
    kitsu_id: record.kitsu_id,
    tmdb_id: record.tmdb_id,
  };
}

export function MetadataImport({
  onUnauthorized,
}: {
  onUnauthorized: () => void;
}) {
  const queryClient = useQueryClient();
  const [provider, setProvider] = useState<MetadataProvider>("anilist");
  const [queryInput, setQueryInput] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [selectedExternalId, setSelectedExternalId] = useState("");
  const [overrideDuplicates, setOverrideDuplicates] = useState(false);
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");

  const providersQuery = useQuery({
    queryKey: catalogQueryKeys.providers(),
    queryFn: () => catalogAdminService.getProviders(),
    staleTime: 30_000,
  });
  const searchQuery = useQuery({
    queryKey: catalogQueryKeys.providerSearch(provider, submittedQuery),
    queryFn: () => catalogAdminService.searchProvider(provider, submittedQuery),
    enabled: submittedQuery.length > 0,
    staleTime: 30_000,
  });
  const previewQuery = useQuery({
    queryKey: catalogQueryKeys.providerPreview(provider, selectedExternalId),
    queryFn: () => catalogAdminService.previewProvider(provider, selectedExternalId),
    enabled: selectedExternalId.length > 0,
    staleTime: 30_000,
  });

  const importRecord = useMutation({
    mutationFn: ({
      source,
      duplicateOverride,
    }: {
      source: ProviderPreview;
      duplicateOverride: boolean;
    }) => catalogAdminService.importProviderRecord(provider, {
      external_id: source.external_id,
      approved: true,
      duplicate_override: duplicateOverride,
    }),
    onSuccess: async (created: AdminAnime) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.anime() }),
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.indexJobs() }),
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.audit() }),
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.imports() }),
      ]);
      setNotice(`Imported "${created.title}" into the anime catalog.`);
      setSelectedExternalId("");
      setDuplicates([]);
      setOverrideDuplicates(false);
      setFormError("");
    },
    onError: (error) => {
      const matches = getDuplicateMatchesFromError(error);
      if (matches.length) setDuplicates(matches);
      setFormError(getCatalogApiError(error));
    },
  });

  const availability = providersQuery.data?.providers ?? {};
  const selectedProvider = availability[provider];
  const canImport =
    !!selectedProvider?.enabled &&
    !!selectedProvider.available &&
    !!selectedProvider.storage_allowed;
  const selectedResult = searchQuery.data?.results.find(
    (result) => result.external_id === selectedExternalId,
  );
  const preview = previewQuery.data ?? selectedResult;

  const reviewAndImport = async () => {
    if (!preview || !canImport) return;
    setFormError("");
    setNotice("");
    try {
      const duplicateResponse = await catalogAdminService.checkDuplicates(
        recordDuplicateInput(preview),
      );
      setDuplicates(duplicateResponse.matches);
      if (duplicateResponse.matches.length > 0 && !overrideDuplicates) {
        setFormError(
          "Possible duplicate records were found. Review the matches and explicitly approve an override to continue.",
        );
        return;
      }
      if (!window.confirm(
        `Import "${preview.title}" from ${providerLabel(provider)}? The backend will fetch the current provider record.`,
      )) return;
      await importRecord.mutateAsync({
        source: preview,
        duplicateOverride: overrideDuplicates,
      });
    } catch (error) {
      if (getCatalogApiStatus(error) === 401) onUnauthorized();
      setFormError(getCatalogApiError(error));
    }
  };

  const providerError = providersQuery.error;
  const searchError = searchQuery.error;
  const previewError = previewQuery.error;
  const visibleError = providerError ?? searchError ?? previewError;

  return (
    <section className="space-y-5">
      <p className="text-sm text-[#A1A1AA]">
        Search only the metadata providers and use the import endpoint defined by the backend contract.
      </p>
      {notice && <CatalogNotice>{notice}</CatalogNotice>}
      {visibleError ? (
        <CatalogError
          error={visibleError}
          onUnauthorized={onUnauthorized}
          onRetry={() => {
            if (providerError) void providersQuery.refetch();
            if (searchError) void searchQuery.refetch();
            if (previewError) void previewQuery.refetch();
          }}
        />
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-[#24242E] bg-[#111118] p-5">
            <h2 className="text-lg font-semibold">Provider availability</h2>
            {providersQuery.isLoading ? (
              <div className="mt-4"><CatalogLoading label="Loading metadata providers" /></div>
            ) : (
              <ul className="mt-4 space-y-3">
                {PROVIDERS.map((name) => {
                  const status = availability[name];
                  const selected = name === provider;
                  return (
                    <li key={name}>
                      <button
                        type="button"
                        className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                          selected
                            ? "border-[#EF233C]/50 bg-[#EF233C]/10"
                            : "border-[#30303B] bg-[#0C0C12] hover:border-[#555563]"
                        }`}
                        onClick={() => {
                          setProvider(name);
                          setSubmittedQuery("");
                          setSelectedExternalId("");
                          setDuplicates([]);
                          setFormError("");
                        }}
                      >
                        <span>
                          <span className="block text-sm font-semibold text-[#F5F5F7]">
                            {providerLabel(name)}
                          </span>
                          <span className="mt-1 block text-xs text-[#A1A1AA]">
                            {statusText(status)}
                          </span>
                        </span>
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                          status?.enabled && status.available
                            ? "bg-[#22C55E]"
                            : "bg-[#71717A]"
                        }`} aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <form
            className="space-y-4 rounded-2xl border border-[#24242E] bg-[#111118] p-5"
            onSubmit={(event) => {
              event.preventDefault();
              setSubmittedQuery(queryInput.trim());
              setSelectedExternalId("");
              setDuplicates([]);
              setFormError("");
            }}
          >
            <div>
              <h2 className="text-lg font-semibold">Search metadata</h2>
              <p className="mt-1 text-xs text-[#A1A1AA]">
                Search by title or provider ID.
              </p>
            </div>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#B4B4BD]">Selected provider</span>
              <div className={catalogInputClass}>{providerLabel(provider)}</div>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#B4B4BD]">Title or provider ID</span>
              <input
                className={catalogInputClass}
                value={queryInput}
                onChange={(event) => setQueryInput(event.target.value)}
                placeholder="e.g. Cowboy Bebop or provider ID"
                required
                maxLength={200}
              />
            </label>
            {selectedProvider?.reason && (
              <p className="text-xs text-[#FDE68A]">{selectedProvider.reason}</p>
            )}
            {selectedProvider && !selectedProvider.available && (
              <p className="text-xs text-[#FF9AA4]">
                This provider is currently unavailable. Try again after the backend reports it available.
              </p>
            )}
            <button
              type="submit"
              className="w-full rounded-xl bg-[#EF233C] px-4 py-3 text-sm font-semibold hover:bg-[#FF4757] disabled:opacity-50"
              disabled={
                !queryInput.trim() ||
                searchQuery.isFetching ||
                !selectedProvider?.enabled ||
                !selectedProvider.available
              }
            >
              {searchQuery.isFetching ? "Searching…" : "Search provider"}
            </button>
          </form>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Search results</h2>
            {searchQuery.isFetching ? (
              <CatalogLoading label="Searching metadata provider" />
            ) : submittedQuery && searchQuery.data?.results.length === 0 ? (
              <CatalogEmpty
                title="No provider results"
                description="Try a different title or external identifier."
              />
            ) : (
              (searchQuery.data?.results ?? []).map((result) => (
                <button
                  type="button"
                  key={result.external_id}
                  className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${
                    selectedExternalId === result.external_id
                      ? "border-[#EF233C]/50 bg-[#EF233C]/10"
                      : "border-[#24242E] bg-[#111118] hover:border-[#555563]"
                  }`}
                  onClick={() => {
                    setSelectedExternalId(result.external_id);
                    setDuplicates([]);
                    setFormError("");
                  }}
                >
                  {result.record.poster_url ? (
                    <img
                      src={result.record.poster_url}
                      alt=""
                      className="h-16 w-11 rounded-md bg-[#24242E] object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <span className="h-16 w-11 rounded-md bg-[#24242E]" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{result.title}</span>
                    <span className="mt-1 block text-xs text-[#A1A1AA]">
                      ID {result.external_id}
                      {result.record.year ? ` · ${result.record.year}` : ""}
                      {result.record.type ? ` · ${result.record.type}` : ""}
                    </span>
                  </span>
                </button>
              ))
            )}
            {!submittedQuery && (
              <CatalogEmpty
                title="Start a provider search"
                description="Search results returned by the selected provider will appear here."
              />
            )}
          </section>
        </div>

        <section className="space-y-4 rounded-2xl border border-[#24242E] bg-[#111118] p-5">
          <div>
            <h2 className="text-lg font-semibold">Metadata preview</h2>
            <p className="mt-1 text-xs text-[#A1A1AA]">
              Provider attribution is retained by the backend import process.
            </p>
          </div>
          {previewQuery.isFetching ? (
            <CatalogLoading label="Loading provider metadata preview" />
          ) : !preview ? (
            <CatalogEmpty
              title="Select a result to preview"
              description="Review the provider data and duplicate warnings before importing."
            />
          ) : (
            <>
              <div className="grid gap-5 sm:grid-cols-[140px_minmax(0,1fr)]">
                <div>
                  {preview.record.poster_url ? (
                    <img
                      src={preview.record.poster_url}
                      alt={`${preview.title} poster`}
                      className="aspect-[2/3] w-full rounded-xl bg-[#24242E] object-cover"
                    />
                  ) : (
                    <div className="aspect-[2/3] rounded-xl bg-[#24242E]" />
                  )}
                </div>
                <div className="space-y-3">
                  <div>
                    <p className="text-xs uppercase tracking-wide text-[#777783]">
                      {providerLabel(provider)} · {preview.external_id}
                    </p>
                    <h3 className="mt-1 text-xl font-bold">{preview.record.title ?? preview.title}</h3>
                    {preview.record.english_title && (
                      <p className="text-sm text-[#A1A1AA]">{preview.record.english_title}</p>
                    )}
                  </div>
                  <dl className="grid grid-cols-2 gap-3 text-xs">
                    <PreviewField label="Type" value={preview.record.type} />
                    <PreviewField label="Status" value={preview.record.status} />
                    <PreviewField label="Year" value={preview.record.year} />
                    <PreviewField label="Episodes" value={preview.record.episodes} />
                    <PreviewField label="Genres" value={preview.record.genres?.join(", ")} />
                    <PreviewField label="Studios" value={preview.record.studios?.join(", ")} />
                  </dl>
                </div>
              </div>
              {preview.record.synopsis && (
                <div className="rounded-xl border border-[#24242E] bg-[#0C0C12] p-4">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-[#777783]">
                    Synopsis
                  </p>
                  <p className="max-h-40 overflow-y-auto whitespace-pre-wrap text-sm leading-6 text-[#D4D4D8]">
                    {preview.record.synopsis}
                  </p>
                </div>
              )}
              {preview.record.source_attribution && (
                <details className="rounded-xl border border-[#24242E] bg-[#0C0C12] p-4">
                  <summary className="cursor-pointer text-xs font-semibold text-[#B4B4BD]">
                    Source attribution
                  </summary>
                  <pre className="mt-3 overflow-x-auto whitespace-pre-wrap break-words text-[11px] text-[#A1A1AA]">
                    {JSON.stringify(preview.record.source_attribution, null, 2)}
                  </pre>
                </details>
              )}

              <div className="rounded-xl border border-[#FBBF24]/30 bg-[#FBBF24]/10 p-4 text-sm text-[#FDE68A]">
                The contract’s provider-import endpoint re-fetches the current record by external ID and does not accept edited metadata. This preview is review-only; use Anime Management to create or edit catalog fields separately.
              </div>

              {duplicates.length > 0 && (
                <div className="space-y-3 rounded-xl border border-[#FBBF24]/35 bg-[#FBBF24]/10 p-4">
                  <p className="font-semibold text-[#FDE68A]">
                    {duplicates.length} possible duplicate{duplicates.length > 1 ? "s" : ""}
                  </p>
                  {duplicates.map(({ anime, matched_on }) => (
                    <div key={anime.id} className="text-sm text-[#FDE68A]/90">
                      {anime.title} <span className="text-xs">· ID {anime.id} · {matched_on.join(", ")}</span>
                    </div>
                  ))}
                  <label className="flex items-start gap-2 text-xs">
                    <input
                      type="checkbox"
                      className="mt-0.5 accent-[#EF233C]"
                      checked={overrideDuplicates}
                      onChange={(event) => setOverrideDuplicates(event.target.checked)}
                    />
                    I reviewed these records and explicitly approve a duplicate import.
                  </label>
                </div>
              )}

              {formError && (
                <p className="rounded-xl border border-[#EF233C]/35 bg-[#EF233C]/10 p-3 text-sm text-[#FF9AA4]" role="alert">
                  {formError}
                </p>
              )}
              {!canImport && (
                <p className="text-sm text-[#FF9AA4]">
                  Import is disabled because the backend does not currently permit storage for this provider.
                </p>
              )}
              <button
                type="button"
                className="w-full rounded-xl bg-[#EF233C] px-4 py-3 text-sm font-semibold hover:bg-[#FF4757] disabled:cursor-not-allowed disabled:opacity-50"
                disabled={!canImport || importRecord.isPending}
                onClick={() => void reviewAndImport()}
              >
                {importRecord.isPending ? "Importing…" : `Import from ${providerLabel(provider)}`}
              </button>
            </>
          )}
        </section>
      </div>
    </section>
  );
}

function PreviewField({ label, value }: { label: string; value: unknown }) {
  const display = value === null || value === undefined || value === ""
    ? "—"
    : String(value);
  return (
    <div>
      <dt className="text-[#777783]">{label}</dt>
      <dd className="mt-1 break-words text-[#D4D4D8]">{display}</dd>
    </div>
  );
}
