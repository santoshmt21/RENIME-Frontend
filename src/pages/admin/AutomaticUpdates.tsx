import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { AlertCircle, Check, Clock3, Play, RefreshCw, Save } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  catalogAdminService,
  catalogQueryKeys,
  getCatalogApiError,
  type MetadataProvider,
  type SyncCandidate,
  type SyncFrequency,
  type SyncProviderConfig,
  type SyncJob,
} from "../../services/catalogAdmin.service";
import {
  CatalogEmpty,
  CatalogError,
  CatalogLoading,
  CatalogPagination,
  CatalogNotice,
  catalogInputClass,
} from "../../components/admin/CatalogUi";

const SYNC_PROVIDERS: MetadataProvider[] = ["anilist", "mal", "tmdb"];
const UPDATE_FIELDS = [
  "episodes",
  "status",
  "year",
  "season",
  "synopsis",
  "content_rating",
  "poster_url",
  "banner_url",
] as const;
type UpdateField = (typeof UPDATE_FIELDS)[number];

interface ProviderDraft {
  enabled: boolean;
  frequency: SyncFrequency;
  queriesText: string;
}

function providerLabel(provider: string) {
  return provider === "mal"
    ? "MyAnimeList"
    : provider === "anilist"
      ? "AniList"
      : provider === "tmdb"
        ? "TMDB"
        : provider;
}

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function toDraft(config: SyncProviderConfig): ProviderDraft {
  return {
    enabled: config.enabled,
    frequency: config.frequency,
    queriesText: config.queries.join("\n"),
  };
}

function queriesFromText(value: string): string[] {
  return [...new Set(
    value.split(/\r?\n/).map((query) => query.trim()).filter(Boolean),
  )];
}

