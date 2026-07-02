import LegalLayout, { LegalSection, PlainTerms } from "./LegalLayout.jsx";
import { CONTACT_EMAIL } from "../disclaimers.js";

export default function Privacy({ navigate }) {
  return (
    <LegalLayout
      navigate={navigate}
      label="Legal &middot; Privacy"
      title="Privacy Policy"
      effective="June 12, 2026"
    >
      <LegalSection n={1} title="The short version">
        <p>
          IndexCheck is built to know as little about you as possible. There
          are no accounts, no profiles, and no database of portfolios. The
          tickers and weights you enter are processed in memory to compute
          your results and are not saved. What remains is the minimal
          operational data any website generates, described below.
        </p>
        <PlainTerms>
          We cannot sell, leak, or lose what we never store. Your portfolio
          stays yours.
        </PlainTerms>
      </LegalSection>

      <LegalSection n={2} title="What we do not collect">
        <p>
          We do not collect names, email addresses, account credentials,
          brokerage connections, or payment information. We do not store the
          portfolios you enter, and we do not build any profile linking a
          person to holdings. We do not sell or share personal information
          with data brokers or advertisers.
        </p>
      </LegalSection>

      <LegalSection n={3} title="What is processed, briefly, to serve you">
        <p>
          When you run a stress test, the tickers and weights you entered are
          sent to our server, used in memory to compute results, and
          returned. Price history for the tickers involved may be cached in
          server memory by ticker symbol to keep the Service fast; this cache
          is never keyed to you or to a portfolio, and it disappears when the
          server restarts.
        </p>
        <PlainTerms>
          Your tickers travel to our server, get computed on, and come back.
          Nothing about your particular mix is written down.
        </PlainTerms>
      </LegalSection>

      <LegalSection n={4} title="Server logs and IP addresses">
        <p>
          Like virtually all web services, our hosting infrastructure may
          record standard request logs, which can include IP address, browser
          user agent, request path, timestamp, and response status. We use
          such logs only for security (such as rate limiting and abuse
          prevention) and reliability (diagnosing errors and outages). Logs
          are retained for a short operational window and are not used to
          identify or profile users.
        </p>
        <PlainTerms>
          Standard web-server logs exist, mainly so we can stop abuse and fix
          outages. We do not use them to figure out who you are.
        </PlainTerms>
      </LegalSection>

      <LegalSection n={5} title="Analytics and error monitoring">
        <p>
          As of the effective date, the Service runs no third-party analytics
          and no third-party error monitoring. If we add either, we will
          prefer privacy-respecting tools, will not record the contents of
          portfolios in them, and will update this policy before they go
          live.
        </p>
        <PlainTerms>
          No trackers today. If that ever changes, this page changes first
          and your holdings stay out of it.
        </PlainTerms>
      </LegalSection>

      <LegalSection n={6} title="Third-party processors">
        <p>
          Two categories of third parties are involved in serving you. First,
          hosting providers, which run our servers and see standard request
          metadata as described above. Second, when plain-language narration
          is enabled, the numerical results of your stress test (scenario
          statistics such as drawdown percentages and ticker symbols, never
          your IP address or any identifier) are sent to Anthropic's API to
          generate the explanation text. Market data is fetched by our server
          from its data source; your identity is not part of that request.
        </p>
        <PlainTerms>
          Our hosting company sees normal web traffic. The AI that writes
          explanations sees only the anonymous numbers in your results.
        </PlainTerms>
      </LegalSection>

      <LegalSection n={7} title="Cookies and local storage">
        <p>
          The Service does not set tracking cookies and does not use browser
          local storage to record your portfolio or activity. The only thing
          stored in your browser is a single accessibility preference (whether
          you turned on high-contrast mode), which never leaves your device and
          identifies nothing about you.
        </p>
        <PlainTerms>
          No tracking cookies. The one thing saved locally is your
          high-contrast on or off choice, and it stays on your device.
        </PlainTerms>
      </LegalSection>

      <LegalSection n={8} title="Children">
        <p>
          The Service is not directed at children under 13 (or the equivalent
          minimum age in your jurisdiction), and we do not knowingly collect
          personal information from them. Since we collect no account
          information from anyone, there is no child data to request or
          delete.
        </p>
      </LegalSection>

      <LegalSection n={9} title="Your rights">
        <p>
          Privacy laws such as the GDPR and CCPA grant rights to access,
          correct, or delete personal data. Because we keep no accounts and
          no stored portfolios, there is typically nothing for us to look up
          about you. For anything relating to operational logs, contact us
          and we will respond within the timeframe the applicable law
          requires.
        </p>
        <PlainTerms>
          You can always ask. The honest answer will usually be that we have
          nothing on file about you.
        </PlainTerms>
      </LegalSection>

      <LegalSection n={10} title="Changes to this policy">
        <p>
          If our practices change, we will update this page and its effective
          date before the change takes effect.
        </p>
      </LegalSection>

      <LegalSection n={11} title="Contact">
        <p>
          Privacy questions: <a href={`mailto:${CONTACT_EMAIL}`} style={{ color: "var(--ink)" }}>{CONTACT_EMAIL}</a>
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
