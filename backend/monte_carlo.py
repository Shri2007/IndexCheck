"""Monte Carlo simulation engine.

Projects a portfolio forward by simulating correlated daily log-returns drawn
from each asset's trailing 3-year mean/volatility. Simulating the assets
together (via the covariance matrix) rather than independently means the fan
chart actually reflects diversification — correlated holdings widen the cone,
uncorrelated ones tighten it.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

import config
from data import fetch_prices, is_cash, trailing_window
from scenarios import normalize_weights

TRADING_DAYS_PER_YEAR = 252
_LOOKBACK_YEARS = 3
# Output horizons (years) and the percentile bands for the fan chart.
_HORIZON_YEARS = (1, 3, 5)
_PERCENTILES = (5, 25, 50, 75, 95)
# Cap fan-chart resolution so responses stay small regardless of horizon.
_MAX_FAN_POINTS = 60


def _daily_log_returns(prices: pd.DataFrame) -> pd.DataFrame:
    return np.log(prices / prices.shift(1)).dropna(how="any")


def run_monte_carlo(
    portfolio: list[dict],
    horizon_years: int = 5,
    n_sims: int = config.MC_DEFAULT_SIMS,
    seed: int | None = None,
) -> dict:
    """Simulate the portfolio forward and return fan-chart bands + outcome stats.

    Returns are expressed as growth multiples of 1.0 (the frontend scales by the
    user's dollar amount). All compute inputs are clamped to the config caps so
    a request can't ask for unbounded work.
    """
    # --- Clamp compute to safe bounds -------------------------------------
    n_sims = max(100, min(int(n_sims), config.MC_MAX_SIMS))
    horizon_years = max(1, min(int(horizon_years), config.MC_MAX_HORIZON_YEARS))
    horizon_days = horizon_years * TRADING_DAYS_PER_YEAR

    weights = normalize_weights(portfolio)
    start, end = trailing_window(_LOOKBACK_YEARS)
    prices = fetch_prices(list(weights), start=start, end=end)

    risky = [t for t in weights if not is_cash(t) and t in prices.columns]
    skipped = [t for t in weights if not is_cash(t) and t not in prices.columns]
    cash_weight = sum(w for t, w in weights.items() if is_cash(t))

    if not risky:
        # Pure cash (or nothing fetchable): value never moves.
        flat = _flat_result(weights, horizon_years, skipped)
        return flat

    # Renormalize across what we can actually simulate (+ cash stays flat).
    sim_weight_total = sum(weights[t] for t in risky) + cash_weight
    risky_w = np.array([weights[t] / sim_weight_total for t in risky])
    cash_w = cash_weight / sim_weight_total if sim_weight_total else 0.0

    returns = _daily_log_returns(prices[risky])
    if len(returns) < 30:
        # Not enough history to estimate volatility meaningfully.
        return _flat_result(weights, horizon_years, skipped, insufficient=True)

    mu = returns.mean().to_numpy()                  # daily mean log-return
    cov = returns.cov().to_numpy()                  # daily covariance matrix

    rng = np.random.default_rng(config.MC_SEED if seed is None else seed)
    paths = _simulate(mu, cov, risky_w, cash_w, horizon_days, n_sims, rng)

    return _summarize(paths, horizon_years, weights, risky, skipped)


def _simulate(
    mu: np.ndarray,
    cov: np.ndarray,
    risky_w: np.ndarray,
    cash_w: float,
    horizon_days: int,
    n_sims: int,
    rng: np.random.Generator,
) -> np.ndarray:
    """Return an (n_sims, horizon_days + 1) array of portfolio value paths."""
    n_assets = len(mu)
    # Cholesky factor of the covariance, with a tiny jitter for stability if the
    # matrix is near-singular (e.g. two nearly identical holdings).
    try:
        chol = np.linalg.cholesky(cov + np.eye(n_assets) * 1e-12)
    except np.linalg.LinAlgError:
        chol = np.linalg.cholesky(cov + np.eye(n_assets) * 1e-6)

    # Correlated standard normals -> daily log-returns per asset.
    z = rng.standard_normal((n_sims, horizon_days, n_assets))
    daily = mu + z @ chol.T  # broadcast mean, apply correlation

    # Each asset's price path (multiplicative), weighted into the portfolio.
    asset_paths = np.exp(np.cumsum(daily, axis=1))           # (sims, days, assets)
    risky_value = asset_paths @ risky_w                       # (sims, days)
    portfolio = risky_value + cash_w                          # cash held flat

    start_col = np.ones((n_sims, 1))
    return np.concatenate([start_col, portfolio], axis=1)


def _summarize(
    paths: np.ndarray,
    horizon_years: int,
    weights: dict[str, float],
    risky: list[str],
    skipped: list[str],
) -> dict:
    n_steps = paths.shape[1]

    # Downsample the time axis for the fan chart.
    step = max(1, (n_steps - 1) // _MAX_FAN_POINTS)
    idx = list(range(0, n_steps, step))
    if idx[-1] != n_steps - 1:
        idx.append(n_steps - 1)

    bands = {f"p{p}": [] for p in _PERCENTILES}
    fan = []
    for i in idx:
        col = paths[:, i]
        pcts = np.percentile(col, _PERCENTILES)
        point = {"day": i, "year": round(i / TRADING_DAYS_PER_YEAR, 2)}
        for p, v in zip(_PERCENTILES, pcts):
            point[f"p{p}"] = round(float(v), 4)
        fan.append(point)

    # Terminal outcome distribution at each requested horizon (where it fits).
    outcomes = {}
    for hy in _HORIZON_YEARS:
        col_idx = min(hy * TRADING_DAYS_PER_YEAR, n_steps - 1)
        if col_idx <= 0:
            continue
        col = paths[:, col_idx]
        p5, p50, p95 = np.percentile(col, [5, 50, 95])
        outcomes[f"{hy}yr"] = {
            "median_multiple": round(float(p50), 4),
            "median_return_pct": round(float((p50 - 1) * 100), 2),
            "p5_multiple": round(float(p5), 4),
            "p95_multiple": round(float(p95), 4),
            "prob_loss_pct": round(float(np.mean(col < 1.0) * 100), 1),
            "available": col_idx >= hy * TRADING_DAYS_PER_YEAR,
        }

    return {
        "n_sims": int(paths.shape[0]),
        "horizon_years": horizon_years,
        "fan_chart": fan,
        "outcomes": outcomes,
        "simulated_tickers": risky,
        "skipped_tickers": skipped,
        "insufficient_history": False,
    }


def _flat_result(
    weights: dict[str, float],
    horizon_years: int,
    skipped: list[str],
    insufficient: bool = False,
) -> dict:
    """Result for a portfolio with nothing to simulate (all cash / no history)."""
    fan = [
        {"day": 0, "year": 0.0, **{f"p{p}": 1.0 for p in _PERCENTILES}},
        {
            "day": horizon_years * TRADING_DAYS_PER_YEAR,
            "year": float(horizon_years),
            **{f"p{p}": 1.0 for p in _PERCENTILES},
        },
    ]
    outcomes = {
        f"{hy}yr": {
            "median_multiple": 1.0,
            "median_return_pct": 0.0,
            "p5_multiple": 1.0,
            "p95_multiple": 1.0,
            "prob_loss_pct": 0.0,
            "available": hy <= horizon_years,
        }
        for hy in _HORIZON_YEARS
    }
    return {
        "n_sims": 0,
        "horizon_years": horizon_years,
        "fan_chart": fan,
        "outcomes": outcomes,
        "simulated_tickers": [],
        "skipped_tickers": skipped,
        "insufficient_history": insufficient,
    }


if __name__ == "__main__":
    import json

    out = run_monte_carlo(
        [{"ticker": "SPY", "weight": 60}, {"ticker": "QQQ", "weight": 40}],
        horizon_years=5,
    )
    print(json.dumps(out["outcomes"], indent=2))
    print("fan points:", len(out["fan_chart"]))
