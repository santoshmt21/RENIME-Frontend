import { AlertCircle, LoaderCircle } from "lucide-react";
import { useEffect } from "react";
import {
  getCatalogApiError,
  getCatalogApiStatus,
} from "../../services/catalogAdmin.service";

export function CatalogError({
  error,
  onUnauthorized,
  onRetry,
}: {
  error: unknown;
  onUnauthorized: () => void;
  onRetry?: () => void;
}) {
  const status = getCatalogApiStatus(error);

  useEffect(() => {
    if (status === 401) onUnauthorized();
  }, [onUnauthorized, status]);

  return (
    <div
      className="flex flex-col gap-3 rounded-xl border border-[#EF233C]/35 bg-[#EF233C]/10 p-4 sm:flex-row sm:items-center sm:justify-between"
      role="alert"
    >
      <div className="flex items-start gap-2.5 text-sm text-[#FF9AA4]">
        <AlertCircle size={18} className="mt-0.5 shrink-0" />
        <span>{getCatalogApiError(error)}</span>
      </div>
      {onRetry && status !== 401 && (
        <button
          type="button"
          className="self-start rounded-lg border border-[#EF233C]/40 px-3 py-2 text-xs font-semibold text-white hover:bg-[#EF233C]/15 sm:self-auto"
          onClick={onRetry}
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function CatalogLoading({ label = "Loading catalog data…" }: { label?: string }) {
  return (
    <div className="space-y-3" role="status" aria-label={label}>
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="h-16 animate-pulse rounded-xl border border-[#24242E] bg-[#111118]"
        />
      ))}
      <span className="sr-only">
        <LoaderCircle className="animate-spin" /> {label}
      </span>
    </div>
  );
}

export function CatalogEmpty({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[#30303B] bg-[#111118]/60 p-8 text-center">
      <p className="font-semibold text-[#F5F5F7]">{title}</p>
      <p className="mt-2 text-sm text-[#A1A1AA]">{description}</p>
    </div>
  );
}

export function CatalogPagination({
  page,
  totalPages,
  onPageChange,
  disabled = false,
}: {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}) {
  if (totalPages <= 1) return null;

  return (
    <nav className="flex items-center justify-between gap-3" aria-label="Catalog pages">
      <button
        type="button"
        className="rounded-lg border border-[#30303B] px-3 py-2 text-sm hover:bg-white/5 disabled:opacity-40"
        onClick={() => onPageChange(page - 1)}
        disabled={disabled || page <= 1}
      >
        Previous
      </button>
      <span className="text-xs tabular-nums text-[#A1A1AA]">
        Page {page} of {totalPages}
      </span>
      <button
        type="button"
        className="rounded-lg border border-[#30303B] px-3 py-2 text-sm hover:bg-white/5 disabled:opacity-40"
        onClick={() => onPageChange(page + 1)}
        disabled={disabled || page >= totalPages}
      >
        Next
      </button>
    </nav>
  );
}

export function CatalogNotice({
  children,
  variant = "success",
}: {
  children: React.ReactNode;
  variant?: "success" | "warning";
}) {
  return (
    <div
      className={`rounded-xl border p-3 text-sm ${
        variant === "success"
          ? "border-[#22C55E]/30 bg-[#22C55E]/10 text-[#86EFAC]"
          : "border-[#FBBF24]/30 bg-[#FBBF24]/10 text-[#FDE68A]"
      }`}
      role="status"
    >
      {children}
    </div>
  );
}

export const catalogInputClass =
  "w-full rounded-xl border border-[#30303B] bg-[#0C0C12] px-3 py-2.5 text-sm text-[#F5F5F7] outline-none transition focus:border-[#EF233C] focus:ring-2 focus:ring-[#EF233C]/20";
