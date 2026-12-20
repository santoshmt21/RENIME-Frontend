import { useQuery } from "@tanstack/react-query";
import { Activity, Award, Layers3, Users } from "lucide-react";
import { ContributionChart } from "../components/analytics/ContributionChart";
import { MetricsCard } from "../components/analytics/MetricsCard";
import { ModelComparison } from "../components/analytics/ModelComparison";
import { Loader } from "../components/common/Loader";
import { api } from "../services/api";
import type { EvaluationResponse } from "../types";
import { getErrorMessage } from "../services/api";

export function Analytics() {
  const query = useQuery({
    queryKey: ["evaluation"],
    queryFn: async () => {
      const { data } = await api.get<EvaluationResponse>("/evaluation");
      return data;
    },
  });

  if (query.isLoading) return <Loader label="Loading model evaluation" />;

  if (query.error || !query.data) {
    return (
      <div className="page-stack">
        <header className="page-heading">
          <div><p className="eyebrow">BEHIND THE RECOMMENDATIONS</p><h1>Model analytics</h1></div>
        </header>
        <div className="notice notice--error">{query.error ? getErrorMessage(query.error) : "Evaluation data is unavailable."}</div>
      </div>
    );
  }

  const data = query.data;
  const top = [...data.results].sort((a, b) => (b.ndcg ?? 0) - (a.ndcg ?? 0))[0];
  const weights = top?.weights
    ? Object.entries(top.weights).map(([label, value]) => ({ label, value }))
    : [];

  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">TRANSPARENT BY DESIGN</p>
          <h1>Model analytics</h1>
          <p>{data.evaluation_type} · Top {data.top_k} results</p>
        </div>
        <span className="page-heading__icon"><Activity /></span>
      </header>
      <div className="metrics-grid">
        <MetricsCard label="Evaluated users" value={data.test_users.toLocaleString()} icon={<Users size={17} />} detail="Held-out user set" />
        <MetricsCard label="Selected model" value={data.selected_model} icon={<Award size={17} />} detail="Current production ranking" />
        <MetricsCard label="NDCG improvement" value={`${data.ndcg_improvement_percent.toFixed(1)}%`} icon={<Activity size={17} />} detail="Against popularity baseline" />
        <MetricsCard label="Models compared" value={String(data.results.length)} icon={<Layers3 size={17} />} detail="Offline evaluation" />
      </div>
      <div className="analytics-grid">
        <ModelComparison results={data.results} />
        <ContributionChart values={weights} />
      </div>
      <section className="panel model-table">
        <div className="panel__heading">
          <div><p className="eyebrow">HELD-OUT EVALUATION</p><h2>All models</h2></div>
        </div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Model</th><th>NDCG</th><th>Precision</th><th>Recall</th><th>Hit rate</th></tr></thead>
            <tbody>
              {data.results.map((item) => (
                <tr key={item.model}>
                  <td>{item.model}</td>
                  <td>{item.ndcg?.toFixed(3) ?? "—"}</td>
                  <td>{item.precision?.toFixed(3) ?? "—"}</td>
                  <td>{item.recall?.toFixed(3) ?? "—"}</td>
                  <td>{item.hit_rate?.toFixed(3) ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
