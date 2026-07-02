import { useEffect, useRef, useState } from "react";
import CrashCanvas from "./components/CrashCanvas.jsx";
import PortfolioInput from "./components/PortfolioInput.jsx";
import ScenarioCard from "./components/ScenarioCard.jsx";
import NarrationPanel from "./components/NarrationPanel.jsx";
import HowItWorks from "./components/HowItWorks.jsx";
import Footer from "./components/Footer.jsx";
import Terms from "./pages/Terms.jsx";
import Privacy from "./pages/Privacy.jsx";
import { RESULTS_DISCLAIMER, HISTORICAL_NOTE } from "./disclaimers.js";

const API = import.meta.env.VITE_API_URL || "/api";

// Minimal client-side router: enough for the landing page plus two legal
// pages, without pulling in a routing dependency. Production needs an SPA
// rewrite so /terms and /privacy resolve to index.html (see vercel.json).
function useRoute() {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const navigate = (to) => {
    if (to === window.location.pathname) return;
    window.history.pushState({}, "", to);
    setPath(to);
    window.scrollTo(0, 0);
  };
  return [path, navigate];
}

export default function App() {
  const [path, navigate] = useRoute();
  if (path === "/terms") return <Terms navigate={navigate} />;
  if (path === "/privacy") return <Privacy navigate={navigate} />;
  return <Landing navigate={navigate} />;
}

const FALLBACK_SCENARIOS = [
  { name: "2008 Financial Crisis", start: "2008-09-01", end: "2009-03-31" },
  { name: "2020 COVID Crash", start: "2020-02-15", end: "2020-04-30" },
  { name: "2022 Rate Hike Selloff", start: "2022-01-01", end: "2022-12-31" },
  { name: "2000 Dot-Com Bust", start: "2000-03-01", end: "2002-10-31" },
];

const SCENARIO_BLURBS = {
  "2008 Financial Crisis": "Lehman fails, credit freezes, the S&P is cut nearly in half.",
  "2020 COVID Crash": "The fastest 30% drawdown in market history: five weeks.",
  "2022 Rate Hike Selloff": "Rates rise from zero and a full year grinds lower.",
  "2000 Dot-Com Bust": "The Nasdaq loses 78% over two and a half years.",
};

const PROGRESS_LINES = [
  "Fetching two decades of market data…",
  "Replaying the 2008 financial crisis…",
  "Replaying the COVID crash…",
  "Replaying the dot-com bust…",
  "Checking which holdings move together…",
];

async function postJSON(path, body) {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data.detail) detail = typeof data.detail === "string" ? data.detail : detail;
    } catch {
      /* keep generic message */
    }
    throw new Error(detail);
  }
  return res.json();
}

