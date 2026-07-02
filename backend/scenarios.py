"""Historical crisis scenario engine.

Replays a portfolio through real historical market crashes using adjusted
close prices from yfinance, and reports drawdown, the worst-performing
holding, and a recovery-to-breakeven estimate.
"""

from __future__ import annotations

import pandas as pd

from data import fetch_prices, validate_ticker

# Crisis windows. The recovery estimate looks past the end date, so we fetch
# extra trailing data when we can.
SCENARIOS: dict[str, tuple[str, str]] = {
    "2008 Financial Crisis": ("2008-09-01", "2009-03-31"),
    "2020 COVID Crash": ("2020-02-15", "2020-04-30"),
    "2022 Rate Hike Selloff": ("2022-01-01", "2022-12-31"),
    "2000 Dot-Com Bust": ("2000-03-01", "2002-10-31"),
}

# How far past a scenario's end date to look for a recovery to breakeven.
_RECOVERY_LOOKAHEAD_YEARS = 6


def normalize_weights(portfolio: list[dict]) -> dict[str, float]:
    """Normalize holdings to weights summing to 1.0, keyed by validated ticker.

    Combines duplicate tickers by summing their weights.
    """
    weights: dict[str, float] = {}
    total = 0.0
    for h in portfolio:
        ticker = validate_ticker(h["ticker"])
        w = float(h["weight"])
        weights[ticker] = weights.get(ticker, 0.0) + w
        total += w
    if total <= 0:
        raise ValueError("Portfolio weights must sum to a positive number.")
    return {t: w / total for t, w in weights.items()}


def _portfolio_value_series(
    prices: pd.DataFrame, weights: dict[str, float]
) -> tuple[pd.Series, list[str]]:
    """Build a normalized portfolio value series (starts at 1.0).

    Returns (value_series, used_tickers). A holding whose history does not cover
    the start of the window is EXCLUDED rather than allowed to silently truncate
    the whole series (e.g. a 2025-IPO ticker must not lop a 2020 window down to
    its own start date). Excluded holdings are reported back via used_tickers so
    callers can tell the user, and the remaining weights are renormalized.
    """
    available = [t for t in weights if t in prices.columns]
    if not available:
        raise ValueError("None of the holdings have price data for this window.")

    window_start = prices.index.min()
    # A holding "covers the start" if its first real price is within the first
    # few trading days of the window.
    cutoff_pos = min(3, len(prices.index) - 1)
    start_cutoff = prices.index[cutoff_pos]

    used = []
    for t in available:
        s = prices[t].dropna()
        if not s.empty and s.index.min() <= start_cutoff:
            used.append(t)
    if not used:
        raise ValueError("No holdings have price history covering this window.")

    sub = prices[used].dropna()
    if sub.empty:
        raise ValueError("No overlapping trading days for these holdings.")

    # Renormalize across the holdings we actually used.
    w_total = sum(weights[t] for t in used)
    norm = {t: weights[t] / w_total for t in used}

    # Each holding normalized to 1.0 at the first day, then weighted.
    normalized = sub / sub.iloc[0]
    value = sum(normalized[t] * norm[t] for t in used)
    return value, used


def _max_drawdown(value: pd.Series) -> tuple[float, pd.Timestamp, pd.Timestamp]:
    """Return (max_drawdown_fraction, peak_date, trough_date).

    Drawdown is negative (e.g. -0.43 for a 43% fall).
    """
    running_peak = value.cummax()
    drawdown = value / running_peak - 1.0
    trough_date = drawdown.idxmin()
    max_dd = float(drawdown.loc[trough_date])
    peak_date = value.loc[:trough_date].idxmax()
    return max_dd, peak_date, trough_date


def _recovery_estimate(
    weights: dict[str, float], start: str, peak_date: pd.Timestamp, peak_value: float
) -> dict | None:
    """Look past the scenario for the first date the portfolio regains its peak."""
    look_end = (peak_date + pd.DateOffset(years=_RECOVERY_LOOKAHEAD_YEARS)).strftime(
        "%Y-%m-%d"
    )
    future = fetch_prices(list(weights), start=start, end=look_end)
    try:
        value, _ = _portfolio_value_series(future, weights)
    except ValueError:
        return None

    # Rescale so the value at peak_date equals peak_value (== running peak).
    if peak_date not in value.index:
        nearest = value.index[value.index.get_indexer([peak_date], method="nearest")[0]]
        peak_level = value.loc[nearest]
    else:
        peak_level = value.loc[peak_date]

    after = value.loc[value.index > peak_date]
    recovered = after[after >= peak_level]
    if recovered.empty:
        return {"recovered": False, "date": None, "days": None, "years": None}

    rec_date = recovered.index[0]
    days = (rec_date - peak_date).days
    return {
        "recovered": True,
        "date": rec_date.strftime("%Y-%m-%d"),
        "days": days,
        "years": round(days / 365.25, 1),
    }


