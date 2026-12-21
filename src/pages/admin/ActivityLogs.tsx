import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  catalogAdminService,
  catalogQueryKeys,
  type AuditLog,
} from "../../services/catalogAdmin.service";
import {
  CatalogEmpty,
  CatalogError,
  CatalogLoading,
  CatalogPagination,
  catalogInputClass,
} from "../../components/admin/CatalogUi";

const PAGE_SIZE = 25;

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function ActivityLogs({
  onUnauthorized,
}: {
  onUnauthorized: () => void;
}) {
  const [page, setPage] = useState(1);
  const [animeIdInput, setAnimeIdInput] = useState("");
  const [filterAnimeId, setFilterAnimeId] = useState<number | undefined>();
  const [filterError, setFilterError] = useState("");
  const auditQuery = useQuery({
    queryKey: catalogQueryKeys.auditList(page, PAGE_SIZE, filterAnimeId),
    queryFn: () =>
      catalogAdminService.listAuditLogs({
        page,
        page_size: PAGE_SIZE,
        ...(filterAnimeId ? { anime_id: filterAnimeId } : {}),
      }),
  });

  const applyFilter = () => {
    const trimmed = animeIdInput.trim();
    setFilterError("");
    if (!trimmed) {
      setFilterAnimeId(undefined);
      setPage(1);
      return;
    }
    const value = Number(trimmed);
    if (!Number.isInteger(value) || value < 1) {
      setFilterError("Enter a positive whole anime ID.");
      return;
    }
    setFilterAnimeId(value);
    setPage(1);
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <p className="max-w-2xl text-sm text-[#A1A1AA]">
          Administrative actions returned by the backend audit log. Entries are read-only.
        </p>
        <div className="flex gap-2">
          <label>
            <span className="sr-only">Filter audit logs by anime ID</span>
            <input
              className={catalogInputClass}
              type="number"
              min="1"
              step="1"
              value={animeIdInput}
              onChange={(event) => setAnimeIdInput(event.target.value)}
              placeholder="Anime ID"
            />
          </label>
          <button
            type="button"
            className="shrink-0 rounded-xl bg-[#EF233C] px-4 py-2.5 text-sm font-semibold hover:bg-[#FF4757]"
            onClick={applyFilter}
          >
            Filter
          </button>
        </div>
      </div>
      {filterError && (
        <p className="text-sm text-[#FF9AA4]" role="alert">{filterError}</p>
      )}

      {auditQuery.isError ? (
        <CatalogError
          error={auditQuery.error}
          onUnauthorized={onUnauthorized}
          onRetry={() => void auditQuery.refetch()}
        />
      ) : auditQuery.isLoading ? (
        <CatalogLoading label="Loading administrative activity" />
      ) : auditQuery.data?.items.length === 0 ? (
        <CatalogEmpty
          title="No activity records"
          description="Try clearing the anime ID filter or check again after an administrative action."
        />
      ) : (
        <>
          <div className="space-y-3">
            {auditQuery.data?.items.map((entry) => (
              <AuditCard key={entry.id} entry={entry} />
            ))}
          </div>
          {auditQuery.data && (
            <CatalogPagination
              page={auditQuery.data.page}
              totalPages={auditQuery.data.total_pages}
              onPageChange={setPage}
              disabled={auditQuery.isPlaceholderData}
            />
          )}
        </>
      )}
    </section>
  );
}

function AuditCard({ entry }: { entry: AuditLog }) {
  return (
    <article className="rounded-2xl border border-[#24242E] bg-[#111118] p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-[#F5F5F7]">{entry.action.replaceAll("_", " ")}</p>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            {entry.entity_type}
            {entry.entity_id !== null ? ` #${entry.entity_id}` : ""}
            {" · "}
            Actor {entry.actor_id ?? "system"}
          </p>
        </div>
        <time className="text-xs text-[#777783]" dateTime={entry.created_at}>
          {formatDate(entry.created_at)}
        </time>
      </div>
      <details className="mt-3 rounded-xl bg-[#0C0C12] p-3">
        <summary className="cursor-pointer text-xs font-medium text-[#B4B4BD]">
          View event details
        </summary>
        <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap break-words text-[11px] text-[#A1A1AA]">
          {JSON.stringify(entry.details, null, 2)}
        </pre>
      </details>
    </article>
  );
}