function Landing({ navigate }) {
  const [scenarios, setScenarios] = useState(FALLBACK_SCENARIOS);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState("");
  const [results, setResults] = useState(null);
  const [correlation, setCorrelation] = useState(null);
  const [fatal, setFatal] = useState(null);
  const resultsRef = useRef(null);

  useEffect(() => {
    fetch(`${API}/scenarios`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.scenarios?.length && setScenarios(d.scenarios))
      .catch(() => {});
  }, []);

  const run = async (holdings) => {
    setRunning(true);
    setFatal(null);
    setResults(null);
    setCorrelation(null);

    let i = 0;
    setProgress(PROGRESS_LINES[0]);
    const ticker = setInterval(() => {
      i = (i + 1) % PROGRESS_LINES.length;
      setProgress(PROGRESS_LINES[i]);
    }, 1600);

    try {
      const scenarioCalls = scenarios.map((s) =>
        postJSON("/scenario", { holdings, scenario: s.name })
          .then((r) => ({ ...r, name: s.name }))
          .catch((e) => ({ name: s.name, error: e.message }))
      );
      const corrCall = postJSON("/correlation", { holdings }).catch(() => null);

      const [scenarioResults, corr] = await Promise.all([
        Promise.all(scenarioCalls),
        corrCall,
      ]);

      const allFailed = scenarioResults.every((r) => r.error);
      if (allFailed) {
        throw new Error(scenarioResults[0].error || "No scenario could be computed.");
      }

      scenarioResults.sort(
        (a, b) => (a.max_drawdown_pct ?? 0) - (b.max_drawdown_pct ?? 0)
      );
      setResults(scenarioResults);
      setCorrelation(corr);
      requestAnimationFrame(() =>
        resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
      );
    } catch (e) {
      // A network error, or a bare 5xx from the dev proxy, both mean the
      // backend isn't reachable. (A real backend 5xx returns a JSON detail,
      // which replaces this generic message upstream.)
      const unreachable =
        e.message.includes("fetch") ||
        e.message.includes("Failed") ||
        /Request failed \(50\d\)/.test(e.message);
      setFatal(
        unreachable
          ? "Couldn't reach the analysis engine. Start the backend in a second terminal: cd backend, then .venv/bin/uvicorn main:app --port 8000"
          : e.message
      );
    } finally {
      clearInterval(ticker);
      setRunning(false);
      setProgress("");
    }
  };

  const worst = results?.find((r) => !r.error);

  return (
    <div className="min-h-screen">
      <a href="#test" className="skip-link">
        Skip to the stress test
      </a>
      {/* ---------------- Hero ---------------- */}
      <header className="relative min-h-screen flex flex-col">
        <CrashCanvas />

        <nav className="relative z-10 flex items-center justify-between px-6 sm:px-12 py-7 max-w-[1200px] w-full mx-auto">
          <span className="font-serif-d text-xl tracking-tight" style={{ color: "var(--ink)" }}>
            IndexCheck
          </span>
          <div className="flex items-center gap-3">
            <a href="#how" className="btn-ghost hidden sm:inline-flex">
              How it works
            </a>
            <a href="#test" className="btn-ghost">
              Run a test
            </a>
          </div>
        </nav>

        <div className="relative z-10 flex-1 flex items-center">
          <div className="max-w-[1200px] w-full mx-auto px-6 sm:px-12 pb-24">
            <p className="microlabel mb-7 fade-up">
              Portfolio stress testing &middot; Free &middot; No account
            </p>
            <h1
              className="font-serif-d fade-up"
              style={{
                fontSize: "clamp(42px, 6.5vw, 86px)",
                lineHeight: 1.04,
                letterSpacing: "-0.015em",
                fontWeight: 500,
                maxWidth: "13ch",
                animationDelay: "80ms",
              }}
            >
              Know your risk before the market shows it to you.
            </h1>
            <p
              className="mt-8 text-lg leading-relaxed fade-up"
              style={{ color: "var(--ink-dim)", maxWidth: "46ch", animationDelay: "160ms" }}
            >
              IndexCheck replays the four worst markets of the past 25 years
              against your actual holdings, then explains the damage in plain
              English. Ten seconds. Nothing stored.
            </p>
            <div className="mt-10 fade-up" style={{ animationDelay: "240ms" }}>
              <a href="#test" className="btn-primary">
                Stress test your portfolio
              </a>
            </div>
          </div>
        </div>
      </header>

      {/* ---------------- Scenarios ---------------- */}
      <section id="method" className="max-w-[1200px] mx-auto px-6 sm:px-12 py-24">
        <div className="flex items-baseline justify-between mb-10">
          <p className="microlabel">01 &middot; The four scenarios</p>
          <p className="font-mono-d text-xs" style={{ color: "var(--ink-faint)" }}>
            Adjusted close, actual market data
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-px" style={{ background: "var(--line-soft)" }}>
          {scenarios.map((s) => (
            <div key={s.name} className="p-6" style={{ background: "var(--bg)" }}>
              <p className="font-serif-d text-lg mb-1">{s.name}</p>
              <p className="font-mono-d text-xs mb-4" style={{ color: "var(--ink-faint)" }}>
                {s.start} to {s.end}
              </p>
              <p className="text-sm leading-relaxed" style={{ color: "var(--ink-dim)" }}>
                {SCENARIO_BLURBS[s.name] ?? ""}
              </p>
            </div>
          ))}
        </div>
        <p className="mt-8 text-sm leading-relaxed" style={{ color: "var(--ink-dim)", maxWidth: "70ch" }}>
          Reference figure: a 60% SPY / 40% QQQ portfolio run through the 2008
          window draws down{" "}
          <span className="figure" style={{ color: "var(--red)" }}>−44.97%</span>{" "}
          at the March 2009 trough and recovers to breakeven in 1.6 years.
          Computed from adjusted closing prices and independently verified.
          Holdings without history for a window are excluded and disclosed,
          never silently filled in.
        </p>
        <p className="mt-4 microlabel" style={{ color: "var(--ink-faint)" }}>
          {HISTORICAL_NOTE}
        </p>
      </section>

      <hr className="rule max-w-[1200px] mx-auto" />

      {/* ---------------- Stress test ---------------- */}
      <section id="test" className="max-w-[1200px] mx-auto px-6 sm:px-12 py-24">
        <p className="microlabel mb-10">02 &middot; Your portfolio</p>
        <h2
          className="font-serif-d mb-10"
          style={{ fontSize: "clamp(28px, 3.2vw, 40px)", fontWeight: 500, letterSpacing: "-0.01em" }}
        >
          What would a crash do to what you own?
        </h2>
        <PortfolioInput onRun={run} running={running} />

        {running && (
          <p className="mt-10 font-mono-d text-sm" style={{ color: "var(--ink-dim)" }}>
            <span style={{ color: "var(--red)" }}>●</span> {progress}
          </p>
        )}
        {fatal && (
          <p className="mt-10 text-sm" style={{ color: "var(--red)" }}>
            {fatal}
          </p>
        )}

        {results && (
          <div ref={resultsRef} className="mt-16 scroll-mt-10">
            <div className="flex items-baseline justify-between mb-8">
              <p className="microlabel">Results &middot; worst first</p>
              <p className="font-mono-d text-xs" style={{ color: "var(--ink-faint)" }}>
                {new Date().toISOString().slice(0, 10)}
              </p>
            </div>
            <div
              className="mb-8 p-5 border-l-2 text-sm leading-relaxed"
              style={{
                borderColor: "var(--red-dim)",
                background: "var(--bg-raised)",
                color: "var(--ink-dim)",
                maxWidth: "78ch",
              }}
              role="note"
            >
              {RESULTS_DISCLAIMER}
            </div>
            <div className="grid md:grid-cols-2 gap-5">
              {results.map((r) => (
                <ScenarioCard key={r.name} result={r} />
              ))}
            </div>

            {worst?.narration && (
              <div className="mt-14">
                <NarrationPanel
                  narration={worst.narration}
                  label={`Plain-English read · ${worst.scenario}`}
                />
              </div>
            )}

            {correlation && correlation.diversification_score != null && (
              <div className="mt-14 border-t pt-10" style={{ borderColor: "var(--line-soft)" }}>
                <p className="microlabel mb-6">Concentration check</p>
                <div className="flex flex-wrap items-baseline gap-x-12 gap-y-4">
                  <div>
                    <p className="figure text-4xl font-medium">
                      {correlation.diversification_score}
                      <span className="text-lg" style={{ color: "var(--ink-faint)" }}>
                        /100
                      </span>
                    </p>
                    <p className="text-xs mt-1" style={{ color: "var(--ink-dim)" }}>
                      diversification score
                    </p>
                  </div>
                  {correlation.high_correlation_pairs?.slice(0, 2).map((p) => (
                    <div key={`${p.a}-${p.b}`}>
                      <p className="figure text-lg">
                        {p.a} &middot; {p.b}{" "}
                        <span style={{ color: "var(--red)" }}>{p.correlation.toFixed(2)}</span>
                      </p>
                      <p className="text-xs mt-1" style={{ color: "var(--ink-dim)" }}>
                        move nearly in lockstep, effectively one bet
                      </p>
                    </div>
                  ))}
                </div>
                {correlation.narration && (
                  <p
                    className="mt-6 text-base leading-relaxed"
                    style={{ color: "var(--ink-dim)", maxWidth: "70ch" }}
                  >
                    {correlation.narration.text}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      <hr className="rule max-w-[1200px] mx-auto" />

      {/* ---------------- Methodology, in plain terms ---------------- */}
      <HowItWorks />

      {/* ---------------- Footer ---------------- */}
      <Footer navigate={navigate} />
    </div>
  );
}
