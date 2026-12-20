interface ContributionChartProps {
  values: Array<{ label: string; value: number }>;
}

export function ContributionChart({ values }: ContributionChartProps) {
  return (
    <section className="panel contribution-panel">
      <div className="panel__heading">
        <div>
          <p className="eyebrow">What shapes a match</p>
          <h2>Signal contribution</h2>
        </div>
      </div>
      {values.length ? values.map((item) => (
        <div className="contribution-row" key={item.label}>
          <div className="contribution-row__label">
            <span>{item.label}</span>
            <strong>{Math.round(item.value * 100)}%</strong>
          </div>
          <div className="contribution-row__track">
            <span style={{ width: `${Math.min(item.value * 100, 100)}%` }} />
          </div>
        </div>
      )) : (
        <p className="muted-copy">Weights are not published for this model.</p>
      )}
    </section>
  );
}
