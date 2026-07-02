import { useState } from "react";
import { CONTACT_EMAIL, FOOTER_DISCLAIMER } from "../disclaimers.js";

function ContrastToggle() {
  const [on, setOn] = useState(
    () =>
      typeof document !== "undefined" &&
      document.documentElement.classList.contains("hc")
  );
  const toggle = () => {
    const next = !on;
    setOn(next);
    document.documentElement.classList.toggle("hc", next);
    try {
      localStorage.setItem("ic-contrast", next ? "on" : "off");
    } catch {
      /* ignore */
    }
  };
  return (
    <button
      type="button"
      onClick={toggle}
      className="btn-ghost"
      aria-pressed={on}
      style={{ padding: "8px 14px" }}
    >
      {on ? "High contrast: on" : "High contrast: off"}
    </button>
  );
}

export default function Footer({ navigate }) {
  const go = (to) => (e) => {
    e.preventDefault();
    navigate(to);
  };

  return (
    <footer className="border-t" style={{ borderColor: "var(--line-soft)" }}>
      <div className="max-w-[1200px] mx-auto px-6 sm:px-12 py-12">
        <p
          className="text-sm leading-relaxed mb-8"
          style={{ color: "var(--ink-faint)", maxWidth: "78ch" }}
        >
          {FOOTER_DISCLAIMER}
        </p>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm" style={{ color: "var(--ink-faint)" }}>
            &copy; {new Date().getFullYear()} IndexCheck. Stateless by design:
            no login, no signup, no database of what you own.
          </p>
          <nav className="flex items-center gap-6 text-sm" aria-label="Legal">
            <ContrastToggle />
            <a
              href="/terms"
              onClick={go("/terms")}
              style={{ color: "var(--ink-dim)" }}
            >
              Terms
            </a>
            <a
              href="/privacy"
              onClick={go("/privacy")}
              style={{ color: "var(--ink-dim)" }}
            >
              Privacy
            </a>
            <a href={`mailto:${CONTACT_EMAIL}`} style={{ color: "var(--ink-dim)" }}>
              Contact
            </a>
          </nav>
        </div>
      </div>
    </footer>
  );
}
