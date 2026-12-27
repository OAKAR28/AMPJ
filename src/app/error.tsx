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
      <div className="w-full max-w-md space-y-4 rounded-[18px] border border-hairline bg-surface p-7 shadow-[0_24px_54px_rgba(80,55,20,0.12)]">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-restaurant" />
          <p className="text-[12px] font-extrabold uppercase tracking-[0.16em] text-restaurant">
            Temporary hiccup
          </p>
        </div>

        <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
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
            className="inline-flex items-center gap-1.5 rounded-[12px] bg-restaurant px-4 py-2.5 text-[13.5px] font-extrabold text-surface hover:bg-restaurant/90"
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex items-center rounded-[12px] border border-hairline bg-canvas px-4 py-2.5 text-[13.5px] font-bold text-ink hover:border-ink/40"
          >
            Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}
