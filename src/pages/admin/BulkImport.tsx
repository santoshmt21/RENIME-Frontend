import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileJson2, FileText, UploadCloud } from "lucide-react";
import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import {
  catalogAdminService,
  catalogQueryKeys,
  getCatalogApiError,
  getCatalogApiStatus,
  type BulkApplyMode,
  type BulkImportPreview,
  type BulkImportReport,
  type BulkPreviewRow,
} from "../../services/catalogAdmin.service";
import {
  CatalogEmpty,
  CatalogError,
  CatalogLoading,
  CatalogNotice,
  CatalogPagination,
  catalogInputClass,
} from "../../components/admin/CatalogUi";

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const HISTORY_PAGE_SIZE = 10;

function formatBytes(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

function rowStyle(status: BulkPreviewRow["status"]) {
  if (status === "valid") return "text-[#86EFAC]";
  if (status === "duplicate") return "text-[#FDE68A]";
  return "text-[#FF9AA4]";
}

export function BulkImport({ onUnauthorized }: { onUnauthorized: () => void }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [fileContent, setFileContent] = useState("");
  const [format, setFormat] = useState<"csv" | "json" | null>(null);
  const [fileError, setFileError] = useState("");
  const [preview, setPreview] = useState<BulkImportPreview | null>(null);
  const [mode, setMode] = useState<BulkApplyMode>("insert");
  const [approveOverwrites, setApproveOverwrites] = useState(false);
  const [report, setReport] = useState<BulkImportReport | null>(null);
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState("");

  const historyQuery = useQuery({
    queryKey: catalogQueryKeys.importHistory(page, HISTORY_PAGE_SIZE),
    queryFn: () =>
      catalogAdminService.listImportHistory({
        page,
        page_size: HISTORY_PAGE_SIZE,
      }),
  });

  const previewMutation = useMutation({
    mutationFn: () => {
      if (!file || !fileContent || !format) {
        throw new Error("Choose a supported non-empty CSV or JSON file first.");
      }
      return catalogAdminService.previewImport(fileContent, format, file.name);
    },
    onSuccess: (result) => {
      setPreview(result);
      setReport(null);
      setNotice("");
      setFileError("");
      setMode("insert");
      setApproveOverwrites(false);
    },
  });
  const applyMutation = useMutation({
    mutationFn: (jobId: number) =>
      catalogAdminService.applyImport(jobId, {
        mode,
        approved: true,
        approve_overwrites: approveOverwrites,
      }),
    onSuccess: async (result) => {
      setReport(result);
      setNotice("Bulk import completed; use the backend report below for per-row outcomes.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.imports() }),
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.anime() }),
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.indexJobs() }),
        queryClient.invalidateQueries({ queryKey: catalogQueryKeys.audit() }),
      ]);
      void historyQuery.refetch();
    },
  });

  const previewError = previewMutation.error;
  const applyError = applyMutation.error;
  const historyError = historyQuery.error;

  const acceptFile = async (selected: File | undefined) => {
    setFileError("");
    setFile(null);
    setFormat(null);
    setFileContent("");
    setPreview(null);
    setReport(null);
    setNotice("");
    if (!selected) return;
    const extension = selected.name.split(".").pop()?.toLowerCase();
    if (extension !== "csv" && extension !== "json") {
      setFileError("Only .csv and .json files are supported.");
      return;
    }
    if (selected.size > MAX_FILE_BYTES) {
      setFileError(`File exceeds the 5 MiB limit (${formatBytes(selected.size)}).`);
      return;
    }
    if (selected.size === 0) {
      setFileError("The selected file is empty.");
      return;
    }
    try {
      const contents = await selected.text();
      if (!contents.trim()) throw new Error("The selected file contains no data.");
      const detectedFormat = extension as "csv" | "json";
      if (detectedFormat === "json") {
        try {
          JSON.parse(contents);
        } catch {
          throw new Error("The JSON file is not valid JSON.");
        }
      }
      setFile(selected);
      setFileContent(contents);
      setFormat(detectedFormat);
    } catch (error) {
      setFile(null);
      setFormat(null);
      setFileError(getCatalogApiError(error));
    }
  };

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    void acceptFile(event.target.files?.[0]);
    event.target.value = "";
  };
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    void acceptFile(event.dataTransfer.files[0]);
  };

  const downloadTemplate = async (templateFormat: "csv" | "json") => {
    try {
      const blob = await catalogAdminService.getImportTemplate(templateFormat);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `renime-anime-template.${templateFormat}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (error) {
      if (getCatalogApiStatus(error) === 401) onUnauthorized();
      setFileError(getCatalogApiError(error));
    }
  };

  const confirmApply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!preview) return;
    if (mode === "approved_update" && !approveOverwrites) {
      setFileError("Confirm that existing catalog values may be overwritten before using update mode.");
      return;
    }
    const action = mode === "approved_update"
      ? "update approved existing records"
      : mode === "skip"
        ? "insert valid new records and skip duplicates"
        : "insert valid new records";
    if (!window.confirm(`Apply import job ${preview.job_id} to ${action}? This will write catalog data.`)) {
      return;
    }
    setFileError("");
    setNotice("");
    applyMutation.mutate(preview.job_id);
  };

  const error = previewError ?? applyError ?? historyError;

  return (
    <section className="space-y-5">
      <p className="text-sm text-[#A1A1AA]">
        Preview is non-destructive. Catalog writes happen only after the backend validates the file and you confirm an apply mode.
      </p>
      {notice && <CatalogNotice>{notice}</CatalogNotice>}
      {error ? (
        <CatalogError
          error={error}
          onUnauthorized={onUnauthorized}
          onRetry={
            applyError && !previewError && !historyError
              ? undefined
              : () => {
                  if (previewError) previewMutation.mutate();
                  if (historyError) void historyQuery.refetch();
                }
          }
          />
      ) : null}
      {applyError && (
          <p className="rounded-xl border border-[#FBBF24]/30 bg-[#FBBF24]/10 p-3 text-sm text-[#FDE68A]">
            The apply response was not confirmed. Check import history before attempting the same write again.
          </p>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(280px,0.9fr)]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-[#24242E] bg-[#111118] p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Bulk import file</h2>
                <p className="mt-1 text-xs text-[#A1A1AA]">
                  CSV or JSON · maximum 5 MiB
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="inline-flex items-center gap-2 rounded-lg border border-[#30303B] px-3 py-2 text-xs hover:bg-white/5"
                  onClick={() => void downloadTemplate("csv")}
                >
                  <Download size={14} /> CSV template
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-2 rounded-lg border border-[#30303B] px-3 py-2 text-xs hover:bg-white/5"
                  onClick={() => void downloadTemplate("json")}
                >
                  <Download size={14} /> JSON template
                </button>
              </div>
            </div>
            <div
              className="mt-5 grid min-h-44 cursor-pointer place-items-center rounded-xl border border-dashed border-[#454550] bg-[#0C0C12] p-5 text-center transition hover:border-[#EF233C]/60"
              onClick={() => fileInput.current?.click()}
              onDragOver={(event) => event.preventDefault()}
              onDrop={onDrop}
              role="button"
              tabIndex={0}
              aria-label="Choose or drop a CSV or JSON file"
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  fileInput.current?.click();
                }
              }}
            >
              <div>
                <UploadCloud className="mx-auto text-[#EF233C]" size={28} />
                <p className="mt-3 text-sm font-semibold">
                  {file ? file.name : "Drop a CSV or JSON file here"}
                </p>
                <p className="mt-1 text-xs text-[#A1A1AA]">
                  {file
                    ? `${format?.toUpperCase()} · ${formatBytes(file.size)}`
                    : "or click to browse (maximum 5 MiB)"}
                </p>
              </div>
            </div>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,.json,application/json,text/csv"
              className="sr-only"
              onChange={onFileChange}
            />
            {fileError && (
              <p className="mt-3 text-sm text-[#FF9AA4]" role="alert">{fileError}</p>
            )}
            <button
              type="button"
              className="mt-4 w-full rounded-xl bg-[#EF233C] px-4 py-3 text-sm font-semibold hover:bg-[#FF4757] disabled:opacity-50"
              disabled={!file || previewMutation.isPending}
              onClick={() => previewMutation.mutate()}
            >
              {previewMutation.isPending ? "Validating with backend…" : "Preview import"}
            </button>
          </section>

          {preview && (
            <section className="space-y-4 rounded-2xl border border-[#24242E] bg-[#111118] p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">Import preview</h2>
                  <p className="mt-1 text-xs text-[#A1A1AA]">
                    Backend job #{preview.job_id} · {preview.status}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Count label="Rows" value={preview.total_records} />
                  <Count label="Valid" value={preview.valid_records} />
                  <Count label="Duplicates" value={preview.duplicate_records} />
                  <Count label="Invalid" value={preview.invalid_records} />
                </div>
              </div>

              {preview.records.length ? (
                <div className="max-h-[440px] space-y-2 overflow-auto">
                  {preview.records.map((row) => (
                    <article
                      key={row.record_number}
                      className="rounded-xl border border-[#24242E] bg-[#0C0C12] p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold">
                          Row {row.record_number}
                        </p>
                        <span className={`text-xs font-semibold capitalize ${rowStyle(row.status)}`}>
                          {row.status}
                        </span>
                      </div>
                      {row.errors.length > 0 && (
                        <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-[#FF9AA4]">
                          {row.errors.map((item, index) => (
                            <li key={`${item.field}-${index}`}>
                              {item.field ? `${item.field}: ` : ""}{item.message}
                            </li>
                          ))}
                        </ul>
                      )}
                      {row.duplicates.length > 0 && (
                        <div className="mt-2 space-y-1 text-xs text-[#FDE68A]">
                          {row.duplicates.map((duplicate) => (
                            <p key={duplicate.id}>
                              Possible match: {duplicate.title} (ID {duplicate.id}) · {duplicate.matched_on.join(", ")}
                            </p>
                          ))}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <CatalogEmpty
                  title="No row details returned"
                  description="The backend provided summary counts but no per-row preview."
                />
              )}

              <form className="space-y-4 border-t border-[#24242E] pt-4" onSubmit={confirmApply}>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#B4B4BD]">Apply mode</span>
                  <select
                    className={catalogInputClass}
                    value={mode}
                    onChange={(event) => {
                      setMode(event.target.value as BulkApplyMode);
                      setFileError("");
                    }}
                  >
                    <option value="insert">Insert valid new records</option>
                    <option value="skip">Insert and skip duplicates</option>
                    <option value="approved_update">Insert and update approved duplicates</option>
                  </select>
                </label>
                {mode === "approved_update" && (
                  <label className="flex items-start gap-2 text-sm text-[#FDE68A]">
                    <input
                      type="checkbox"
                      className="mt-1 accent-[#EF233C]"
                      checked={approveOverwrites}
                      onChange={(event) => setApproveOverwrites(event.target.checked)}
                    />
                    I understand that update mode may overwrite existing catalog fields.
                  </label>
                )}
                {fileError && (
                  <p className="text-sm text-[#FF9AA4]" role="alert">{fileError}</p>
                )}
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#EF233C] px-4 py-3 text-sm font-semibold hover:bg-[#FF4757] disabled:opacity-50"
                  disabled={
                    applyMutation.isPending ||
                    (mode === "approved_update" && !approveOverwrites)
                  }
                >
                  {applyMutation.isPending ? "Applying import…" : "Confirm and apply"}
                </button>
              </form>
            </section>
          )}

          {report && <ImportReport report={report} />}
        </div>

        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Import history</h2>
            <p className="mt-1 text-xs text-[#A1A1AA]">Backend-reported import jobs.</p>
          </div>
          {historyQuery.isLoading ? (
            <CatalogLoading label="Loading import history" />
          ) : !historyQuery.data?.items.length ? (
            <CatalogEmpty
              title="No import history"
              description="Completed or pending import jobs will appear when returned by the backend."
            />
          ) : (
            <div className="space-y-3">
              {historyQuery.data.items.map((entry) => (
                <article key={entry.id} className="rounded-2xl border border-[#24242E] bg-[#111118] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      {entry.source_format === "json"
                        ? <FileJson2 size={16} className="text-[#EF233C]" />
                        : <FileText size={16} className="text-[#EF233C]" />}
                      <div>
                        <p className="max-w-48 truncate text-sm font-semibold">
                          {entry.source_name || `Import #${entry.id}`}
                        </p>
                        <p className="mt-1 text-[10px] uppercase text-[#777783]">
                          {entry.source_format} · {entry.status}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] text-[#A1A1AA]">
                      {new Date(entry.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-[#A1A1AA]">
                    <span>Rows: {entry.total_records}</span>
                    <span>Inserted: {entry.inserted_records}</span>
                    <span>Updated: {entry.updated_records}</span>
                    <span>Skipped: {entry.skipped_records}</span>
                    <span>Failed: {entry.failed_records}</span>
                  </div>
                </article>
              ))}
              <CatalogPagination
                page={historyQuery.data.page}
                totalPages={historyQuery.data.total_pages}
                onPageChange={setPage}
                disabled={historyQuery.isPlaceholderData}
              />
            </div>
          )}
        </section>
      </div>
    </section>
  );
}

