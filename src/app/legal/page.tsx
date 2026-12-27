import { LegalClearStorageButton } from "@/features/legal/LegalClearStorageButton";
import { ThemeSwitcher } from "@/features/theme/ThemeSwitcher";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy, Cookies & Legal Notice",
  description:
    "EU GDPR, Italian Privacy Code (D.Lgs. 196/2003), Garante cookie notice, digital age of consent, copyright attributions, and venue takedown policy for milano asia.",
};

export default function LegalPage() {
  return (
    <div className="min-h-dvh text-ink">
      <header className="glass-surface sticky top-0 z-20 border-x-0 border-t-0">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-3 px-5 sm:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-ink transition-colors hover:opacity-80 whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            Back to home
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/explore"
              className="text-[13.5px] font-medium text-ink-muted hover:text-ink whitespace-nowrap"
            >
              Explore map
            </Link>
            <ThemeSwitcher compact />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-5 py-10 sm:px-8">
        <div className="glass-elevated space-y-3 rounded-[20px] p-6 sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-tint-sage px-3 py-1 text-[12px] font-semibold text-open">
            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
            EU GDPR · Italian D.Lgs. 196/2003 · Zero tracking cookies
          </div>
          <h1 className="text-[30px] font-bold tracking-[-0.025em] text-ink sm:text-[36px]">
            Privacy, Cookies &amp; Legal Notice
          </h1>
          <p className="text-[15px] leading-[1.6] text-ink-muted">
            milano asia is an independent, non-commercial community directory of
            Asian restaurants and Asian supermarkets in Milan, Italy. We collect
            the strict minimum data needed to run the directory and never sell,
            profile, or track visitors.
          </p>
          <p className="text-[12.5px] text-ink-subtle">
            Last updated: 27 December 2026 · Applicable law: Regulation (EU)
            2016/679 (GDPR) and Italian Legislative Decree 196/2003 (as amended
            by D.Lgs. 101/2018).
          </p>
        </div>

        {/* 1. Cookies & Local Storage (Italian Garante Guidelines) */}
        <section className="glass-surface space-y-3.5 rounded-[18px] p-6">
          <h2 className="text-[18px] font-semibold text-ink">
            1. Cookies &amp; Local Storage (Garante Privacy — Art. 122 D.Lgs.
            196/2003)
          </h2>
          <p className="text-[14px] leading-[1.6] text-ink-muted">
            This website uses <strong>zero advertising cookies</strong>,{" "}
            <strong>zero analytics cookies</strong>, and{" "}
            <strong>zero third-party tracking pixels</strong>. All fonts are
            self-hosted at build time, so your browser never contacts external
            font tracking servers.
          </p>
          <div className="overflow-x-auto rounded-[12px] border border-hairline">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-brief text-ink">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Storage key</th>
                  <th className="px-3.5 py-2.5 font-semibold">Type</th>
                  <th className="px-3.5 py-2.5 font-semibold">Purpose</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline text-ink-muted">
                <tr>
                  <td className="px-3.5 py-2.5 font-mono text-[12px] text-ink">
                    milano-asia-theme
                  </td>
                  <td className="px-3.5 py-2.5">localStorage (technical)</td>
                  <td className="px-3.5 py-2.5">
                    Remembers your chosen Dark or Sakura color theme.
                  </td>
                </tr>
                <tr>
                  <td className="px-3.5 py-2.5 font-mono text-[12px] text-ink">
                    milano-asia-saved-v1
                  </td>
                  <td className="px-3.5 py-2.5">localStorage (technical)</td>
                  <td className="px-3.5 py-2.5">
                    Saves your bookmarked Milan spots locally on your device
                    only.
                  </td>
                </tr>
                <tr>
                  <td className="px-3.5 py-2.5 font-mono text-[12px] text-ink">
                    __Host-milano_control_session
                  </td>
                  <td className="px-3.5 py-2.5">
                    HttpOnly Secure Cookie (admin only)
                  </td>
                  <td className="px-3.5 py-2.5">
                    Strictly technical session token set only when the site
                    administrator signs in to moderate submissions. Never set
                    for visitors.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-[13px] text-ink-subtle">
            Under the Italian Garante per la protezione dei dati personali
            Guidelines (10 June 2021), strictly technical storage requested by
            the user requires transparent notice rather than an intrusive
            tracking consent wall. You can wipe your local browser data anytime:
          </p>
          <div>
            <LegalClearStorageButton />
          </div>
        </section>

        {/* 2. Personal Data & GDPR */}
        <section className="glass-surface space-y-3 rounded-[18px] p-6">
          <h2 className="text-[18px] font-semibold text-ink">
            2. Personal Data Processing (GDPR Art. 6 &amp; Art. 13)
          </h2>
          <ul className="list-disc space-y-2 pl-5 text-[14px] leading-[1.6] text-ink-muted">
            <li>
              <strong className="text-ink">Browsing the map:</strong> No account
              or personal profile is required. If you tap <em>Near me</em>, your
              GPS coordinates stay strictly inside your browser memory to
              calculate walking distance and are never transmitted to our
              server.
            </li>
            <li>
              <strong className="text-ink">
                Voluntary community submissions, edits &amp; tasting notes:
              </strong>{" "}
              When you voluntarily submit a spot, edit, or note, we store the
              display name (nicknames or initials are encouraged) and text you
              provide in PostgreSQL hosted in the European Union (Neon EU
              Frankfurt,{" "}
              <span className="font-mono text-[12.5px]">eu-central-1</span>)
              based on your explicit consent (GDPR Art. 6(1)(a)).
            </li>
            <li>
              <strong className="text-ink">Security &amp; anti-abuse:</strong>{" "}
              To block spam, automated scraping, and malicious code uploads
              (GDPR Art. 6(1)(f) legitimate interest), rate-limiting evaluates
              request IP headers briefly in volatile server memory only — raw IP
              addresses are never saved to our database.
            </li>
            <li>
              <strong className="text-ink">
                Sub-processors &amp; external services:
              </strong>{" "}
              Hosting via Vercel; EU database via Neon (Frankfurt); map tiles
              from OpenFreeMap; address lookup via Photon / OpenStreetMap
              Nominatim; live venue hours and storefront photos proxied
              server-side via Google Places API (New) so your browser does not
              send requests directly to Google APIs when browsing listings.
            </li>
          </ul>
        </section>

        {/* 3. Digital Age of Consent */}
        <section className="glass-surface space-y-2.5 rounded-[18px] p-6">
          <h2 className="text-[18px] font-semibold text-ink">
            3. Digital Age of Consent (GDPR Art. 8 &amp; Italian Art.
            2-quinquies)
          </h2>
          <p className="text-[14px] leading-[1.6] text-ink-muted">
            Under Article 2-quinquies of the Italian Privacy Code (D.Lgs.
            196/2003 as amended by D.Lgs. 101/2018), the digital age of consent
            in Italy is <strong className="text-ink">14 years old</strong> (and
            up to <strong className="text-ink">16 years old</strong> in other EU
            Member States under GDPR Art. 8). Submitting personal information,
            tasting notes, or place suggestions requires meeting the digital
            consent age in your country or having verifiable consent from a
            parent or legal guardian. If you believe data from a minor was
            submitted without authorization, flag the listing via{" "}
            <em>Report issue</em> for immediate deletion.
          </p>
        </section>

        {/* 4. GDPR Rights & Garante */}
        <section className="glass-surface space-y-2.5 rounded-[18px] p-6">
          <h2 className="text-[18px] font-semibold text-ink">
            4. Your Rights &amp; Data Erasure (GDPR Art. 15–22)
          </h2>
          <p className="text-[14px] leading-[1.6] text-ink-muted">
            You have the right to request access, correction, portability,
            restriction, withdrawal of consent, or complete erasure of any
            display name or note you submitted. To request removal of a note or
            personal reference, open the relevant listing and click{" "}
            <strong className="text-ink">Report issue</strong> (select{" "}
            <em>Other</em> and mention your reference ID or display name) — the
            administrator processes deletion requests promptly. You also have
            the right to lodge a complaint with the Italian Data Protection
            Authority:{" "}
            <a
              href="https://www.garanteprivacy.it"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-ink underline underline-offset-4 hover:opacity-80"
            >
              Garante per la protezione dei dati personali (garanteprivacy.it)
            </a>
            .
          </p>
        </section>

        {/* 5. Copyright, Attributions & Venue Owners */}
        <section className="glass-surface space-y-2.5 rounded-[18px] p-6">
          <h2 className="text-[18px] font-semibold text-ink">
            5. Copyright, Attributions &amp; Venue Owner Rights
          </h2>
          <ul className="list-disc space-y-2 pl-5 text-[14px] leading-[1.6] text-ink-muted">
            <li>
              <strong className="text-ink">Google Maps / Places:</strong> Live
              business ratings, opening hours, review excerpts, and venue photos
              are provided dynamically via Google Places API (New) —{" "}
              <strong className="text-ink">Powered by Google</strong>.
              Photographer credits are preserved and photos are never re-hosted
              as static copies.
            </li>
            <li>
              <strong className="text-ink">
                OpenStreetMap &amp; OpenFreeMap:
              </strong>{" "}
              Baseline Milan street geometry and map tiles are provided by{" "}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-ink underline underline-offset-4"
              >
                © OpenStreetMap contributors
              </a>{" "}
              (ODbL) and OpenFreeMap.
            </li>
            <li>
              <strong className="text-ink">Original assets:</strong> All
              fallback plate illustrations and UI artwork are original SVG code
              created for this project; zero third-party stock images are
              redistributed.
            </li>
            <li>
              <strong className="text-ink">
                Restaurant &amp; Market Owners:
              </strong>{" "}
              Listings reflect publicly available business location and hours
              information. If you own or represent a venue listed here and want
              hours corrected or your listing updated/removed, click{" "}
              <em>Edit</em> or <em>Report issue</em> on your venue page for
              prompt review.
            </li>
          </ul>
        </section>
      </main>
    </div>
  );
}