def _per_holding_stats(prices: pd.DataFrame, weights: dict[str, float]) -> list[dict]:
    """Per-holding total return and max drawdown over the window."""
    stats = []
    for t, w in weights.items():
        if t not in prices.columns:
            stats.append({"ticker": t, "weight": round(w, 4), "covered": False})
            continue
        s = prices[t].dropna()
        if s.empty:
            stats.append({"ticker": t, "weight": round(w, 4), "covered": False})
            continue
        total_return = float(s.iloc[-1] / s.iloc[0] - 1.0)
        dd = float((s / s.cummax() - 1.0).min())
        stats.append(
            {
                "ticker": t,
                "weight": round(w, 4),
                "covered": True,
                "total_return": round(total_return, 4),
                "max_drawdown": round(dd, 4),
            }
        )
    return stats


def run_scenario(portfolio: list[dict], scenario_name: str) -> dict:
    """Run one historical scenario against a portfolio.

    `portfolio` is a list of {"ticker": str, "weight": float}.
    Returns drawdown stats, week-by-week path, worst holding, recovery estimate,
    and a list of holdings that couldn't be covered by this scenario's window.
    """
    if scenario_name not in SCENARIOS:
        raise ValueError(f"Unknown scenario: {scenario_name}")

    start, end = SCENARIOS[scenario_name]
    weights = normalize_weights(portfolio)
    prices = fetch_prices(list(weights), start=start, end=end)

    # `used` is the set of holdings whose history actually covers this window;
    # anything else (missing column or a too-late start) is reported as skipped
    # so the user knows the result doesn't reflect their whole portfolio.
    value, used = _portfolio_value_series(prices, weights)
    covered = used
    skipped = [t for t in weights if t not in used]
    covered_weight = round(sum(weights[t] for t in used), 4)

    max_dd, peak_date, trough_date = _max_drawdown(value)

    # Week-by-week drawdown path (Friday close), as percentages.
    weekly = value.resample("W-FRI").last().dropna()
    weekly_dd = (weekly / weekly.cummax() - 1.0)
    path = [
        {"date": d.strftime("%Y-%m-%d"), "drawdown_pct": round(float(v) * 100, 2)}
        for d, v in weekly_dd.items()
    ]

    holdings = _per_holding_stats(prices, weights)
    # "Worst holding" = biggest drag on the portfolio, i.e. weight * loss, not
    # just the worst raw return. A 3% position down 80% drags less than a 60%
    # position down 45%.
    used_holdings = [h for h in holdings if h["ticker"] in used and h.get("covered")]
    worst = min(
        used_holdings,
        key=lambda h: weights[h["ticker"]] * h["total_return"],
        default=None,
    )

    recovery = _recovery_estimate(
        {t: weights[t] for t in used}, start, peak_date, 0.0
    )

    final_return = float(value.iloc[-1] - 1.0)

    return {
        "scenario": scenario_name,
        "window": {"start": start, "end": end},
        "max_drawdown_pct": round(max_dd * 100, 2),
        "peak_date": peak_date.strftime("%Y-%m-%d"),
        "trough_date": trough_date.strftime("%Y-%m-%d"),
        "end_return_pct": round(final_return * 100, 2),
        "worst_holding": worst,
        "holdings": holdings,
        "weekly_path": path,
        "recovery": recovery,
        "covered_tickers": covered,
        "skipped_tickers": skipped,
        "covered_weight": covered_weight,
    }


if __name__ == "__main__":
    # Quick manual check: 60% SPY / 40% QQQ through 2008.
    import json

    test_portfolio = [
        {"ticker": "SPY", "weight": 60},
        {"ticker": "QQQ", "weight": 40},
    ]
    result = run_scenario(test_portfolio, "2008 Financial Crisis")
    print(json.dumps(result, indent=2, default=str))
