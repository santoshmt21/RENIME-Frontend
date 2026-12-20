import type { ReactNode } from "react";

interface MetricsCardProps {
  label: string;
  value: string;
  detail?: string;
  icon: ReactNode;
}

export function MetricsCard({ label, value, detail, icon }: MetricsCardProps) {
  return (
    <article className="metric-card">
      <div className="metric-card__top">
        <span>{label}</span>
        <span className="metric-card__icon">{icon}</span>
      </div>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </article>
  );
}
