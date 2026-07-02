import Footer from "../components/Footer.jsx";

/*
 * Shared frame for legal pages: minimal header, serif title, dated, with
 * "In plain terms" callouts so the legalese stays readable. Same visual
 * language as the rest of the site.
 */

export function PlainTerms({ children }) {
  return (
    <div className="how-tech" style={{ margin: "14px 0 0" }}>
      <p className="how-tech-label">In plain terms</p>
      <p style={{ fontSize: 14, lineHeight: 1.7, color: "var(--ink-dim)", margin: 0 }}>
        {children}
      </p>
    </div>
  );
}

export function LegalSection({ n, title, children }) {
  return (
    <section className="mb-12">
      <h2
        className="font-serif-d mb-4"
        style={{ fontSize: 24, fontWeight: 500, letterSpacing: "-0.01em" }}
      >
        <span className="figure" style={{ color: "var(--ink-faint)", marginRight: 12 }}>
          {String(n).padStart(2, "0")}
        </span>
        {title}
      </h2>
      <div
        className="text-[15px] leading-relaxed flex flex-col gap-4"
        style={{ color: "var(--ink-dim)", maxWidth: "70ch" }}
      >
        {children}
      </div>
    </section>
  );
}

export default function LegalLayout({ navigate, label, title, effective, children }) {
  return (
    <div className="min-h-screen flex flex-col">
      <nav className="flex items-center justify-between px-6 sm:px-12 py-7 max-w-[1200px] w-full mx-auto">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            navigate("/");
          }}
          className="font-serif-d text-xl tracking-tight"
          style={{ color: "var(--ink)" }}
        >
          IndexCheck
        </a>
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            navigate("/");
          }}
          className="btn-ghost"
        >
          Back to the tool
        </a>
      </nav>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-6 sm:px-12 pt-12 pb-24">
        <p className="microlabel mb-8">{label}</p>
        <h1
          className="font-serif-d mb-3"
          style={{
            fontSize: "clamp(34px, 4.5vw, 56px)",
            fontWeight: 500,
            letterSpacing: "-0.015em",
            lineHeight: 1.1,
          }}
        >
          {title}
        </h1>
        <p className="figure text-sm mb-16" style={{ color: "var(--ink-faint)" }}>
          Effective {effective}
        </p>
        {children}
      </main>

      <Footer navigate={navigate} />
    </div>
  );
}
