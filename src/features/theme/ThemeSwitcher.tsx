"use client";

import { Flower2, Moon } from "lucide-react";
import { useTheme } from "./ThemeProvider";
import { THEMES } from "./themeConfig";

interface ThemeSwitcherProps {
  compact?: boolean;
  iconOnly?: boolean;
}

export function ThemeSwitcher({
  compact = false,
  iconOnly = false,
}: ThemeSwitcherProps) {
  const { theme, setTheme } = useTheme();

  return (
    <fieldset
      aria-label="Color theme"
      className={`glass-pill m-0 inline-flex shrink-0 items-center gap-0.5 rounded-[11px] p-0.5 ${
        compact ? "h-8" : "h-9"
      }`}
    >
      {THEMES.map((item) => {
        const active = item.id === theme;
        const Icon = item.id === "dark" ? Moon : Flower2;
        return (
          <button
            key={item.id}
            type="button"
            aria-pressed={active}
            aria-label={`${item.label} theme`}
            onClick={() => setTheme(item.id)}
            title={`Switch to ${item.label} theme`}
            className={`inline-flex h-full items-center justify-center gap-1.5 rounded-[9px] font-semibold transition-[background-color,color,box-shadow,transform] duration-200 active:scale-[0.97] whitespace-nowrap ${
              iconOnly
                ? "w-7 px-0 text-[11.5px]"
                : compact
                  ? "px-2 text-[11.5px]"
                  : "px-2.5 text-[12.5px]"
            } ${
              active
                ? item.id === "sakura"
                  ? "bg-restaurant text-on-restaurant shadow-[var(--theme-shadow-btn)]"
                  : "bg-ink text-canvas shadow-[var(--theme-shadow-btn)]"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            {!iconOnly ? (
              <span className={compact ? "hidden sm:inline" : "inline"}>
                {item.label}
              </span>
            ) : null}
          </button>
        );
      })}
    </fieldset>
  );
}
