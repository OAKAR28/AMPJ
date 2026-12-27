"use client";

import {
  CUISINE_LABELS,
  DINING_STYLE_LABELS,
  MARKET_SCALE_LABELS,
  type Place,
  STOCK_TAG_LABELS,
  type UserCoords,
  formatPriceTier,
} from "@/domain/entities/place.schema";
import { formatDistance, haversineDistanceMeters } from "@/domain/services/geo";
import {
  type OpeningStatus,
  evaluateOpeningStatus,
} from "@/domain/services/hours";
import { getPlaceTypography } from "@/domain/services/placeTypography";
import { Bookmark, Navigation, Star } from "lucide-react";
import Link from "next/link";
import { MetroBadge } from "./MetroBadge";
import { PlaceThumbnail } from "./PlaceThumbnail";

interface PlaceListProps {
  places: readonly Place[];
  selectedPlaceId: string | null;
  hoveredPlaceId: string | null;
  userCoords: UserCoords | null;
  nowUtc: Date;
  statusById: ReadonlyMap<string, OpeningStatus>;
  isSaved: (placeId: string) => boolean;
  onToggleSaved: (place: Place) => void;
  onSelectPlace: (place: Place) => void;
  onOpenMaps: (place: Place) => void;
  onHoverPlace: (placeId: string | null) => void;
  onResetFilters: () => void;
}

function getSpecificCuisineLabel(
  place: Extract<Place, { kind: "restaurant" }>,
): string {
  const regional = place.cuisines.find(
    (c) => c !== "chinese" && c !== "japanese",
  );
  const chosen = regional ?? place.cuisines[0] ?? "chinese";
  return CUISINE_LABELS[chosen];
}

function getRowTags(place: Place): [string, string] {
  if (place.kind === "restaurant") {
    return [
      getSpecificCuisineLabel(place),
      DINING_STYLE_LABELS[place.diningStyle],
    ];
  }
  const firstStock = place.stockTags[0];
  return [
    MARKET_SCALE_LABELS[place.scale],
    firstStock ? STOCK_TAG_LABELS[firstStock] : "Asian grocery",
  ];
}

function formatReadableStatus(
  status: OpeningStatus,
  isEstimated: boolean,
): string {
  if (isEstimated) {
    return "Est. hours";
  }
  if (status.isOpen) {
    return status.statusLabel
      .replace(/^OPEN UNTIL /, "Open until ")
      .replace(/^OPEN 24 HOURS$/, "Open 24h");
  }
  return status.statusLabel
    .replace(/^OPENS /, "Opens ")
    .replace(/^CLOSED · OPENS /, "Opens ")
    .replace(/^TEMPORARILY CLOSED$/, "Closed");
}

