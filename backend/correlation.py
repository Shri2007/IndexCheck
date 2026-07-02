"""Correlation risk analysis.

Flags holdings that move together. For a retail investor the headline risk is
thinking they're diversified when they actually own five flavors of the same
bet — so we surface highly correlated pairs and a simple 0-100 diversification
score rather than dumping a raw matrix on them.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from data import fetch_prices, is_cash, trailing_window
from scenarios import normalize_weights

_LOOKBACK_YEARS = 2
# Above this pairwise correlation we call two holdings "highly correlated".
HIGH_CORR_THRESHOLD = 0.8
_MIN_OVERLAP_DAYS = 30


def run_correlation(portfolio: list[dict]) -> dict:
    """Return a correlation matrix, high-correlation pairs, and a div. score."""
    weights = normalize_weights(portfolio)
    start, end = trailing_window(_LOOKBACK_YEARS)
    prices = fetch_prices(list(weights), start=start, end=end)

    # Cash has no variance, so it can't be correlated with anything — drop it
    # from the matrix but remember it counts toward diversification.
    risky = [t for t in weights if not is_cash(t) and t in prices.columns]
    cash_weight = sum(w for t, w in weights.items() if is_cash(t))
    skipped = [t for t in weights if not is_cash(t) and t not in prices.columns]

    if len(risky) < 2:
        # Can't compute pairwise correlation, but we can still score concentration.
        # A single stock is maximally concentrated; only a cash cushion adds any
        # diversification. All-cash (no risky holdings) scores 100.
        if not risky:
            score = 100
            note = "This portfolio is all cash, so there is nothing to correlate."
        else:
            score = int(round(cash_weight * 100))
            note = "Only one priced holding, so your money is concentrated in a single bet."
        return {
            "matrix": {t: {t: 1.0} for t in risky},
            "tickers": risky,
            "high_correlation_pairs": [],
            "average_correlation": None,
            "diversification_score": score,
            "cash_weight": round(cash_weight, 4),
            "skipped_tickers": skipped,
            "note": note,
        }

    returns = prices[risky].pct_change().dropna(how="any")
    if len(returns) < _MIN_OVERLAP_DAYS:
        return {
            "matrix": {},
            "tickers": risky,
            "high_correlation_pairs": [],
            "average_correlation": None,
            "diversification_score": None,
            "skipped_tickers": skipped,
            "note": "Not enough overlapping price history to assess correlation.",
        }

    corr = returns.corr()

    matrix = {
        a: {b: round(float(corr.loc[a, b]), 3) for b in risky} for a in risky
    }

    # Collect unique upper-triangle pairs and flag the highly correlated ones.
    pairs = []
    high_pairs = []
    for i, a in enumerate(risky):
        for b in risky[i + 1 :]:
            c = float(corr.loc[a, b])
            pairs.append(c)
            if c >= HIGH_CORR_THRESHOLD:
                high_pairs.append(
                    {
                        "a": a,
                        "b": b,
                        "correlation": round(c, 3),
                        "combined_weight": round(weights[a] + weights[b], 4),
                    }
                )
    high_pairs.sort(key=lambda p: p["correlation"], reverse=True)

    avg_corr = float(np.mean(pairs)) if pairs else 0.0

    # Diversification score: weight-aware. Start from how uncorrelated the
    # average pair is, then give credit for any cash cushion. Clamped to 0-100.
    base = (1.0 - max(avg_corr, 0.0)) * 100.0
    score = base * (1.0 - cash_weight) + 100.0 * cash_weight
    score = int(round(max(0.0, min(100.0, score))))

    return {
        "matrix": matrix,
        "tickers": risky,
        "high_correlation_pairs": high_pairs,
        "average_correlation": round(avg_corr, 3),
        "diversification_score": score,
        "cash_weight": round(cash_weight, 4),
        "skipped_tickers": skipped,
        "note": None,
    }


if __name__ == "__main__":
    import json

    out = run_correlation(
        [
            {"ticker": "SPY", "weight": 40},
            {"ticker": "QQQ", "weight": 30},
            {"ticker": "NVDA", "weight": 20},
            {"ticker": "CASH", "weight": 10},
        ]
    )
    print(json.dumps(out, indent=2))