export function AutomaticUpdates({
  onUnauthorized,
}: {
  onUnauthorized: () => void;
}) {
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, ProviderDraft>>({});
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState<unknown>(null);
  const [historyPage, setHistoryPage] = useState(1);

  const configQuery = useQuery({
    queryKey: catalogQueryKeys.syncConfig(),
    queryFn: () => catalogAdminService.getSyncConfiguration(),
    staleTime: 30_000,
  });
  const historyQuery = useQuery({
    queryKey: catalogQueryKeys.syncHistory(historyPage, 25),
    queryFn: () =>
      catalogAdminService.listSyncHistory({ page: historyPage, page_size: 25 }),
    staleTime: 30_000,
  });

  useEffect(() => {
    if (!configQuery.data) return;
    setDrafts((current) => {
      const next = { ...current };
      configQuery.data.providers.forEach((config) => {
        if (!next[config.provider]) next[config.provider] = toDraft(config);
      });
      return next;
    });
  }, [configQuery.data]);

  const recentJobs = (historyQuery.data?.items ?? []).slice(0, 10);
  const jobQueries = useQueries({
    queries: recentJobs.map((job) => ({
      queryKey: catalogQueryKeys.syncJob(job.id),
      queryFn: () => catalogAdminService.getSyncJob(job.id),
      enabled: job.status === "completed",
      staleTime: 30_000,
    })),
  });

  const updateConfig = useMutation({
    mutationFn: ({
      provider,
      payload,
    }: {
      provider: MetadataProvider;
      payload: {
        enabled: boolean;
        frequency: SyncFrequency;
        queries: string[];
        require_review: true;
        approved: true;
      };
    }) => catalogAdminService.updateSyncConfiguration(provider, payload),
    onSuccess: async (_result, { provider }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.syncConfig() }),
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.sync() }),
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.audit() }),
      ]);
      setNotice(`${providerLabel(provider)} synchronization settings saved.`);
      setActionError(null);
    },
    onError: setActionError,
  });
  const runSync = useMutation({
    mutationFn: ({
      provider,
      queries,
    }: {
      provider: MetadataProvider;
      queries: string[];
    }) => catalogAdminService.runSync({ provider, queries }),
    onSuccess: async (result, { provider }) => {
      await queryClient.invalidateQueries({ queryKey: catalogQueryKeys.sync() });
      setNotice(
        `${providerLabel(provider)} sync job #${result.job_id} is pending. The backend will prepare candidates for review.`,
      );
      setActionError(null);
    },
    onError: setActionError,
  });
  const approveCandidate = useMutation({
    mutationFn: ({
      jobId,
      candidateIndex,
      action,
      animeId,
      fields,
    }: {
      jobId: number;
      candidateIndex: number;
      action: "insert" | "update" | "skip";
      animeId?: number;
      fields?: string[];
    }) =>
      catalogAdminService.approveSyncCandidates(jobId, {
        approved: true,
        decisions: [{
          candidate_index: candidateIndex,
          action,
          ...(animeId ? { anime_id: animeId } : {}),
          ...(fields ? { fields } : {}),
        }],
      }),
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.sync() }),
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.anime() }),
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.indexJobs() }),
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.audit() }),
      ]);
      setNotice(`Review decision submitted for sync job #${result.job_id}.`);
      setActionError(null);
    },
    onError: setActionError,
  });

  const configByProvider = useMemo(
    () => new Map(
      (configQuery.data?.providers ?? []).map((config) => [config.provider, config]),
    ),
    [configQuery.data],
  );
  const pendingReview = useMemo(() => {
    const candidates: Array<{
      job: SyncJob;
      candidate: SyncCandidate;
      candidateIndex: number;
    }> = [];
    jobQueries.forEach((query) => {
      const job = query.data;
      if (!job) return;
      job.report.candidates.forEach((candidate, candidateIndex) => {
        if (candidate.review_status === "pending_review") {
          candidates.push({ job, candidate, candidateIndex });
        }
      });
    });
    return candidates;
  }, [jobQueries]);

  const refresh = () => {
    void configQuery.refetch();
    void historyQuery.refetch();
    jobQueries.forEach((query) => void query.refetch());
  };
  const error = configQuery.error ?? historyQuery.error ??
    jobQueries.find((query) => query.isError)?.error ??
    actionError;

  const saveProvider = (provider: MetadataProvider) => {
    const draft = drafts[provider];
    const config = configByProvider.get(provider);
    if (!draft || !config) return;
    const queries = queriesFromText(draft.queriesText);
    if (queries.length < 1 || queries.length > 10 || queries.some((query) => query.length > 200)) {
      setActionError(new Error("Enter between 1 and 10 search queries, each no longer than 200 characters."));
      return;
    }
    if (draft.enabled && (!config.available || !config.storage_allowed)) {
      setActionError(new Error("The backend has not permitted this provider for synchronization."));
      return;
    }
    setActionError(null);
    setNotice("");
    updateConfig.mutate({
      provider,
      payload: {
        enabled: draft.enabled,
        frequency: draft.frequency,
        queries,
        require_review: true,
        approved: true,
      },
    });
  };

  const startProviderSync = (provider: MetadataProvider) => {
    const draft = drafts[provider];
    const config = configByProvider.get(provider);
    const queries = draft ? queriesFromText(draft.queriesText) : [];
    if (!config?.enabled || !config.available || !config.storage_allowed) {
      setActionError(new Error("Enable synchronization only after the backend reports provider availability and storage permission."));
      return;
    }
    if (queries.length === 0 || queries.length > 10) {
      setActionError(new Error("Add between 1 and 10 search queries before running synchronization."));
      return;
    }
    if (!window.confirm(
      `Run ${providerLabel(provider)} synchronization now? New and updated records will be held for administrator review.`,
    )) return;
    setActionError(null);
    setNotice("");
    runSync.mutate({ provider, queries });
  };

  const decide = (
    jobId: number,
    candidateIndex: number,
    action: "insert" | "update" | "skip",
    animeId?: number,
    fields?: UpdateField[],
  ) => {
    const phrase = action === "skip"
      ? "skip this candidate"
      : action === "insert"
        ? "add this candidate to the catalog"
        : `update anime ${animeId} with the selected metadata`;
    if (!window.confirm(`Confirm review decision: ${phrase}?`)) return;
    setActionError(null);
    setNotice("");
    approveCandidate.mutate({
      jobId,
      candidateIndex,
      action,
      animeId,
      fields,
    });
  };

  const savingProvider = updateConfig.variables?.provider;
  const runningProvider = runSync.variables?.provider;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-3xl text-sm text-[#A1A1AA]">
          Synchronization is disabled until explicitly approved. Provider runs produce review candidates; they never publish catalog updates automatically.
        </p>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-xl border border-[#30303B] px-4 py-2.5 text-sm hover:bg-white/5"
          onClick={refresh}
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
      {notice && <CatalogNotice>{notice}</CatalogNotice>}
      {error ? (
        <CatalogError error={error} onUnauthorized={onUnauthorized} onRetry={refresh} />
      ) : null}

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Provider schedules</h2>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            Daily or weekly cadence is stored by the backend. The API does not return the next scheduled run time.
          </p>
        </div>
        {configQuery.isLoading ? (
          <CatalogLoading label="Loading synchronization configuration" />
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {SYNC_PROVIDERS.map((provider) => {
              const config = configByProvider.get(provider);
              const draft = drafts[provider];
              if (!config || !draft) return null;
              const permitted = config.available && config.storage_allowed;
              const lastSync = (historyQuery.data?.items ?? [])
                .filter((job) => job.provider === provider)
                .sort((left, right) => right.created_at.localeCompare(left.created_at))[0];
              return (
                <article key={provider} className="space-y-4 rounded-2xl border border-[#24242E] bg-[#111118] p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">{providerLabel(provider)}</h3>
                      <p className="mt-1 text-xs text-[#A1A1AA]">
                        {config.available ? "Provider available" : "Provider unavailable"}
                        {" · "}
                        {config.storage_allowed ? "Storage permitted" : "Storage not permitted"}
                      </p>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                      config.enabled ? "bg-[#22C55E]/15 text-[#86EFAC]" : "bg-[#71717A]/20 text-[#D4D4D8]"
                    }`}>
                      {config.enabled ? "Enabled" : "Disabled"}
                    </span>
                  </div>

                  {!permitted && (
                    <div className="flex gap-2 rounded-lg border border-[#FBBF24]/25 bg-[#FBBF24]/10 p-3 text-xs text-[#FDE68A]">
                      <AlertCircle size={15} className="shrink-0" />
                      Enablement is unavailable until backend provider and storage permissions allow it.
                    </div>
                  )}

                  <label className="flex items-center justify-between gap-3 rounded-xl border border-[#30303B] bg-[#0C0C12] p-3">
                    <span>
                      <span className="block text-sm font-medium">Automatic synchronization</span>
                      <span className="mt-1 block text-[10px] text-[#777783]">
                        Administrator review remains required.
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[#EF233C]"
                      checked={draft.enabled}
                      disabled={!permitted}
                      onChange={(event) => {
                        setDrafts((current) => ({
                          ...current,
                          [provider]: { ...draft, enabled: event.target.checked },
                        }));
                      }}
                      aria-label={`Enable ${providerLabel(provider)} synchronization`}
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-[#B4B4BD]">Frequency</span>
                    <select
                      className={catalogInputClass}
                      value={draft.frequency}
                      onChange={(event) => {
                        setDrafts((current) => ({
                          ...current,
                          [provider]: {
                            ...draft,
                            frequency: event.target.value as SyncFrequency,
                          },
                        }));
                      }}
                    >
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                    </select>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-[#B4B4BD]">
                      Search queries (one per line, up to 10)
                    </span>
                    <textarea
                      className={`${catalogInputClass} min-h-24 resize-y`}
                      value={draft.queriesText}
                      maxLength={2200}
                      onChange={(event) => {
                        setDrafts((current) => ({
                          ...current,
                          [provider]: { ...draft, queriesText: event.target.value },
                        }));
                      }}
                      placeholder={"New anime\n2026 anime"}
                    />
                    <span className="text-[10px] text-[#777783]">
                      Each query is limited to 200 characters.
                    </span>
                  </label>

                  <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#0C0C12] p-3 text-xs">
                    <div>
                      <p className="text-[#777783]">Last sync</p>
                      <p className="mt-1 text-[#D4D4D8]">
                        {lastSync ? formatDate(lastSync.completed_at ?? lastSync.created_at) : "No history returned"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#777783]">Next scheduled run</p>
                      <p className="mt-1 text-[#D4D4D8]">Not provided by API</p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#30303B] px-4 py-3 text-xs font-semibold hover:bg-white/5 disabled:opacity-50"
                      disabled={updateConfig.isPending && savingProvider === provider}
                      onClick={() => saveProvider(provider)}
                    >
                      <Save size={15} />
                      {updateConfig.isPending && savingProvider === provider ? "Saving…" : "Save schedule"}
                    </button>
                    <button
                      type="button"
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#EF233C] px-4 py-3 text-xs font-semibold hover:bg-[#FF4757] disabled:opacity-50"
                      disabled={
                        !config.enabled ||
                        !config.available ||
                        !config.storage_allowed ||
                        (runSync.isPending && runningProvider === provider)
                      }
                      onClick={() => startProviderSync(provider)}
                    >
                      <Play size={15} />
                      {runSync.isPending && runningProvider === provider ? "Queueing…" : "Run sync now"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Pending review queue</h2>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            Candidate queue is derived from completed details for the latest 10 sync jobs.
          </p>
        </div>
        {historyQuery.isLoading ? (
          <CatalogLoading label="Loading synchronization review queue" />
        ) : pendingReview.length === 0 ? (
          <CatalogEmpty
            title="No pending candidates in recent jobs"
            description="New records remain unpublished until an administrator explicitly approves them."
          />
        ) : (
          <div className="space-y-4">
            {pendingReview.map(({ job, candidate, candidateIndex }) => (
              <ReviewCandidate
                key={`${job.id}-${candidateIndex}`}
                job={job}
                candidate={candidate}
                candidateIndex={candidateIndex}
                busy={approveCandidate.isPending && approveCandidate.variables?.jobId === job.id}
                onDecision={decide}
              />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Synchronization history</h2>
          <p className="text-xs text-[#A1A1AA]">
            Discovery and update counts are reported by the backend; pending candidates require separate review.
          </p>
        </div>
        {historyQuery.isLoading ? (
          <CatalogLoading label="Loading synchronization history" />
        ) : !historyQuery.data?.items.length ? (
          <CatalogEmpty title="No synchronization history" description="No synchronization jobs have been reported." />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-[#24242E] bg-[#111118]">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-[#24242E] text-xs uppercase text-[#A1A1AA]">
                <tr>
                  <th className="px-4 py-3">Provider</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Newly discovered</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3">Started</th>
                  <th className="px-4 py-3">Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#24242E]">
                {historyQuery.data.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">{providerLabel(item.provider)}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-[#71717A]/20 px-2 py-1 text-[10px] capitalize text-[#D4D4D8]">
                        {item.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{item.discovered_count}</td>
                    <td className="px-4 py-3 tabular-nums">{item.updated_count}</td>
                    <td className="px-4 py-3 text-xs text-[#A1A1AA]">
                      {formatDate(item.started_at ?? item.created_at)}
                    </td>
                    <td className="max-w-64 px-4 py-3 text-xs text-[#FF9AA4]">
                      <span className="line-clamp-2">{item.error || "—"}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {historyQuery.data && (
          <CatalogPagination
            page={historyQuery.data.page}
            totalPages={historyQuery.data.total_pages}
            onPageChange={setHistoryPage}
            disabled={historyQuery.isPlaceholderData}
          />
        )}
      </section>
    </section>
  );
}

function ReviewCandidate({
  job,
  candidate,
  candidateIndex,
  busy,
  onDecision,
}: {
  job: SyncJob;
  candidate: SyncCandidate;
  candidateIndex: number;
  busy: boolean;
  onDecision: (
    jobId: number,
    candidateIndex: number,
    action: "insert" | "update" | "skip",
    animeId?: number,
    fields?: UpdateField[],
  ) => void;
}) {
  const [animeId, setAnimeId] = useState("");
  const [selectedFields, setSelectedFields] = useState<UpdateField[]>([]);
  const [localError, setLocalError] = useState("");
  const matchedIds = new Set(candidate.duplicates.map((duplicate) => duplicate.anime_id));

  const update = () => {
    const id = Number(animeId);
    if (!Number.isInteger(id) || !matchedIds.has(id)) {
      setLocalError("Select one of the backend-reported duplicate anime records.");
      return;
    }
    if (selectedFields.length === 0) {
      setLocalError("Select at least one supported field to update.");
      return;
    }
    setLocalError("");
    onDecision(job.id, candidateIndex, "update", id, selectedFields);
  };

  return (
    <article className="space-y-4 rounded-2xl border border-[#FBBF24]/25 bg-[#111118] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wide text-[#777783]">
            {providerLabel(candidate.provider)} · Job #{job.id} · Candidate {candidateIndex + 1}
          </p>
          <h3 className="mt-1 text-lg font-semibold">{candidate.title}</h3>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            External ID {candidate.external_id} · Review status: {candidate.review_status}
          </p>
        </div>
        <span className="rounded-full bg-[#FBBF24]/15 px-2.5 py-1 text-[10px] font-semibold text-[#FDE68A]">
          Pending review
        </span>
      </div>
      {candidate.duplicates.length > 0 && (
        <div className="space-y-2 rounded-xl bg-[#0C0C12] p-3">
          <p className="text-xs font-semibold text-[#FDE68A]">Possible existing records</p>
          {candidate.duplicates.map((duplicate) => (
            <p key={duplicate.anime_id} className="text-xs text-[#D4D4D8]">
              {duplicate.title} · ID {duplicate.anime_id} · {duplicate.matched_on.join(", ")}
            </p>
          ))}
        </div>
      )}
      {candidate.record.synopsis && (
        <p className="line-clamp-4 text-sm leading-6 text-[#A1A1AA]">
          {candidate.record.synopsis}
        </p>
      )}
      <details className="rounded-xl border border-[#24242E] bg-[#0C0C12] p-3">
        <summary className="cursor-pointer text-xs font-semibold text-[#B4B4BD]">
          View candidate metadata
        </summary>
        <pre className="mt-3 max-h-56 overflow-auto whitespace-pre-wrap break-words text-[10px] text-[#A1A1AA]">
          {JSON.stringify(candidate.record, null, 2)}
        </pre>
      </details>

      {candidate.duplicates.length === 0 ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            className="rounded-xl bg-[#EF233C] px-4 py-2.5 text-xs font-semibold hover:bg-[#FF4757] disabled:opacity-50"
            disabled={busy}
            onClick={() => onDecision(job.id, candidateIndex, "insert")}
          >
            {busy ? "Submitting…" : "Approve and insert"}
          </button>
          <button
            type="button"
            className="rounded-xl border border-[#30303B] px-4 py-2.5 text-xs hover:bg-white/5 disabled:opacity-50"
            disabled={busy}
            onClick={() => onDecision(job.id, candidateIndex, "skip")}
          >
            Skip candidate
          </button>
        </div>
      ) : (
        <div className="space-y-3 rounded-xl border border-[#30303B] p-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#B4B4BD]">Update existing record</span>
            <select
              className={catalogInputClass}
              value={animeId}
              onChange={(event) => setAnimeId(event.target.value)}
            >
              <option value="">Select a possible match</option>
              {candidate.duplicates.map((duplicate) => (
                <option key={duplicate.anime_id} value={duplicate.anime_id}>
                  {duplicate.title} (ID {duplicate.anime_id})
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {UPDATE_FIELDS.map((field) => (
              <label key={field} className="flex items-center gap-2 text-[10px] text-[#D4D4D8]">
                <input
                  type="checkbox"
                  className="accent-[#EF233C]"
                  checked={selectedFields.includes(field)}
                  onChange={(event) => setSelectedFields((current) =>
                    event.target.checked
                      ? [...current, field]
                      : current.filter((value) => value !== field),
                  )}
                />
                {field.replaceAll("_", " ")}
              </label>
            ))}
          </div>
          {localError && <p className="text-xs text-[#FF9AA4]" role="alert">{localError}</p>}
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              className="rounded-xl bg-[#EF233C] px-4 py-2.5 text-xs font-semibold hover:bg-[#FF4757] disabled:opacity-50"
              disabled={busy}
              onClick={update}
            >
              {busy ? "Submitting…" : "Approve selected field update"}
            </button>
            <button
              type="button"
              className="rounded-xl border border-[#30303B] px-4 py-2.5 text-xs hover:bg-white/5 disabled:opacity-50"
              disabled={busy}
              onClick={() => onDecision(job.id, candidateIndex, "skip")}
            >
              Skip candidate
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
