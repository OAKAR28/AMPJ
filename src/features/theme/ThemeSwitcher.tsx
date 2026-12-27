"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTheme } from "./ThemeProvider";
import { THEMES, type ThemeId, getThemeMeta } from "./themeConfig";

interface ThemeSwitcherProps {
  compact?: boolean;
  align?: "left" | "right";
}

export function ThemeSwitcher({
  compact = false,
  align = "right",
}: ThemeSwitcherProps) {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const current = getThemeMeta(theme);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  function handleSelect(next: ThemeId): void {
    setTheme(next);
    setOpen(false);
  }

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Color theme: ${current.label}`}
        title={`Theme: ${current.label}`}
        className={`inline-flex items-center gap-2 rounded-[10px] border border-hairline bg-surface font-medium text-ink transition-colors hover:border-ink/40 whitespace-nowrap ${
          compact ? "h-8 px-2.5 text-[12px]" : "h-9 px-3 text-[13px]"
        }`}
      >
        <span
          aria-hidden="true"
          className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border"
          style={{
            backgroundColor: current.swatchBg,
            borderColor: current.swatchBorder,
          }}
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: current.swatchAccent }}
          />
        </span>
        <span className={compact ? "hidden sm:inline" : "inline"}>
          {current.label}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
          strokeWidth={1.5}
        />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Choose color theme"
          className={`animate-fade-in-up absolute top-[calc(100%+8px)] z-50 w-60 overflow-hidden rounded-[14px] border border-hairline bg-surface p-1.5 shadow-[var(--theme-shadow-floating)] ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          <p className="px-2.5 py-1.5 text-[11.5px] font-medium text-ink-subtle">
            Color theme
          </p>
          <div className="space-y-0.5">
            {THEMES.map((item) => {
              const active = item.id === theme;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => handleSelect(item.id)}
                  className={`flex w-full items-center justify-between gap-3 rounded-[10px] px-2.5 py-2 text-left transition-colors ${
                    active
                      ? "bg-brief text-ink"
                      : "text-ink-muted hover:bg-canvas hover:text-ink"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="flex h-6 w-6 shrink-0 items-center justify-center gap-0.5 rounded-[7px] border"
                      style={{
                        backgroundColor: item.swatchBg,
                        borderColor: item.swatchBorder,
                      }}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: item.swatchAccent }}
                      />
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: item.swatchSecondary }}
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-ink">
                        {item.label}
                      </p>
                      <p className="truncate text-[11.5px] text-ink-subtle">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                  {active ? (
                    <Check
                      className="h-4 w-4 shrink-0 text-restaurant"
                      strokeWidth={1.75}
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
