import { useEffect, useState } from "react";

/*
 * Plain-English read of the results, set in the serif so it reads like the
 * commentary section of a research note. Streams in with a typewriter effect.
 */

export default function NarrationPanel({ narration, label }) {
  const text = narration?.text ?? "";
  const [shown, setShown] = useState(0);

  useEffect(() => {
    setShown(0);
    if (!text) return undefined;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setShown(text.length);
      return undefined;
    }
    const id = setInterval(() => {
      setShown((n) => {
        if (n >= text.length) {
          clearInterval(id);
          return n;
        }
        return n + 3;
      });
    }, 18);
    return () => clearInterval(id);
  }, [text]);

  if (!text) return null;

  return (
    <div
      className="border-l-2 pl-6 py-1"
      style={{ borderColor: "var(--ink-faint)" }}
    >
      <p className="microlabel mb-3">{label ?? "Plain-English read"}</p>
      <p
        className="font-serif-d text-xl leading-relaxed"
        style={{ color: "var(--ink)" }}
      >
        {text.slice(0, shown)}
        {shown < text.length && (
          <span style={{ color: "var(--ink-faint)" }}>▎</span>
        )}
      </p>
      {narration.source === "fallback" && (
        <p className="text-xs mt-3" style={{ color: "var(--ink-faint)" }}>
          Generated from the numbers directly. Connect a Claude API key for richer commentary.
        </p>
      )}
    </div>
  );
}
