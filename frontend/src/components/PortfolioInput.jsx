import { useState } from "react";

/*
 * Row-based portfolio entry: one box per holding (ticker + weight), with an
 * add button for more rows. Weights are relative; the backend normalizes.
 */

const MAX_ROWS = 30;
const TICKER_RE = /^[A-Za-z0-9.\-^=$]{1,10}$/;

const DEFAULT_ROWS = [
  { ticker: "AAPL", weight: "40" },
  { ticker: "MSFT", weight: "30" },
  { ticker: "SPY", weight: "20" },
  { ticker: "CASH", weight: "10" },
];

export default function PortfolioInput({ onRun, running }) {
  const [rows, setRows] = useState(DEFAULT_ROWS);
  const [error, setError] = useState(null);

  const update = (i, field, value) => {
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [field]: value } : r)));
  };

  const addRow = () => {
    if (rows.length < MAX_ROWS) setRows((rs) => [...rs, { ticker: "", weight: "" }]);
  };

  const removeRow = (i) => {
    setRows((rs) => (rs.length > 1 ? rs.filter((_, j) => j !== i) : rs));
  };

  const total = rows.reduce((sum, r) => {
    const w = parseFloat(r.weight);
    return Number.isFinite(w) && w > 0 ? sum + w : sum;
  }, 0);

  const submit = (e) => {
    e.preventDefault();
    const filled = rows.filter((r) => r.ticker.trim() !== "" || r.weight.trim() !== "");
    if (!filled.length) {
      setError("Add at least one holding, for example AAPL with a weight of 50.");
      return;
    }
    const holdings = [];
    for (const r of filled) {
      const ticker = r.ticker.trim().toUpperCase();
      const weight = parseFloat(r.weight);
      if (!TICKER_RE.test(ticker)) {
        setError(`"${r.ticker || "(blank)"}" doesn't look like a ticker symbol.`);
        return;
      }
      if (!Number.isFinite(weight) || weight <= 0) {
        setError(`${ticker} needs a weight above zero.`);
        return;
      }
      holdings.push({ ticker, weight });
    }
    setError(null);
    onRun(holdings);
  };

  return (
    <form onSubmit={submit}>
      <div className="flex items-baseline justify-between mb-3">
        <span className="microlabel">Your holdings</span>
        <span
          className="figure text-xs"
          style={{ color: "var(--ink-faint)" }}
          aria-live="polite"
        >
          {total > 0 ? `Total ${+total.toFixed(2)}%` : ""}
        </span>
      </div>

      <div className="flex flex-col gap-2">
        {rows.map((row, i) => (
          <div key={i} className="flex gap-2 items-center">
            <input
              className="input-field"
              style={{ maxWidth: 180, textTransform: "uppercase" }}
              value={row.ticker}
              onChange={(e) => update(i, "ticker", e.target.value)}
              placeholder="TICKER"
              aria-label={`Holding ${i + 1} ticker`}
              autoComplete="off"
              spellCheck="false"
            />
            <div className="relative" style={{ maxWidth: 130 }}>
              <input
                className="input-field"
                style={{ paddingRight: 34, textAlign: "right" }}
                value={row.weight}
                onChange={(e) =>
                  update(i, "weight", e.target.value.replace(/[^0-9.]/g, ""))
                }
                placeholder="0"
                inputMode="decimal"
                aria-label={`Holding ${i + 1} weight`}
                autoComplete="off"
              />
              <span
                className="absolute right-4 top-1/2 -translate-y-1/2 text-sm pointer-events-none"
                style={{ color: "var(--ink-faint)" }}
              >
                %
              </span>
            </div>
            <button
              type="button"
              onClick={() => removeRow(i)}
              disabled={rows.length === 1}
              aria-label={`Remove holding ${i + 1}`}
              className="btn-ghost"
              style={{
                padding: "10px 14px",
                opacity: rows.length === 1 ? 0.3 : 1,
              }}
            >
              ×
            </button>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-3 mt-4">
        <button
          type="button"
          onClick={addRow}
          className="btn-ghost"
          disabled={rows.length >= MAX_ROWS}
        >
          + Add holding
        </button>
        <button className="btn-primary" disabled={running} type="submit">
          {running ? "Running…" : "Run the stress test"}
        </button>
      </div>

      <p className="mt-3 text-sm" style={{ color: error ? "var(--red)" : "var(--ink-faint)" }}>
        {error ??
          "Weights don't need to hit exactly 100. They're relative, and nothing you enter is stored."}
      </p>
    </form>
  );
}
