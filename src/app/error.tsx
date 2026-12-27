"use client";

import { RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

interface ErrorBoundaryProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalErrorPage({ error, reset }: ErrorBoundaryProps) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      console.error("Milano Asia client error:", error);
    }
  }, [error]);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas p-6 text-ink">
      <div className="w-full max-w-md space-y-4 rounded-[16px] border border-hairline bg-surface p-7 shadow-[var(--theme-shadow-elevated)]">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-restaurant" />
          <p className="text-[13px] font-semibold text-restaurant">
            Temporary hiccup
          </p>
        </div>

        <h1 className="text-[24px] font-bold leading-tight tracking-[-0.02em] text-ink">
          Something interrupted the page
        </h1>

        <p className="text-[14px] leading-relaxed text-ink-muted">
          The view hit an unexpected error. Try reloading it or jump back to the
          homepage.
        </p>

        <div className="flex flex-wrap gap-2.5 pt-2">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-restaurant px-4 text-[13.5px] font-semibold text-on-restaurant transition-opacity hover:opacity-90 whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.5} />
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex h-10 items-center rounded-[10px] border border-hairline bg-canvas px-4 text-[13.5px] font-semibold text-ink hover:border-ink/40 whitespace-nowrap"
          >
            Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}