function Count({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-[#0C0C12] px-2.5 py-2 text-center">
      <p className="text-base font-bold tabular-nums">{value}</p>
      <p className="text-[9px] text-[#777783]">{label}</p>
    </div>
  );
}

function ImportReport({ report }: { report: BulkImportReport }) {
  return (
    <section className="space-y-4 rounded-2xl border border-[#22C55E]/25 bg-[#111118] p-5">
      <div>
        <h2 className="text-lg font-semibold">Backend import report</h2>
        <p className="mt-1 text-xs text-[#A1A1AA]">
          Job #{report.job_id} · {report.status}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Count label="Inserted" value={report.inserted} />
        <Count label="Updated" value={report.updated} />
        <Count label="Skipped" value={report.skipped} />
        <Count label="Failed" value={report.failed} />
      </div>
      {report.records.length > 0 && (
        <div className="max-h-64 space-y-2 overflow-auto">
          {report.records.map((row) => (
            <div key={row.record_number} className="rounded-lg bg-[#0C0C12] p-3 text-xs">
              <p className="font-semibold">
                Row {row.record_number} · {row.status}
                {row.anime_id ? ` · Anime ${row.anime_id}` : ""}
              </p>
              {row.errors.map((error, index) => (
                <p key={index} className="mt-1 text-[#FF9AA4]">
                  {error.field ? `${error.field}: ` : ""}{error.message}
                </p>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
