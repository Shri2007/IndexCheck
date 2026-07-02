/*
 * Plain-English methodology section. Click-to-expand rows explain what the
 * backend actually does, in friendly terms first, then a technical note that
 * names the exact method so nothing reads like a black box.
 */

const ITEMS = [
  {
    q: "Where the market data comes from",
    a: `We pull daily closing prices from Yahoo Finance, going back about 25
years. Prices are adjusted for stock splits and dividends, so a share you
held through a split is tracked correctly. Nothing is simulated or made up:
when we show you 2008, those are the prices the market actually printed in
2008.`,
    tech: [
      <>
        Source: Yahoo Finance daily bars via the open-source{" "}
        <code>yfinance</code> library, using the <code>adjusted close</code>{" "}
        series (split and dividend adjusted). Series are aligned on the real
        trading calendar with <code>pandas</code>, so market holidays and
        weekends never produce fake data points.
      </>,
    ],
  },
  {
    q: "How a crash replay works",
    a: `We take your holdings and weights and build a tiny index out of them,
starting at a value of 1.0 on the first day of the crisis. Then we walk it
forward one trading day at a time using the real prices from that period.
The headline number is the max drawdown: the deepest fall from any high
point to the low that followed it. The replay assumes you buy and hold: no
trading, no rebalancing, no panic selling along the way.`,
    tech: [
      <>
        Portfolio value: a <code>buy-and-hold weighted index</code>. Each
        holding is normalized to 1.0 at the window start, then combined as{" "}
        <code>V(t) = Σ wᵢ · Pᵢ(t) / Pᵢ(0)</code>.
      </>,
      <>
        Headline number: <code>maximum drawdown</code>, computed against a
        running peak: <code>drawdown(t) = V(t) / max V(0..t) − 1</code>, and we
        report its lowest point (the trough).
      </>,
      <>
        Biggest drag is <code>contribution weighted</code>: weight × return,
        so a tiny position with an ugly loss can't outrank a big position that
        actually cost you more.
      </>,
    ],
  },
  {
    q: "How recovery time is estimated",
    a: `After the crisis window ends we keep walking your portfolio forward,
up to six years past its pre-crash peak, and report the first day it would
have climbed back to that peak. If it never gets there within six years, we
say so instead of guessing.`,
    tech: [
      <>
        Method: <code>first passage to the prior running peak</code>. We extend
        the same buy-and-hold index beyond the window and find the first date
        with <code>V(t) ≥ peak</code>. The six year cap is a hard limit, and
        results past it are reported as "not within 6 yrs", never extrapolated.
      </>,
    ],
  },
  {
    q: "What happens when a holding is too new",
    a: `A stock that started trading in 2021 has no 2008 prices, and we will
not invent any. If a holding has no history for a crisis window, we leave it
out of that replay, renormalize the rest of your portfolio, and tell you
exactly what was skipped. That is what the note like "Covers 50% of your
portfolio" means: the result is real, but it only describes the part of your
portfolio that existed back then.`,
    tech: [
      <>
        Rule: a holding must have a price within the first three trading days
        of the window to count. Anything later is excluded and disclosed, and
        the remaining weights are <code>renormalized</code> to sum to 1. We
        never backfill, interpolate, or proxy missing history.
      </>,
    ],
  },
  {
    q: "How the concentration score works",
    a: `We look at the last two years of daily moves and measure how often
your holdings rise and fall together. Two holdings that score above 0.8 on
that scale move almost in lockstep, which means they are closer to one bet
than two. Your diversification score starts from how independent your
holdings are on average, with credit for any cash, since cash does not crash.`,
    tech: [
      <>
        Co-movement is the <code>Pearson correlation coefficient</code> of
        daily percentage returns over a 2 year lookback, computed pairwise for
        every pair of holdings (the correlation matrix). Pairs at{" "}
        <code>r ≥ 0.8</code> get flagged.
      </>,
      <>
        Score: <code>(1 − average pairwise correlation) × 100</code>, then
        blended toward 100 in proportion to your cash weight, and clamped to 0
        to 100. One single stock scores 0 by definition: nothing to diversify.
      </>,
    ],
  },
  {
    q: "The Monte Carlo engine (in the API, on this page soon)",
    a: `The backend can also project your portfolio forward: a thousand
simulated futures based on how your holdings have actually behaved, shown as
a range of outcomes rather than a single prediction. It exists in the API
today and is coming to this page as a fan chart.`,
    tech: [
      <>
        Model: <code>correlated geometric Brownian motion</code>. Each
        holding's daily mean and volatility are estimated from 3 years of log
        returns, and cross-asset correlation is applied with a{" "}
        <code>Cholesky decomposition</code> of the covariance matrix, so
        holdings that crash together in real life crash together in the
        simulation.
      </>,
      <>
        Output: 1,000 paths, summarized at the 5th, 25th, 50th, 75th and 95th
        percentiles. Honest caveat: it extrapolates the recent past, so after
        a strong bull run it leans optimistic. Treat it as a range, not a
        forecast.
      </>,
    ],
  },
  {
    q: "What this can not tell you",
    a: `History never repeats exactly. The next crash will have a different
cause, a different shape, and a different recovery, and a stock that survived
2008 is not guaranteed to survive the next one. Treat these results as a fire
drill, not a forecast: they show how your mix of holdings behaves under
severe stress, not what will happen. None of this is financial advice.`,
    tech: null,
  },
  {
    q: "What happens to your data",
    a: `Nothing is stored, anywhere. Your tickers are sent to our server,
the analysis runs in memory, the result comes back, and that is the end of
it. There is no database, no account, no tracking profile attached to what
you own. Close the tab and no trace of your portfolio remains with us.`,
    tech: [
      <>
        The backend is <code>stateless</code>: no database, no sessions, no
        server-side logs of holdings. Price data is cached briefly in memory
        by ticker, never by portfolio, so your particular mix is never written
        anywhere.
      </>,
    ],
  },
];

export default function HowItWorks() {
  return (
    <section id="how" className="max-w-[1200px] mx-auto px-6 sm:px-12 py-24">
      <p className="microlabel mb-10">03 &middot; Under the hood</p>
      <h2
        className="font-serif-d mb-4"
        style={{
          fontSize: "clamp(28px, 3.2vw, 40px)",
          fontWeight: 500,
          letterSpacing: "-0.01em",
        }}
      >
        How the numbers are made
      </h2>
      <p
        className="mb-12 text-base leading-relaxed"
        style={{ color: "var(--ink-dim)", maxWidth: "60ch" }}
      >
        No black box. Every figure on this page comes from real market history
        and arithmetic you could check by hand. Each answer below starts plain
        and ends with the exact method, by name.
      </p>
      <div style={{ borderBottom: "1px solid var(--line-soft)" }}>
        {ITEMS.map((item) => (
          <details key={item.q} className="how-item">
            <summary>{item.q}</summary>
            <div className="how-body">
              {item.a}
              {item.tech && (
                <div className="how-tech">
                  <p className="how-tech-label">The method, by name</p>
                  {item.tech.map((t, i) => (
                    <p key={i}>{t}</p>
                  ))}
                </div>
              )}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
