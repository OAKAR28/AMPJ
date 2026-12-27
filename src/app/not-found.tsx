import Link from "next/link";

export default function NotFoundPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas p-6 text-ink">
      <div className="w-full max-w-md space-y-4 rounded-[18px] border border-hairline bg-surface p-7 shadow-[0_24px_54px_rgba(80,55,20,0.12)]">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-restaurant" />
          <p className="text-[12px] font-extrabold uppercase tracking-[0.16em] text-ink-subtle">
            404 · Not found
          </p>
        </div>
        <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
          This page does not exist
        </h1>
        <p className="text-[14px] leading-relaxed text-ink-muted">
          The spot may have moved, closed permanently, or the link is no longer
          valid.
        </p>
        <div className="pt-2">
          <Link
            href="/explore"
            className="inline-block rounded-[12px] bg-ink px-5 py-2.5 text-[13.5px] font-bold text-canvas hover:bg-ink/90"
          >
            Return to map
          </Link>
        </div>
      </div>
    </main>
  );
}
