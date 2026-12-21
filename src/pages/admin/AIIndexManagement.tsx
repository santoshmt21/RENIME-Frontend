import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Clock3, RefreshCw, RotateCcw, Sparkles } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import {
  catalogAdminService,
  catalogQueryKeys,
  type IndexJob,
  type IndexJobStatus,
} from "../../services/catalogAdmin.service";
import {
  CatalogEmpty,
  CatalogError,
  CatalogLoading,
  CatalogNotice,
  catalogInputClass,
} from "../../components/admin/CatalogUi";

const STATUSES: IndexJobStatus[] = [
  "indexed",
  "pending",
  "processing",
  "failed",
  "not_eligible",
];

const STATUS_LABELS: Record<IndexJobStatus, string> = {
  indexed: "Indexed jobs",
  pending: "Pending jobs",
  processing: "Processing jobs",
  failed: "Failed jobs",
  not_eligible: "Ineligible jobs",
};

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function statusStyle(status: IndexJobStatus) {
  const styles: Record<IndexJobStatus, string> = {
    indexed: "bg-[#22C55E]/15 text-[#86EFAC]",
    pending: "bg-[#FBBF24]/15 text-[#FDE68A]",
    processing: "bg-[#60A5FA]/15 text-[#93C5FD]",
    failed: "bg-[#EF233C]/15 text-[#FF9AA4]",
    not_eligible: "bg-[#71717A]/20 text-[#D4D4D8]",
  };
  return styles[status];
}

