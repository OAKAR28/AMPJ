"use client";

import {
  CUISINE_LABELS,
  type Cuisine,
  DIETARY_TAG_LABELS,
  type DietaryTag,
  MARKET_SCALE_LABELS,
  type MarketScale,
  type PlaceFilter,
  type PlaceKindFilter,
  STOCK_TAG_LABELS,
  type SortMode,
  SortModeSchema,
  type StockTag,
  ZONE_LABELS,
  ZoneSchema,
} from "@/domain/entities/place.schema";
import { Bookmark, ChevronDown, Search, X } from "lucide-react";
import { useEffect, useRef } from "react";

const FEATURED_CUISINES: readonly Cuisine[] = [
  "chinese",
  "sichuan",
  "cantonese",
  "japanese",
  "ramen",
  "izakaya",
  "korean",
  "thai",
  "vietnamese",
  "filipino",
  "hotpot-bbq",
];

const FEATURED_DIETARY: readonly DietaryTag[] = [
  "halal",
  "veg-friendly",
  "late-night",
  "solo-friendly",
];

const FEATURED_STOCK_TAGS: readonly StockTag[] = [
  "fresh-produce",
  "frozen-hotpot",
  "fresh-tofu",
  "snacks-drinks",
  "kitchenware",
  "halal-meat",
  "k-beauty",
  "bulk-rice",
];

const MARKET_SCALES: readonly MarketScale[] = ["mini-market", "supermarket"];

const KIND_SEGMENTS = [
  { key: "all", label: "All", dotClass: null },
  { key: "restaurant", label: "Restaurants", dotClass: "bg-restaurant" },
  { key: "market", label: "Markets", dotClass: "bg-market" },
] as const;

interface FilterControlsProps {
  filter: PlaceFilter;
  openNowCount: number;
  savedCount: number;
  savedOnly: boolean;
  hasActiveFilters: boolean;
  onToggleSavedOnly: () => void;
  onUpdateFilter: (patch: Partial<PlaceFilter>) => void;
  onResetFilters: () => void;
}

