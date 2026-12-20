import { LoaderCircle } from "lucide-react";

interface LoaderProps {
  label?: string;
  compact?: boolean;
}

export function Loader({ label = "Loading", compact = false }: LoaderProps) {
  return (
    <div className={`loader ${compact ? "loader--compact" : ""}`} role="status">
      <LoaderCircle className="loader__icon" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