export function AIIndexManagement({
  onUnauthorized,
}: {
  onUnauthorized: () => void;
}) {
  const queryClient = useQueryClient();
  const [animeIdInput, setAnimeIdInput] = useState("");
  const [actionError, setActionError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");

  const countQueries = useQueries({
    queries: STATUSES.map((jobStatus) => ({
      queryKey: catalogQueryKeys.indexJobList({
        page: 1,
        page_size: 1,
        job_status: jobStatus,
      }),
      queryFn: () =>
        catalogAdminService.listIndexJobs({
          page: 1,
          page_size: 1,
          job_status: jobStatus,
        }),
    })),
  });
  const historyQuery = useQuery({
    queryKey: catalogQueryKeys.indexJobList({ page: 1, page_size: 50 }),
    queryFn: () =>
      catalogAdminService.listIndexJobs({ page: 1, page_size: 50 }),
  });
  const generationsQuery = useQuery({
    queryKey: catalogQueryKeys.generations(),
    queryFn: () => catalogAdminService.listGenerations({ page: 1, page_size: 10 }),
  });

  const invalidateIndex = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: catalogQueryKeys.indexJobs() }),
      queryClient.invalidateQueries({ queryKey: catalogQueryKeys.generations() }),
      queryClient.invalidateQueries({ queryKey: catalogQueryKeys.anime() }),
      queryClient.invalidateQueries({ queryKey: catalogQueryKeys.audit() }),
    ]);
  };

  const retryJob = useMutation({
    mutationFn: (id: number) => catalogAdminService.retryIndexJob(id),
    onSuccess: async (result) => {
      await invalidateIndex();
      setNotice(`Reindex job ${result.job_id} is pending. Completion is not confirmed yet.`);
      setActionError(null);
    },
    onError: setActionError,
  });
  const queueAnime = useMutation({
    mutationFn: (id: number) => catalogAdminService.queueReindex(id),
    onSuccess: async (result) => {
      await invalidateIndex();
      setNotice(`Anime ${result.anime_id} was queued for reindexing. Completion is not confirmed yet.`);
      setAnimeIdInput("");
      setActionError(null);
    },
    onError: setActionError,
  });

  const counts = useMemo(() => {
    const result = {} as Record<IndexJobStatus, number>;
    STATUSES.forEach((status, index) => {
      result[status] = countQueries[index]?.data?.total ?? 0;
    });
    return result;
  }, [countQueries]);
  const hasCountError = countQueries.some((query) => query.isError);
  const pageError = countQueries.find((query) => query.isError)?.error ??
    historyQuery.error ??
    generationsQuery.error ??
    actionError;

  const knownJobsTotal = STATUSES.reduce((sum, status) => sum + counts[status], 0);
  const completionPercent = knownJobsTotal
    ? Math.round((counts.indexed / knownJobsTotal) * 100)
    : 0;
  const recentIndexed = useMemo(
    () =>
      [...(historyQuery.data?.items ?? [])]
        .filter((job) => job.status === "indexed")
        .sort((left, right) =>
          (right.completed_at ?? right.updated_at).localeCompare(
            left.completed_at ?? left.updated_at,
          ),
        )
        .slice(0, 8),
    [historyQuery.data],
  );
  const failedJobs = useMemo(
    () => (historyQuery.data?.items ?? []).filter((job) => job.status === "failed"),
    [historyQuery.data],
  );

  const refresh = () => {
    countQueries.forEach((query) => void query.refetch());
    void historyQuery.refetch();
    void generationsQuery.refetch();
  };

  const handleQueue = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const id = Number(animeIdInput);
    if (!Number.isInteger(id) || id < 1) {
      setActionError(new Error("Enter a valid positive anime ID."));
      return;
    }
    if (!window.confirm(`Queue catalog anime ${id} for reindexing?`)) return;
    setActionError(null);
    setNotice("");
    queueAnime.mutate(id);
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-3xl text-sm text-[#A1A1AA]">
          Index jobs are tracked separately from catalog records. A catalog title is not considered AI-ready unless the backend confirms an indexed job.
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
      {pageError ? (
        <CatalogError
          error={pageError}
          onUnauthorized={onUnauthorized}
          onRetry={refresh}
        />
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {STATUSES.map((status, index) => {
          const Icon = status === "indexed"
            ? CheckCircle2
            : status === "failed" || status === "not_eligible"
              ? AlertTriangle
              : status === "processing"
                ? Sparkles
                : Clock3;
          return (
            <article
              key={status}
              className="rounded-2xl border border-[#24242E] bg-[#111118] p-4"
            >
              <div className="flex items-center justify-between gap-2 text-[#A1A1AA]">
                <span className="text-xs">{STATUS_LABELS[status]}</span>
                <Icon size={16} className={status === "indexed" ? "text-[#86EFAC]" : "text-[#EF233C]"} />
              </div>
              <p className="mt-3 text-2xl font-bold tabular-nums">
                {countQueries[index]?.isPending ? "…" : counts[status]}
              </p>
              <p className="mt-1 text-[10px] text-[#777783]">
                Backend-reported job count
              </p>
            </article>
          );
        })}
      </div>

      <section className="rounded-2xl border border-[#24242E] bg-[#111118] p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Reported job progress</h2>
            <p className="mt-1 text-xs text-[#A1A1AA]">
              Calculated from backend job totals; it is not a distinct-anime coverage metric.
            </p>
          </div>
          <span className="text-lg font-bold tabular-nums">{completionPercent}%</span>
        </div>
        <div
          className="mt-4 h-2 overflow-hidden rounded-full bg-[#24242E]"
          role="progressbar"
          aria-valuenow={completionPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Indexed job share"
        >
          <div
            className="h-full rounded-full bg-[#EF233C] transition-all"
            style={{ width: `${completionPercent}%` }}
          />
        </div>
        {hasCountError && (
          <p className="mt-3 text-xs text-[#FDE68A]">
            Some status totals could not be loaded. Progress may be incomplete.
          </p>
        )}
      </section>

      <form
        className="flex flex-col gap-3 rounded-2xl border border-[#24242E] bg-[#111118] p-5 sm:flex-row sm:items-end"
        onSubmit={handleQueue}
      >
        <label className="flex-1 space-y-1.5">
          <span className="text-xs font-medium text-[#B4B4BD]">
            Queue reindex for catalog anime ID
          </span>
          <input
            className={catalogInputClass}
            type="number"
            min="1"
            step="1"
            value={animeIdInput}
            onChange={(event) => setAnimeIdInput(event.target.value)}
            placeholder="Anime ID"
            required
          />
        </label>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#EF233C] px-4 py-3 text-sm font-semibold hover:bg-[#FF4757] disabled:opacity-50"
          disabled={queueAnime.isPending}
        >
          <Sparkles size={16} />
          {queueAnime.isPending ? "Queueing…" : "Queue reindex"}
        </button>
      </form>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Failed jobs</h2>
          <p className="text-xs text-[#A1A1AA]">
            Retry requests create/requeue a backend job; verify its later status here.
          </p>
        </div>
        {historyQuery.isLoading ? (
          <CatalogLoading label="Loading failed indexing jobs" />
        ) : failedJobs.length === 0 ? (
          <CatalogEmpty
            title="No failed jobs in the recent page"
            description="This reflects the latest job page, not necessarily every historical job."
          />
        ) : (
          <div className="space-y-3">
            {failedJobs.map((job) => (
              <JobCard
                key={job.id}
                job={job}
                busy={retryJob.isPending && retryJob.variables === job.id}
                onRetry={() => {
                  setActionError(null);
                  setNotice("");
                  retryJob.mutate(job.id);
                }}
              />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Recently indexed</h2>
          <p className="text-xs text-[#A1A1AA]">Only backend-confirmed indexed jobs appear here.</p>
        </div>
        {historyQuery.isLoading ? (
          <CatalogLoading label="Loading recent index history" />
        ) : recentIndexed.length === 0 ? (
          <CatalogEmpty
            title="No indexed jobs in the recent page"
            description="Newly queued and processing jobs are not shown as indexed."
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-[#24242E] bg-[#111118]">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="border-b border-[#24242E] text-xs uppercase text-[#A1A1AA]">
                <tr>
                  <th className="px-4 py-3">Anime ID</th>
                  <th className="px-4 py-3">Job ID</th>
                  <th className="px-4 py-3">Confirmed at</th>
                  <th className="px-4 py-3">Generation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#24242E]">
                {recentIndexed.map((job) => (
                  <tr key={job.id}>
                    <td className="px-4 py-3">#{job.anime_id}</td>
                    <td className="px-4 py-3">#{job.id}</td>
                    <td className="px-4 py-3 text-xs text-[#A1A1AA]">
                      {formatDate(job.completed_at)}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#A1A1AA]">
                      {job.generation_id ? `#${job.generation_id}` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Indexing job history</h2>
          <p className="text-xs text-[#A1A1AA]">Latest page returned by the backend.</p>
        </div>
        {historyQuery.isLoading ? (
          <CatalogLoading label="Loading indexing history" />
        ) : historyQuery.data?.items.length ? (
          <div className="space-y-2">
            {historyQuery.data.items.map((job) => <JobCard key={job.id} job={job} />)}
          </div>
        ) : (
          <CatalogEmpty
            title="No indexing jobs"
            description="Index job activity will appear here when returned by the backend."
          />
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Index generations</h2>
          <p className="text-xs text-[#A1A1AA]">
            Generation metadata is backend-reported; catalog presence alone does not imply membership.
          </p>
        </div>
        {generationsQuery.isLoading ? (
          <CatalogLoading label="Loading index generations" />
        ) : generationsQuery.data?.items.length ? (
          <div className="overflow-x-auto rounded-2xl border border-[#24242E] bg-[#111118]">
            <table className="w-full min-w-[550px] text-left text-sm">
              <thead className="border-b border-[#24242E] text-xs uppercase text-[#A1A1AA]">
                <tr>
                  <th className="px-4 py-3">Generation</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3">Activated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#24242E]">
                {generationsQuery.data.items.map((generation) => (
                  <tr key={generation.id}>
                    <td className="px-4 py-3">#{generation.id}</td>
                    <td className="px-4 py-3">{generation.status}</td>
                    <td className="px-4 py-3 text-xs text-[#A1A1AA]">{formatDate(generation.created_at)}</td>
                    <td className="px-4 py-3 text-xs text-[#A1A1AA]">{formatDate(generation.activated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <CatalogEmpty title="No index generations" description="The backend has not returned generation history." />
        )}
      </section>
    </section>
  );
}

function JobCard({
  job,
  busy = false,
  onRetry,
}: {
  job: IndexJob;
  busy?: boolean;
  onRetry?: () => void;
}) {
  return (
    <article className="rounded-2xl border border-[#24242E] bg-[#111118] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusStyle(job.status)}`}>
              {job.status.replace("_", " ")}
            </span>
            <span className="text-xs text-[#A1A1AA]">Anime #{job.anime_id} · Job #{job.id}</span>
          </div>
          <p className="mt-2 text-xs text-[#777783]">
            Updated {formatDate(job.updated_at)}
            {job.attempts ? ` · Attempts ${job.attempts}` : ""}
          </p>
          {job.error && (
            <details className="mt-3">
              <summary className="cursor-pointer text-xs font-medium text-[#FF9AA4]">
                View backend error
              </summary>
              <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-black/30 p-3 text-xs text-[#FF9AA4]">
                {job.error}
              </pre>
            </details>
          )}
        </div>
        {job.status === "failed" && onRetry && (
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-lg border border-[#EF233C]/35 px-3 py-2 text-xs font-semibold text-[#FF9AA4] hover:bg-[#EF233C]/10 disabled:opacity-50"
            onClick={onRetry}
            disabled={busy}
          >
            <RotateCcw size={14} /> {busy ? "Retrying…" : "Retry"}
          </button>
        )}
      </div>
    </article>
  );
}
