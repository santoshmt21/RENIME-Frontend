import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { EvaluationResult } from "../../types";

interface ModelComparisonProps {
  results: EvaluationResult[];
}

export function ModelComparison({ results }: ModelComparisonProps) {
  const data = results
    .filter((item) => item.ndcg != null)
    .map((item) => ({
      name: item.model.length > 18
        ? `${item.model.slice(0, 16)}…`
        : item.model,
      NDCG: Number(item.ndcg),
    }));

  return (
    <section className="panel analytics-chart">
      <div className="panel__heading">
        <div>
          <p className="eyebrow">Ranking quality</p>
          <h2>Model comparison</h2>
        </div>
        <span className="chart-legend"><i /> NDCG @ 10</span>
      </div>
      {data.length ? (
        <div className="analytics-chart__canvas">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 12, bottom: 24, left: -18 }}>
              <CartesianGrid stroke="#272a35" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: "#85899a", fontSize: 11 }} angle={-15} textAnchor="end" />
              <YAxis tick={{ fill: "#85899a", fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  background: "#151720",
                  border: "1px solid #303341",
                  borderRadius: 12,
                  color: "#f6f7fb",
                }}
              />
              <Bar dataKey="NDCG" fill="#ad91ff" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="empty-state">Evaluation metrics are not available.</div>
      )}
    </section>
  );
}
