import { useEffect, useRef } from "react";

/*
 * Background animation for the hero: a monochrome candlestick tape that
 * cycles calm -> tension -> crash -> aftermath, breaching a marked stop-loss
 * level on the way down. Deliberately muted (graphite candles, one oxide-red
 * accent for losses) so it reads like a terminal seen across a trading floor,
 * not a crypto dashboard. Respects prefers-reduced-motion by rendering a
 * single static frame of the full cycle.
 */

const TICKS_PER_CANDLE = 6;
const TICK_MS = 95;
const CANDLE_W = 7;
const CANDLE_GAP = 4;

const PHASES = [
  { name: "calm", candles: 26, drift: 0.0005, vol: 0.0035 },
  { name: "tension", candles: 10, drift: -0.0015, vol: 0.009 },
  { name: "crash", candles: 13, drift: -0.012, vol: 0.024 },
  { name: "aftermath", candles: 12, drift: 0.0018, vol: 0.009 },
  { name: "hold", candles: 7, drift: 0.0002, vol: 0.004 },
];

function randn(rng) {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function makeState(maxCandles) {
  const rng = Math.random;
  const state = {
    rng,
    candles: [],
    price: 100,
    phase: 0,
    candleInPhase: 0,
    tick: 0,
    current: null,
    stop: 0,
    stopTriggered: false,
    stopTriggerIndex: -1,
    fade: 0,
    done: false,
    maxCandles,
  };
  // Pre-fill with calm history so the tape is full on first paint.
  for (let i = 0; i < maxCandles; i++) {
    stepCandle(state, PHASES[0]);
  }
  state.stop = state.price * 0.935;
  return state;
}

function stepCandle(state, phase) {
  const { rng } = state;
  const o = state.price;
  let h = o;
  let l = o;
  let c = o;
  for (let t = 0; t < TICKS_PER_CANDLE; t++) {
    c *=
      1 +
      phase.drift / TICKS_PER_CANDLE +
      (phase.vol * randn(rng)) / Math.sqrt(TICKS_PER_CANDLE);
    h = Math.max(h, c);
    l = Math.min(l, c);
  }
  state.price = c;
  state.candles.push({ o, h, l, c });
  if (state.candles.length > state.maxCandles) state.candles.shift();
}

function advanceTick(state) {
  const phase = PHASES[state.phase];
  if (!state.current) {
    const o = state.price;
    state.current = { o, h: o, l: o, c: o };
    state.tick = 0;
  }
  const cur = state.current;
  let c = cur.c;
  c *=
    1 +
    phase.drift / TICKS_PER_CANDLE +
    (phase.vol * randn(state.rng)) / Math.sqrt(TICKS_PER_CANDLE);
  cur.c = c;
  cur.h = Math.max(cur.h, c);
  cur.l = Math.min(cur.l, c);
  state.tick += 1;

  if (!state.stopTriggered && c <= state.stop) {
    state.stopTriggered = true;
    state.stopTriggerIndex = state.candles.length;
  }

  if (state.tick >= TICKS_PER_CANDLE) {
    state.price = cur.c;
    state.candles.push({ ...cur });
    if (state.candles.length > state.maxCandles) {
      state.candles.shift();
      if (state.stopTriggerIndex >= 0) state.stopTriggerIndex -= 1;
    }
    state.current = null;
    state.candleInPhase += 1;
    if (state.candleInPhase >= phase.candles) {
      state.candleInPhase = 0;
      state.phase += 1;
      if (state.phase >= PHASES.length) state.done = true;
    }
  }
}

function draw(ctx, state, w, h, view) {
  ctx.clearRect(0, 0, w, h);

  const visible = state.current
    ? [...state.candles, state.current]
    : state.candles;
  if (!visible.length) return;

  let lo = Infinity;
  let hi = -Infinity;
  for (const k of visible) {
    if (k.l < lo) lo = k.l;
    if (k.h > hi) hi = k.h;
  }
  lo = Math.min(lo, state.stop);
  hi = Math.max(hi, state.stop);
  const pad = (hi - lo) * 0.18 || 1;
  const targetMin = lo - pad;
  const targetMax = hi + pad;
  // Ease the viewport so crashes feel like the floor giving way, not a cut.
  view.min += (targetMin - view.min) * 0.08;
  view.max += (targetMax - view.max) * 0.08;

  const yOf = (p) => h - ((p - view.min) / (view.max - view.min)) * h;

  // Horizontal gridlines + right-edge price ticks.
  ctx.font = '10px "JetBrains Mono", monospace';
  ctx.textAlign = "right";
  const gridN = 6;
  for (let i = 1; i < gridN; i++) {
    const y = (h / gridN) * i;
    ctx.strokeStyle = "#191c1f";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
    ctx.stroke();
    const price = view.max - ((view.max - view.min) / gridN) * i;
    ctx.fillStyle = "#4a4f55";
    ctx.fillText(price.toFixed(2), w - 10, y - 5);
  }

  // Candles, right-aligned so the forming candle hugs the right edge.
  const span = CANDLE_W + CANDLE_GAP;
  const startX = w - visible.length * span - 70;
  for (let i = 0; i < visible.length; i++) {
    const k = visible[i];
    const x = startX + i * span;
    if (x + CANDLE_W < 0) continue;
    const up = k.c >= k.o;
    const yO = yOf(k.o);
    const yC = yOf(k.c);
    const yH = yOf(k.h);
    const yL = yOf(k.l);
    const bodyTop = Math.min(yO, yC);
    const bodyH = Math.max(Math.abs(yC - yO), 1);

    ctx.strokeStyle = up ? "#3c424a" : "rgba(155, 74, 66, 0.75)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + CANDLE_W / 2 + 0.5, yH);
    ctx.lineTo(x + CANDLE_W / 2 + 0.5, yL);
    ctx.stroke();

    if (up) {
      ctx.strokeRect(x + 0.5, bodyTop + 0.5, CANDLE_W - 1, bodyH);
    } else {
      ctx.fillStyle = "rgba(155, 74, 66, 0.5)";
      ctx.fillRect(x, bodyTop, CANDLE_W, bodyH);
      ctx.strokeRect(x + 0.5, bodyTop + 0.5, CANDLE_W - 1, bodyH);
    }
  }

  // Stop-loss line.
  const yStop = yOf(state.stop);
  const triggered = state.stopTriggered;
  ctx.strokeStyle = triggered ? "rgba(179, 85, 78, 0.9)" : "#5b6066";
  ctx.lineWidth = 1;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(0, yStop + 0.5);
  ctx.lineTo(w, yStop + 0.5);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = '500 10px "JetBrains Mono", monospace';
  ctx.textAlign = "left";
  ctx.fillStyle = triggered ? "#b3554e" : "#6b7076";
  const label = triggered
    ? `STOP ${state.stop.toFixed(2)} · TRIGGERED`
    : `STOP ${state.stop.toFixed(2)}`;
  ctx.fillText(label, 24, yStop - 7);

  // Breach marker: small cross where price first cut through the stop.
  if (triggered && state.stopTriggerIndex >= 0) {
    const bx = startX + state.stopTriggerIndex * span + CANDLE_W / 2;
    if (bx > 0 && bx < w) {
      ctx.strokeStyle = "#b3554e";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(bx - 4, yStop - 4);
      ctx.lineTo(bx + 4, yStop + 4);
      ctx.moveTo(bx + 4, yStop - 4);
      ctx.lineTo(bx - 4, yStop + 4);
      ctx.stroke();
    }
  }
}

export default function CrashCanvas() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    let raf = 0;
    let stopped = false;
    let w = 0;
    let h = 0;
    let state = null;
    const view = { min: 80, max: 120 };

    const resize = () => {
      const rect = canvas.parentElement.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = rect.width;
      h = rect.height;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const maxCandles = Math.ceil(w / (CANDLE_W + CANDLE_GAP)) + 4;
      if (!state || state.maxCandles !== maxCandles) {
        state = makeState(maxCandles);
        view.min = state.price * 0.9;
        view.max = state.price * 1.1;
      }
    };
    resize();

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      // Play the whole cycle instantly and freeze on the post-crash frame.
      while (!state.done) advanceTick(state);
      view.min = 0;
      view.max = 0;
      for (let i = 0; i < 200; i++) draw(ctx, state, w, h, view);
      return () => {};
    }

    let lastTick = performance.now();
    let fadeStart = 0;

    const frame = (now) => {
      if (stopped) return;
      if (!state.done) {
        while (now - lastTick >= TICK_MS) {
          advanceTick(state);
          lastTick += TICK_MS;
        }
        draw(ctx, state, w, h, view);
        canvas.style.opacity = "";
      } else {
        // Gentle fade, then start a fresh cycle.
        if (!fadeStart) fadeStart = now;
        const t = Math.min((now - fadeStart) / 1400, 1);
        draw(ctx, state, w, h, view);
        canvas.style.opacity = String(0.55 * (1 - t));
        if (t >= 1) {
          state = makeState(state.maxCandles);
          view.min = state.price * 0.9;
          view.max = state.price * 1.1;
          fadeStart = 0;
          lastTick = now;
          canvas.style.opacity = "";
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    const ro = new ResizeObserver(resize);
    ro.observe(canvas.parentElement);

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
      <canvas ref={canvasRef} style={{ opacity: 0.55 }} />
      {/* Vignette so the tape never competes with the headline. */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 75% 65% at 50% 42%, rgba(16,18,20,0.82) 0%, rgba(16,18,20,0.45) 55%, rgba(16,18,20,0.1) 100%)",
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-40"
        style={{
          background: "linear-gradient(to bottom, rgba(16,18,20,0), #101214)",
        }}
      />
      <div
        className="absolute inset-x-0 top-0 h-24"
        style={{
          background: "linear-gradient(to top, rgba(16,18,20,0), #101214)",
        }}
      />
    </div>
  );
}
