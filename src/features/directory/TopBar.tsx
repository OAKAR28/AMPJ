"use client";

import { ThemeSwitcher } from "@/features/theme/ThemeSwitcher";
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
    <header className="flex h-14 items-center justify-between gap-2.5 border-b border-hairline bg-canvas px-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <Link
          href="/"
          title="Back to milano asia home"
          className="inline-flex min-w-0 items-center gap-2 text-[17px] font-bold tracking-[-0.02em] text-ink transition-colors hover:text-restaurant whitespace-nowrap"
        >
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 shrink-0 rounded-full bg-restaurant"
          />
          <span className="truncate">milano asia</span>
        </Link>

        <span className="hidden text-[12px] font-medium text-ink-subtle tabular-nums whitespace-nowrap sm:inline">
          {milanTime} · {countLabel}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <ThemeSwitcher compact />

        <button
          type="button"
          onClick={onOpenSuggest}
          className="inline-flex h-8 items-center gap-1.5 rounded-[9px] bg-ink px-3 text-[12.5px] font-semibold text-canvas transition-opacity hover:opacity-90 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
          Add spot
        </button>
      </div>
    </header>
  );
}
