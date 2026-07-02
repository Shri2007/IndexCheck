"""Central configuration and security limits for IndexCheck.

Everything tunable lives here and is read from the environment so nothing
sensitive (API keys, allowed origins) is ever hardcoded. The numeric limits
are deliberately conservative: this is a public, no-auth endpoint, so every
input bound is also a denial-of-service control.
"""

from __future__ import annotations

import os


def _csv_env(name: str, default: str) -> list[str]:
    raw = os.environ.get(name, default)
    return [item.strip() for item in raw.split(",") if item.strip()]


# --- Secrets (never hardcode; read from env only) ---------------------------
ANTHROPIC_API_KEY: str | None = os.environ.get("ANTHROPIC_API_KEY")
ANTHROPIC_MODEL: str = os.environ.get("ANTHROPIC_MODEL", "claude-sonnet-4-20250514")

# --- CORS -------------------------------------------------------------------
# Default to local dev origins. In production, set ALLOWED_ORIGINS to the
# deployed frontend URL(s), comma separated. We never default to "*" because
# wildcard CORS on a public API invites abuse from arbitrary sites.
ALLOWED_ORIGINS: list[str] = _csv_env(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000",
)

# --- Input bounds (also DoS controls) ---------------------------------------
MAX_HOLDINGS: int = int(os.environ.get("MAX_HOLDINGS", "30"))
MAX_TICKER_LEN: int = int(os.environ.get("MAX_TICKER_LEN", "10"))
# Tickers are restricted to this character class. yfinance ultimately puts the
# ticker into outbound HTTP requests, so we whitelist rather than blacklist to
# keep arbitrary/injection-y strings out entirely.
TICKER_PATTERN: str = r"^[A-Z0-9][A-Z0-9.\-^=]{0,9}$"

# --- Monte Carlo compute caps -----------------------------------------------
MC_DEFAULT_SIMS: int = 1000
MC_MAX_SIMS: int = int(os.environ.get("MC_MAX_SIMS", "2000"))
MC_MAX_HORIZON_YEARS: int = 5
MC_SEED: int = int(os.environ.get("MC_SEED", "42"))  # deterministic shareable links

# --- External call + cache controls -----------------------------------------
YF_TIMEOUT_SECONDS: int = int(os.environ.get("YF_TIMEOUT_SECONDS", "20"))
ANTHROPIC_TIMEOUT_SECONDS: int = int(os.environ.get("ANTHROPIC_TIMEOUT_SECONDS", "30"))
# Bound the in-memory price cache so a flood of distinct tickers can't grow
# memory without limit.
PRICE_CACHE_MAX_ENTRIES: int = int(os.environ.get("PRICE_CACHE_MAX_ENTRIES", "512"))

# Maximum request body size in bytes (32 KB is plenty for a JSON portfolio).
MAX_REQUEST_BYTES: int = int(os.environ.get("MAX_REQUEST_BYTES", str(32 * 1024)))

# Per-IP rate limits (slowapi syntax).
RATE_LIMIT_DEFAULT: str = os.environ.get("RATE_LIMIT_DEFAULT", "60/minute")
RATE_LIMIT_ANALYZE: str = os.environ.get("RATE_LIMIT_ANALYZE", "12/minute")
