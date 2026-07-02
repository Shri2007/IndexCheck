"""Shared price-data layer: validation, fetching, and a bounded cache.

All three analyses (scenarios, Monte Carlo, correlation) pull prices through
here so caching, cash handling, and ticker validation live in one place.
"""

from __future__ import annotations

import re
from collections import OrderedDict
from datetime import date, timedelta
from typing import Iterable

import pandas as pd
import yfinance as yf

import config


def trailing_window(years: float) -> tuple[str, str]:
    """Return (start, end) date strings spanning `years` back from today."""
    end = date.today()
    start = end - timedelta(days=int(years * 365.25) + 5)
    return start.strftime("%Y-%m-%d"), end.strftime("%Y-%m-%d")

# Cash-like synthetic holdings: they hold value through any crash, have zero
# volatility, and no market data to fetch.
CASH_TICKERS = {"CASH", "$CASH", "USD"}

_TICKER_RE = re.compile(config.TICKER_PATTERN)

# Bounded LRU price cache keyed by (ticker, start, end). OrderedDict gives us
# move-to-end + popitem(last=False) for cheap LRU eviction.
_price_cache: "OrderedDict[tuple[str, str, str], pd.Series]" = OrderedDict()


class InvalidTickerError(ValueError):
    """Raised when a ticker fails format validation."""


def is_cash(ticker: str) -> bool:
    return ticker.strip().upper() in CASH_TICKERS


def validate_ticker(ticker: str) -> str:
    """Normalize and strictly validate a ticker symbol.

    Whitelists an explicit character class so nothing surprising can reach the
    outbound yfinance HTTP request. Cash aliases are allowed through as-is.
    """
    t = ticker.strip().upper()
    if not t:
        raise InvalidTickerError("Ticker cannot be empty.")
    if len(t) > config.MAX_TICKER_LEN:
        raise InvalidTickerError(f"Ticker '{t[:12]}…' is too long.")
    if is_cash(t):
        return "CASH"
    if not _TICKER_RE.match(t):
        raise InvalidTickerError(f"'{t}' is not a valid ticker symbol.")
    return t


def _cache_get(key: tuple[str, str, str]) -> pd.Series | None:
    series = _price_cache.get(key)
    if series is not None:
        _price_cache.move_to_end(key)
    return series


def _cache_put(key: tuple[str, str, str], series: pd.Series) -> None:
    _price_cache[key] = series
    _price_cache.move_to_end(key)
    while len(_price_cache) > config.PRICE_CACHE_MAX_ENTRIES:
        _price_cache.popitem(last=False)


def fetch_prices(tickers: Iterable[str], start: str, end: str) -> pd.DataFrame:
    """Return adjusted close prices indexed by date for the given window.

    Cash tickers become a synthetic flat 1.0 series. Real tickers are fetched
    from yfinance (auto-adjusted), validated, cached, and timed out.
    """
    seen: list[str] = []
    for raw in tickers:
        t = validate_ticker(raw)
        if t not in seen:
            seen.append(t)

    real = [t for t in seen if t != "CASH"]
    frames: dict[str, pd.Series] = {}

    to_fetch = [t for t in real if _cache_get((t, start, end)) is None]
    if to_fetch:
        raw = yf.download(
            to_fetch,
            start=start,
            end=end,
            auto_adjust=True,
            progress=False,
            group_by="column",
            timeout=config.YF_TIMEOUT_SECONDS,
        )
        if not raw.empty:
            if isinstance(raw.columns, pd.MultiIndex):
                close = raw["Close"] if "Close" in raw.columns.get_level_values(0) else raw
            else:
                close = raw
            if isinstance(close, pd.Series):
                close = close.to_frame(name=to_fetch[0])
            for t in to_fetch:
                if t in close.columns:
                    series = close[t].dropna()
                    if not series.empty:
                        _cache_put((t, start, end), series)

    for t in real:
        cached = _cache_get((t, start, end))
        if cached is not None and not cached.empty:
            frames[t] = cached

    df = pd.DataFrame(frames) if frames else pd.DataFrame()

    cash_held = [t for t in seen if t == "CASH"]
    if cash_held and not df.empty:
        df["CASH"] = 1.0
    elif cash_held:
        idx = pd.bdate_range(start=start, end=end)
        df = pd.DataFrame({"CASH": 1.0}, index=idx)

    return df.sort_index().dropna(how="all")


def clear_cache() -> None:
    """Drop the in-memory price cache (used by tests)."""
    _price_cache.clear()
