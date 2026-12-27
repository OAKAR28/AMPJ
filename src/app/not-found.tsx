import Link from "next/link";

export default function NotFoundPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas p-6 text-ink">
      <div className="w-full max-w-md space-y-4 rounded-[16px] border border-hairline bg-surface p-7 shadow-[var(--theme-shadow-elevated)]">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-restaurant" />
          <p className="text-[13px] font-semibold text-ink-subtle">
            404 · Not found
          </p>
        </div>
        <h1 className="text-[24px] font-bold leading-tight tracking-[-0.02em] text-ink">
          This page does not exist
        </h1>
        <p className="text-[14px] leading-relaxed text-ink-muted">
          The spot may have moved, closed permanently, or the link is no longer
          valid.
        </p>
        <div className="pt-2">
          <Link
            href="/explore"
            className="inline-flex h-10 items-center rounded-[10px] bg-ink px-5 text-[13.5px] font-semibold text-canvas transition-opacity hover:opacity-90 whitespace-nowrap"
          >
            Return to map
          </Link>
        </div>
      </div>
    </main>
  );
}