export function FilterControls({
  filter,
  openNowCount,
  savedCount,
  savedOnly,
  hasActiveFilters,
  onToggleSavedOnly,
  onUpdateFilter,
  onResetFilters,
}: FilterControlsProps) {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchValue = filter.q ?? "";

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target;
      const isEditable =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.isContentEditable);
      if (isEditable) {
        return;
      }
      event.preventDefault();
      searchInputRef.current?.focus();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  function handleKindChange(nextKind: PlaceKindFilter): void {
    if (nextKind === "restaurant") {
      onUpdateFilter({
        kind: nextKind,
        scale: undefined,
        stockTag: undefined,
      });
    } else if (nextKind === "market") {
      onUpdateFilter({
        kind: nextKind,
        cuisine: undefined,
        diningStyle: undefined,
        authenticOnly: undefined,
        dietaryTag: undefined,
      });
    } else {
      onUpdateFilter({
        kind: "all",
        cuisine: undefined,
        diningStyle: undefined,
        authenticOnly: undefined,
        dietaryTag: undefined,
        scale: undefined,
        stockTag: undefined,
      });
    }
  }

  return (
    <div className="space-y-3 border-b border-hairline bg-canvas px-4 py-3.5">
      {/* Search Input */}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          searchInputRef.current?.blur();
        }}
        className="relative"
      >
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
          strokeWidth={1.5}
        />
        <input
          ref={searchInputRef}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={searchValue}
          onChange={(event) => {
            const nextValue = event.target.value;
            onUpdateFilter({ q: nextValue.length > 0 ? nextValue : undefined });
          }}
          placeholder="Search dishes, spots, streets, or metro"
          aria-label="Search Milan Asian restaurants and markets"
          className="h-10 w-full rounded-[10px] border border-hairline bg-surface pl-10 pr-10 text-[13.5px] text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
        />
        {searchValue.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              onUpdateFilter({ q: undefined });
              searchInputRef.current?.focus();
            }}
            aria-label="Clear search query"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-[7px] p-1 text-ink-muted hover:bg-brief hover:text-ink"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        ) : (
          <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 items-center rounded-[6px] border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[11px] leading-none text-ink-subtle lg:inline-flex">
            /
          </kbd>
        )}
      </form>

      {/* 3-Way Category Segment Switcher */}
      <div
        role="tablist"
        aria-label="Category filter"
        className="grid grid-cols-3 gap-1 rounded-[10px] border border-hairline bg-brief p-1"
      >
        {KIND_SEGMENTS.map((segment) => {
          const active = filter.kind === segment.key;
          return (
            <button
              key={segment.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleKindChange(segment.key)}
              className={`flex h-8 items-center justify-center gap-1.5 rounded-[7px] text-[13px] font-semibold transition-colors whitespace-nowrap ${
                active ? "bg-ink text-canvas" : "text-ink-muted hover:text-ink"
              }`}
            >
              {segment.dotClass ? (
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 shrink-0 rounded-full ${segment.dotClass}`}
                />
              ) : null}
              <span>{segment.label}</span>
            </button>
          );
        })}
      </div>

      {/* Uniform-Height Horizontal Filter Row (36px Controls) */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        <div className="relative shrink-0">
          <select
            aria-label="Filter by Milan zone"
            value={filter.zone ?? ""}
            onChange={(event) => {
              const raw = event.target.value;
              if (!raw) {
                onUpdateFilter({ zone: undefined });
                return;
              }
              const parsed = ZoneSchema.safeParse(raw);
              if (parsed.success) {
                onUpdateFilter({ zone: parsed.data });
              }
            }}
            className="h-9 appearance-none rounded-[9px] border border-hairline bg-surface pl-3 pr-8 text-[12.5px] font-semibold text-ink transition-colors hover:border-ink/40 focus:border-ink focus:outline-none whitespace-nowrap"
          >
            <option value="">All districts</option>
            {ZoneSchema.options.map((zoneKey) => (
              <option key={zoneKey} value={zoneKey}>
                {ZONE_LABELS[zoneKey]}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
            strokeWidth={1.75}
          />
        </div>

        <button
          type="button"
          onClick={() =>
            onUpdateFilter({ openNow: filter.openNow ? undefined : true })
          }
          className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[9px] border px-3 text-[12.5px] font-semibold tabular-nums transition-colors whitespace-nowrap ${
            filter.openNow
              ? "border-open bg-open text-on-open"
              : "border-hairline bg-surface text-ink-muted hover:border-ink/40 hover:text-ink"
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 shrink-0 rounded-full ${
              filter.openNow ? "bg-on-open" : "bg-open"
            }`}
          />
          Open ({openNowCount})
        </button>

        {savedCount > 0 || savedOnly ? (
          <button
            type="button"
            onClick={onToggleSavedOnly}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[9px] border px-3 text-[12.5px] font-semibold tabular-nums transition-colors whitespace-nowrap ${
              savedOnly
                ? "border-ink bg-ink text-canvas"
                : "border-hairline bg-surface text-ink-muted hover:border-ink/40 hover:text-ink"
            }`}
          >
            <Bookmark
              className="h-3.5 w-3.5 shrink-0"
              strokeWidth={1.5}
              fill={savedOnly ? "currentColor" : "none"}
            />
            Saved ({savedCount})
          </button>
        ) : null}

        <div className="relative shrink-0">
          <select
            aria-label="Sort listings"
            value={filter.sortBy ?? "default"}
            onChange={(event) => {
              const parsed = SortModeSchema.safeParse(event.target.value);
              if (parsed.success) {
                const nextSort: SortMode | undefined =
                  parsed.data === "default" ? undefined : parsed.data;
                onUpdateFilter({ sortBy: nextSort });
              }
            }}
            className="h-9 appearance-none rounded-[9px] border border-hairline bg-surface pl-3 pr-8 text-[12.5px] font-semibold text-ink transition-colors hover:border-ink/40 focus:border-ink focus:outline-none whitespace-nowrap"
          >
            <option value="default">Sort: Open first</option>
            <option value="price-asc">Price: € to €€€</option>
            <option value="price-desc">Price: €€€ to €</option>
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
            strokeWidth={1.75}
          />
        </div>

        {hasActiveFilters ? (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex h-9 shrink-0 items-center rounded-[9px] border border-hairline bg-brief px-3 text-[12.5px] font-semibold text-ink transition-colors hover:border-ink/40 whitespace-nowrap"
          >
            Clear
          </button>
        ) : null}
      </div>

      {/* Restaurant Sub-Filters */}
      {filter.kind === "restaurant" ? (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() =>
              onUpdateFilter({
                authenticOnly: filter.authenticOnly ? undefined : true,
              })
            }
            className={`inline-flex h-8 shrink-0 items-center rounded-[8px] border px-2.5 text-[12px] font-semibold transition-colors whitespace-nowrap ${
              filter.authenticOnly
                ? "border-restaurant bg-restaurant text-on-restaurant"
                : "border-restaurant/40 bg-tint-terracotta text-restaurant hover:border-restaurant"
            }`}
          >
            Authentic only
          </button>

          {FEATURED_CUISINES.map((cuisine) => {
            const active = filter.cuisine === cuisine;
            return (
              <button
                key={cuisine}
                type="button"
                onClick={() =>
                  onUpdateFilter({ cuisine: active ? undefined : cuisine })
                }
                className={`inline-flex h-8 shrink-0 items-center rounded-[8px] border px-2.5 text-[12px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "border-ink bg-ink text-canvas"
                    : "border-hairline bg-surface text-ink-muted hover:border-ink/40 hover:text-ink"
                }`}
              >
                {CUISINE_LABELS[cuisine]}
              </button>
            );
          })}

          <span
            aria-hidden="true"
            className="mx-1 h-4 w-px shrink-0 bg-hairline"
          />

          {FEATURED_DIETARY.map((dietary) => {
            const active = filter.dietaryTag === dietary;
            return (
              <button
                key={dietary}
                type="button"
                onClick={() =>
                  onUpdateFilter({ dietaryTag: active ? undefined : dietary })
                }
                className={`inline-flex h-8 shrink-0 items-center rounded-[8px] border px-2.5 text-[12px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "border-open bg-open text-on-open"
                    : "border-hairline bg-surface text-ink-muted hover:border-open/50 hover:text-ink"
                }`}
              >
                {DIETARY_TAG_LABELS[dietary]}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Market Sub-Filters */}
      {filter.kind === "market" ? (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {MARKET_SCALES.map((scale) => {
            const active = filter.scale === scale;
            return (
              <button
                key={scale}
                type="button"
                onClick={() =>
                  onUpdateFilter({ scale: active ? undefined : scale })
                }
                className={`inline-flex h-8 shrink-0 items-center rounded-[8px] border px-2.5 text-[12px] font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? "border-market bg-market text-on-market"
                    : "border-market/40 bg-tint-sage text-open hover:border-market"
                }`}
              >
                {MARKET_SCALE_LABELS[scale]}
              </button>
            );
          })}

          {FEATURED_STOCK_TAGS.map((stockTag) => {
            const active = filter.stockTag === stockTag;
            return (
              <button
                key={stockTag}
                type="button"
                onClick={() =>
                  onUpdateFilter({ stockTag: active ? undefined : stockTag })
                }
                className={`inline-flex h-8 shrink-0 items-center rounded-[8px] border px-2.5 text-[12px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "border-ink bg-ink text-canvas"
                    : "border-hairline bg-surface text-ink-muted hover:border-ink/40 hover:text-ink"
                }`}
              >
                {STOCK_TAG_LABELS[stockTag]}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
