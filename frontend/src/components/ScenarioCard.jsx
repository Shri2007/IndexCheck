/*
 * One historical scenario rendered as a report figure: headline drawdown,
 * recovery, worst drag, a small drawdown sparkline, and an honest coverage
 * note when part of the portfolio has no history for the window.
 */

function Sparkline({ path }) {
  if (!path || path.length < 2) return null;
  const w = 132;
  const h = 36;
  const values = path.map((p) => p.drawdown_pct);
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 0);
  const range = max - min || 1;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = ((max - v) / range) * (h - 4) + 2;
    return [x, y];
  });
  const minIdx = values.indexOf(Math.min(...values));
  return (
    <svg width={w} height={h} aria-hidden="true">
      <polyline
        points={pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}
        fill="none"
        stroke="#6b6f75"
        strokeWidth="1.25"
      />
      <circle cx={pts[minIdx][0]} cy={pts[minIdx][1]} r="2.5" fill="#b3554e" />
    </svg>
  );
}

function fmtRecovery(rec) {
  if (!rec) return "n/a";
  if (!rec.recovered) return "Not within 6 yrs";
  if (rec.years < 1) return `${Math.max(1, Math.round(rec.years * 12))} months`;
  return rec.years === 1 ? "1 year" : `${rec.years} years`;
}

export default function ScenarioCard({ result }) {
  if (result.error) {
    return (
      <div className="border p-6" style={{ borderColor: "var(--line)", background: "var(--bg-raised)" }}>
        <p className="microlabel mb-2">{result.name}</p>
        <p className="text-sm" style={{ color: "var(--ink-dim)" }}>
          {result.error}
        </p>
      </div>
    );
  }

  const coveredPct = Math.round((result.covered_weight ?? 1) * 100);
  const partial = result.skipped_tickers?.length > 0;

  return (
    <div
      className="border p-6 flex flex-col gap-4"
      style={{ borderColor: "var(--line)", background: "var(--bg-raised)" }}
    >
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <p className="microlabel">{result.scenario}</p>
          <p className="font-mono-d text-xs mt-1" style={{ color: "var(--ink-faint)" }}>
            {result.window.start} to {result.window.end}
          </p>
        </div>
        <Sparkline path={result.weekly_path} />
      </div>

      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="figure text-4xl font-medium" style={{ color: "var(--red)" }}>
            {result.max_drawdown_pct.toFixed(1)}%
          </p>
          <p className="text-xs mt-1" style={{ color: "var(--ink-dim)" }}>
            max drawdown, trough {result.trough_date}
          </p>
        </div>
        <div className="text-right">
          <p className="figure text-lg" style={{ color: "var(--ink)" }}>
            {fmtRecovery(result.recovery)}
          </p>
          <p className="text-xs mt-1" style={{ color: "var(--ink-dim)" }}>
            to breakeven
          </p>
        </div>
      </div>

      <div className="text-sm flex flex-wrap gap-x-6 gap-y-1" style={{ color: "var(--ink-dim)" }}>
        {result.worst_holding && (
          <span>
            Biggest drag:{" "}
            <span className="figure" style={{ color: "var(--ink)" }}>
              {result.worst_holding.ticker}
            </span>{" "}
            ({(result.worst_holding.total_return * 100).toFixed(0)}%)
          </span>
        )}
      </div>

      {partial && (
        <p
          className="text-xs border-t pt-3"
          style={{ color: "#a8843f", borderColor: "var(--line-soft)" }}
        >
          Covers {coveredPct}% of your portfolio. {result.skipped_tickers.join(", ")}{" "}
          {result.skipped_tickers.length === 1 ? "has" : "have"} no price history for this period.
        </p>
      )}
    </div>
  );
}
