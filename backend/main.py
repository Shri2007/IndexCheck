"""IndexCheck backend — FastAPI app.

Stateless portfolio stress-testing API. No database, no auth, nothing stored.
A portfolio is posted in, analysis comes back.

Security posture (public, no-auth endpoint):
- Strict input validation; every bound doubles as a DoS control.
- Per-IP rate limiting (slowapi).
- Request body size cap.
- CORS restricted to configured origins (never wildcard).
- Security response headers.
- Generic error responses — internal exceptions never leak to clients.
"""

from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from starlette.middleware.base import BaseHTTPMiddleware

import config
import correlation as correlation_mod
import monte_carlo as mc_mod
import narrate
import scenarios as scenarios_mod
from data import InvalidTickerError, validate_ticker

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("indexcheck")

limiter = Limiter(key_func=get_remote_address, default_limits=[config.RATE_LIMIT_DEFAULT])

app = FastAPI(title="IndexCheck API", version="1.0.0")
app.state.limiter = limiter


# --- Middleware -------------------------------------------------------------

class BodySizeLimitMiddleware(BaseHTTPMiddleware):
    """Reject oversized request bodies before they are parsed."""

    async def dispatch(self, request: Request, call_next):
        cl = request.headers.get("content-length")
        if cl is not None:
            try:
                if int(cl) > config.MAX_REQUEST_BYTES:
                    return JSONResponse(
                        status_code=413, content={"detail": "Request body too large."}
                    )
            except ValueError:
                return JSONResponse(
                    status_code=400, content={"detail": "Invalid Content-Length."}
                )
        return await call_next(request)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Cache-Control"] = "no-store"
        response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
        return response


app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(BodySizeLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
    max_age=600,
)


# --- Error handling ---------------------------------------------------------

@app.exception_handler(RateLimitExceeded)
async def _rate_limit_handler(request: Request, exc: RateLimitExceeded):
    return JSONResponse(
        status_code=429, content={"detail": "Too many requests. Slow down a moment."}
    )


@app.exception_handler(ValueError)
async def _value_error_handler(request: Request, exc: ValueError):
    # Validation-style errors are safe to echo (they describe the user's input).
    return JSONResponse(status_code=400, content={"detail": str(exc)})


@app.exception_handler(Exception)
async def _unhandled_handler(request: Request, exc: Exception):
    # Never leak internals (stack traces, upstream messages) to clients.
    logger.exception("Unhandled error on %s", request.url.path)
    return JSONResponse(
        status_code=500, content={"detail": "Something went wrong running the analysis."}
    )


# --- Request models ---------------------------------------------------------

class Holding(BaseModel):
    ticker: str = Field(..., min_length=1, max_length=config.MAX_TICKER_LEN)
    weight: float = Field(..., gt=0, le=1e9)

    @field_validator("ticker")
    @classmethod
    def _validate_ticker(cls, v: str) -> str:
        try:
            return validate_ticker(v)
        except InvalidTickerError as e:
            raise ValueError(str(e))


class Portfolio(BaseModel):
    holdings: list[Holding] = Field(..., min_length=1, max_length=config.MAX_HOLDINGS)


class ScenarioRequest(Portfolio):
    scenario: str = Field(..., min_length=1, max_length=64)


class MonteCarloRequest(Portfolio):
    horizon_years: int = Field(default=5, ge=1, le=config.MC_MAX_HORIZON_YEARS)
    n_sims: int = Field(default=config.MC_DEFAULT_SIMS, ge=100, le=config.MC_MAX_SIMS)


class AnalyzeRequest(Portfolio):
    scenario: str = Field(default="2008 Financial Crisis", min_length=1, max_length=64)
    horizon_years: int = Field(default=5, ge=1, le=config.MC_MAX_HORIZON_YEARS)
    narrate: bool = True


def _dicts(p: Portfolio) -> list[dict]:
    return [h.model_dump() for h in p.holdings]


# --- Routes -----------------------------------------------------------------

@app.get("/health")
def health() -> dict:
    return {"status": "ok", "narration": "claude" if config.ANTHROPIC_API_KEY else "fallback"}


@app.get("/scenarios")
def list_scenarios() -> dict:
    return {
        "scenarios": [
            {"name": name, "start": start, "end": end}
            for name, (start, end) in scenarios_mod.SCENARIOS.items()
        ]
    }


@app.post("/scenario")
@limiter.limit(config.RATE_LIMIT_ANALYZE)
def run_scenario(request: Request, req: ScenarioRequest) -> dict:
    result = scenarios_mod.run_scenario(_dicts(req), req.scenario)
    result["narration"] = narrate.narrate_scenario(result)
    return result


@app.post("/monte-carlo")
@limiter.limit(config.RATE_LIMIT_ANALYZE)
def run_monte_carlo(request: Request, req: MonteCarloRequest) -> dict:
    result = mc_mod.run_monte_carlo(
        _dicts(req), horizon_years=req.horizon_years, n_sims=req.n_sims
    )
    result["narration"] = narrate.narrate_monte_carlo(result)
    return result


@app.post("/correlation")
@limiter.limit(config.RATE_LIMIT_ANALYZE)
def run_correlation(request: Request, req: Portfolio) -> dict:
    result = correlation_mod.run_correlation(_dicts(req))
    result["narration"] = narrate.narrate_correlation(result)
    return result


@app.post("/analyze")
@limiter.limit(config.RATE_LIMIT_ANALYZE)
def analyze(request: Request, req: AnalyzeRequest) -> dict:
    """Run all three analyses for a portfolio in one call (what the UI uses)."""
    holdings = _dicts(req)

    scenario = scenarios_mod.run_scenario(holdings, req.scenario)
    monte = mc_mod.run_monte_carlo(holdings, horizon_years=req.horizon_years)
    corr = correlation_mod.run_correlation(holdings)

    if req.narrate:
        scenario["narration"] = narrate.narrate_scenario(scenario)
        monte["narration"] = narrate.narrate_monte_carlo(monte)
        corr["narration"] = narrate.narrate_correlation(corr)

    return {"scenario": scenario, "monte_carlo": monte, "correlation": corr}
