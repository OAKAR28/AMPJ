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
    .replace(/^CLOSED · OPENS /, "Closed · opens ")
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
        <div className="mx-auto max-w-xs rounded-[18px] border border-hairline bg-surface p-6 shadow-[0_8px_24px_rgba(80,55,20,0.06)]">
          <p className="text-[16px] font-extrabold text-ink">
            No matching spots
          </p>
          <p className="mt-1.5 text-[13.5px] text-ink-muted">
            Adjust district, search text, saved list, or open-now filters.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 rounded-[10px] bg-ink px-4 py-2 text-[13px] font-bold text-canvas hover:bg-ink/90"
          >
            Reset filters
          </button>
        </div>
      </div>
    );
  }

  return (
    <ul className="space-y-2.5 bg-canvas px-3.5 py-3.5 pb-28 lg:pb-8">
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
            className={`relative flex items-start gap-3 rounded-[16px] border p-3 transition-[border-color,box-shadow,background-color] duration-150 ${
              isSelected
                ? "border-ink bg-surface shadow-[0_12px_28px_rgba(80,55,20,0.12)]"
                : isHovered
                  ? "border-ink/40 bg-surface shadow-[0_8px_20px_rgba(80,55,20,0.08)]"
                  : "border-hairline bg-surface hover:border-ink/35"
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

              <div className="min-w-0 flex-1 space-y-1.5 pr-1">
                <div className="flex items-baseline gap-2">
                  <h2
                    className={`${typography.titleClassName} truncate text-[15.5px] font-extrabold leading-snug text-ink`}
                  >
                    {place.name}
                  </h2>
                  {place.nativeName ? (
                    <span
                      lang={typography.nativeLang}
                      className={`${typography.nativeClassName} hidden truncate text-[12.5px] text-ink-subtle sm:inline`}
                    >
                      {place.nativeName}
                    </span>
                  ) : null}
                </div>

                <p className="truncate text-[13px] leading-[1.35] text-ink-muted">
                  {place.shortPreview}
                </p>

                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] font-semibold text-ink-muted tabular-nums">
                  <span className="inline-flex items-center gap-1 text-ink">
                    <MetroBadge line={place.nearestMetro.line} />
                    <span>{place.nearestMetro.station}</span>
                  </span>
                  <span>·</span>
                  <span>{formatPriceTier(place.priceTier)}</span>
                  {place.googleRating ? (
                    <>
                      <span>·</span>
                      <span className="inline-flex items-center gap-0.5 text-ink">
                        <Star
                          className="h-3 w-3 text-saffron"
                          fill="currentColor"
                        />
                        {place.googleRating.toFixed(1)}
                      </span>
                    </>
                  ) : null}
                  {distanceLabel ? (
                    <>
                      <span>·</span>
                      <span className="text-ink">{distanceLabel}</span>
                    </>
                  ) : null}
                  <span>·</span>
                  <span
                    className={`inline-flex items-center gap-1 whitespace-nowrap ${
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

                <div className="flex items-center gap-1.5">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${
                      place.kind === "restaurant"
                        ? "bg-tint-terracotta text-restaurant"
                        : "bg-tint-sage text-open"
                    }`}
                  >
                    {tagOne}
                  </span>
                  <span className="rounded-full bg-canvas px-2 py-0.5 text-[11px] font-semibold text-ink-muted whitespace-nowrap">
                    {tagTwo}
                  </span>
                </div>
              </div>
            </button>

            {/* Quick actions: Save + 1-tap Native Device Directions */}
            <div className="flex shrink-0 flex-col gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => onToggleSaved(place)}
                aria-label={
                  saved
                    ? `Remove ${place.name} from saved`
                    : `Save ${place.name}`
                }
                title={saved ? "Remove from saved" : "Save spot"}
                className={`rounded-[9px] border p-2 transition-colors ${
                  saved
                    ? "border-ink bg-ink text-canvas"
                    : "border-hairline bg-canvas text-ink-muted hover:border-ink/40 hover:text-ink"
                }`}
              >
                <Bookmark
                  className="h-3.5 w-3.5"
                  strokeWidth={1.75}
                  fill={saved ? "currentColor" : "none"}
                />
              </button>

              <button
                type="button"
                onClick={() => onOpenMaps(place)}
                aria-label={`Open directions for ${place.name}`}
                title="Open device directions"
                className="rounded-[9px] border border-hairline bg-canvas p-2 text-ink-muted transition-colors hover:border-restaurant hover:bg-tint-terracotta hover:text-restaurant"
              >
                <Navigation className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