export function PlaceList({
  places,
  selectedPlaceId,
  hoveredPlaceId,
  userCoords,
  nowUtc,
  statusById,
  isSaved,
  onToggleSaved,
  onSelectPlace,
  onOpenMaps,
  onHoverPlace,
  onResetFilters,
}: PlaceListProps) {
  if (places.length === 0) {
    return (
      <div className="p-8 text-center">
        <div className="mx-auto max-w-xs rounded-[16px] border border-hairline bg-surface p-6 shadow-[var(--theme-shadow-card)]">
          <p className="text-[16px] font-semibold text-ink">
            No matching spots
          </p>
          <p className="mt-1.5 text-[13.5px] text-ink-muted">
            Adjust district, search text, saved list, or open-now filters.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 inline-flex h-9 items-center rounded-[9px] bg-ink px-4 text-[13px] font-semibold text-canvas transition-opacity hover:opacity-90 whitespace-nowrap"
          >
            Reset filters
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 py-3.5 pb-28 lg:pb-8">
      <ul className="space-y-2.5">
        {places.map((place) => {
          const isSelected = selectedPlaceId === place.id;
          const isHovered = hoveredPlaceId === place.id;
          const saved = isSaved(place.id);
          const status =
            statusById.get(place.id) ??
            evaluateOpeningStatus(place.openingHours, nowUtc);
          const isEstimated = place.hoursSource === "estimated";
          const distanceLabel = userCoords
            ? formatDistance(
                haversineDistanceMeters(userCoords, place.coordinates),
              )
            : null;
          const [tagOne, tagTwo] = getRowTags(place);
          const typography = getPlaceTypography(place);

          return (
            <li
              key={place.id}
              onMouseEnter={() => onHoverPlace(place.id)}
              onMouseLeave={() => onHoverPlace(null)}
              className={`glass-surface glass-card-hover relative flex items-start gap-3 rounded-[14px] p-3 ${
                isSelected
                  ? "!border-ink shadow-[var(--theme-shadow-elevated)]"
                  : isHovered
                    ? "!border-ink/50"
                    : ""
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectPlace(place)}
                onFocus={() => onHoverPlace(place.id)}
                onBlur={() => onHoverPlace(null)}
                className="flex min-w-0 flex-1 items-start gap-3 text-left"
              >
                <PlaceThumbnail place={place} />

                <div className="min-w-0 flex-1 space-y-1.5">
                  {/* Row 1: Title + Native Script + Right-Aligned Price */}
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex min-w-0 items-baseline gap-1.5">
                      <h2
                        className={`${typography.titleClassName} truncate text-[15px] font-semibold leading-snug text-ink`}
                      >
                        {place.name}
                      </h2>
                      {place.nativeName ? (
                        <span
                          lang={typography.nativeLang}
                          className={`${typography.nativeClassName} hidden truncate text-[12px] text-ink-subtle sm:inline`}
                        >
                          {place.nativeName}
                        </span>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-[12px] font-medium text-ink-subtle tabular-nums">
                      {formatPriceTier(place.priceTier)}
                    </span>
                  </div>

                  {/* Row 2: One-Line Preview */}
                  <p className="truncate text-[13px] leading-[1.35] text-ink-muted">
                    {place.shortPreview}
                  </p>

                  {/* Row 3: Metro + Rating (left) | Clean Status (right, zero orphan middots) */}
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[12px] font-medium text-ink-muted tabular-nums">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="inline-flex min-w-0 items-center gap-1 text-ink">
                        <MetroBadge line={place.nearestMetro.line} />
                        <span className="truncate">
                          {place.nearestMetro.station}
                        </span>
                      </span>
                      {place.googleRating ? (
                        <span className="inline-flex shrink-0 items-center gap-0.5 text-ink">
                          <Star
                            className="h-3 w-3 text-saffron"
                            fill="currentColor"
                          />
                          {place.googleRating.toFixed(1)}
                        </span>
                      ) : null}
                      {distanceLabel ? (
                        <span className="shrink-0 text-ink-subtle">
                          {distanceLabel}
                        </span>
                      ) : null}
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-semibold ${
                        isEstimated
                          ? "text-ink-subtle"
                          : status.isOpen
                            ? "text-open"
                            : "text-closed"
                      }`}
                    >
                      {!isEstimated ? (
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            status.isOpen ? "bg-open" : "bg-closed"
                          }`}
                        />
                      ) : null}
                      {formatReadableStatus(status, isEstimated)}
                    </span>
                  </div>

                  {/* Row 4: Quiet Category Tags */}
                  <div className="flex items-center gap-1.5 pt-0.5">
                    <span
                      className={`rounded-[6px] px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                        place.kind === "restaurant"
                          ? "bg-tint-terracotta text-restaurant"
                          : "bg-tint-sage text-open"
                      }`}
                    >
                      {tagOne}
                    </span>
                    <span className="rounded-[6px] bg-brief px-2 py-0.5 text-[11px] font-medium text-ink-muted whitespace-nowrap">
                      {tagTwo}
                    </span>
                  </div>
                </div>
              </button>

              {/* Quick Actions: Exact 36x36 Aligned Column */}
              <div className="flex shrink-0 flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => onToggleSaved(place)}
                  aria-label={
                    saved
                      ? `Remove ${place.name} from saved`
                      : `Save ${place.name}`
                  }
                  title={saved ? "Remove from saved" : "Save spot"}
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-[9px] border transition-colors ${
                    saved
                      ? "border-ink bg-ink text-canvas"
                      : "border-hairline bg-canvas text-ink-muted hover:border-ink/40 hover:text-ink"
                  }`}
                >
                  <Bookmark
                    className="h-4 w-4"
                    strokeWidth={1.5}
                    fill={saved ? "currentColor" : "none"}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => onOpenMaps(place)}
                  aria-label={`Open directions for ${place.name}`}
                  title="Open device directions"
                  className="btn-glass-hover inline-flex h-9 w-9 items-center justify-center rounded-[9px] text-ink-muted hover:text-ink"
                >
                  <Navigation className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-1 pt-4 text-[11.5px] text-ink-subtle">
        <Link
          href="/legal"
          className="font-medium text-ink-muted underline underline-offset-4 hover:text-ink"
        >
          Privacy, Cookies &amp; Legal
        </Link>
        <span>Powered by Google · © OSM</span>
      </div>
    </div>
  );
}
