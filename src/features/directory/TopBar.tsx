"use client";

import { Plus } from "lucide-react";
import Link from "next/link";

interface TopBarProps {
  totalCount: number;
  milanTime: string;
  onOpenSuggest: () => void;
}

export function TopBar({ totalCount, milanTime, onOpenSuggest }: TopBarProps) {
  const countLabel = totalCount === 1 ? "1 spot" : `${totalCount} spots`;

  return (
    <header className="flex items-center justify-between gap-3 border-b border-hairline bg-canvas px-4 py-3.5">
      <div className="flex min-w-0 items-center gap-3">
        <Link
          href="/"
          title="Back to milano asia home"
          className="inline-flex min-w-0 items-center gap-2 text-[18px] font-extrabold tracking-[-0.02em] text-ink transition-colors hover:text-restaurant"
        >
          <span
            aria-hidden="true"
            className="h-3 w-3 shrink-0 rounded-full bg-restaurant"
          />
          <span className="truncate">milano asia</span>
        </Link>

        <span className="hidden rounded-full border border-hairline bg-surface px-2.5 py-0.5 text-[11.5px] font-semibold text-ink-muted tabular-nums sm:inline-flex">
          MI {milanTime}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        <span className="text-[12.5px] font-semibold text-ink-subtle tabular-nums whitespace-nowrap">
          {countLabel}
        </span>

        <button
          type="button"
          onClick={onOpenSuggest}
          className="inline-flex items-center gap-1.5 rounded-[10px] bg-ink px-3 py-1.5 text-[12.5px] font-bold text-canvas transition-colors hover:bg-ink/90 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
          Add spot
        </button>
      </div>
    </header>
  );
}
