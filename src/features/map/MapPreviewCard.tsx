"use client";

import {
  CUISINE_LABELS,
  MARKET_SCALE_LABELS,
  type Place,
  formatPriceTier,
} from "@/domain/entities/place.schema";
import { evaluateOpeningStatus } from "@/domain/services/hours";
import { getPlaceTypography } from "@/domain/services/placeTypography";
import { MetroBadge } from "@/features/directory/MetroBadge";
import { Bookmark, Navigation, X } from "lucide-react";

interface MapPreviewCardProps {
  place: Place;
  nowUtc: Date;
  saved: boolean;
  isExiting?: boolean;
  onToggleSaved: (place: Place) => void;
  onViewDetails: (place: Place) => void;
  onOpenMaps: (place: Place) => void;
  onDismiss: () => void;
}

export function MapPreviewCard({
  place,
  nowUtc,
  saved,
  isExiting = false,
  onToggleSaved,
  onViewDetails,
  onOpenMaps,
  onDismiss,
}: MapPreviewCardProps) {
  const status = evaluateOpeningStatus(place.openingHours, nowUtc);
  const isEstimated = place.hoursSource === "estimated";
  const typography = getPlaceTypography(place);
  const regional =
    place.kind === "restaurant"
      ? (place.cuisines.find((c) => c !== "chinese" && c !== "japanese") ??
        place.cuisines[0] ??
        "chinese")
      : null;
  const categoryLabel =
    place.kind === "restaurant" && regional
      ? CUISINE_LABELS[regional]
      : MARKET_SCALE_LABELS[
          place.kind === "market" ? place.scale : "supermarket"
        ];

  return (
    <div
      className={`pointer-events-auto w-[min(360px,calc(100vw-1.5rem))] overflow-hidden rounded-[18px] border border-hairline bg-surface shadow-[0_20px_48px_rgba(80,55,20,0.18)] ${
        isExiting ? "animate-zoom-out" : "animate-zoom-in"
      }`}
    >
      <div className="space-y-3 p-4">
        <div className="flex items-start gap-3">
          {place.thumbnailUrl ? (
            <img
              src={place.thumbnailUrl}
              alt={place.name}
              className="h-14 w-14 shrink-0 rounded-[12px] border border-hairline object-cover"
            />
          ) : null}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] font-bold">
              <span
                className={
                  place.kind === "restaurant" ? "text-restaurant" : "text-open"
                }
              >
                {categoryLabel}
              </span>
              <span className="text-ink-subtle">·</span>
              <span
                className={
                  isEstimated
                    ? "text-ink-subtle"
                    : status.isOpen
                      ? "text-open"
                      : "text-closed"
                }
              >
                {isEstimated
                  ? "Est. hours"
                  : status.isOpen
                    ? "Open now"
                    : "Closed"}
              </span>
            </div>
            <h3
              className={`${typography.titleClassName} mt-0.5 truncate text-[16.5px] font-extrabold text-ink`}
            >
              {place.name}
            </h3>
            <p className="truncate text-[12.5px] text-ink-muted">
              {formatPriceTier(place.priceTier)}
              {place.nativeName ? (
                <>
                  {" · "}
                  <span
                    lang={typography.nativeLang}
                    className={typography.nativeClassName}
                  >
                    {place.nativeName}
                  </span>
                </>
              ) : null}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onToggleSaved(place)}
              aria-label={saved ? "Remove from saved" : "Save place"}
              className={`rounded-[9px] border p-1.5 transition-colors ${
                saved
                  ? "border-ink bg-ink text-canvas"
                  : "border-hairline bg-canvas text-ink-muted hover:text-ink"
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
              onClick={onDismiss}
              aria-label="Dismiss map preview"
              className="rounded-[9px] border border-hairline bg-canvas p-1.5 text-ink-muted hover:text-ink"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <p className="line-clamp-2 text-[13px] leading-[1.45] text-ink-muted">
          {place.shortPreview}
        </p>

        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-ink-muted tabular-nums">
          <MetroBadge line={place.nearestMetro.line} />
          <span className="truncate">
            {place.nearestMetro.station} · {place.nearestMetro.walkMinutes} min
            walk
          </span>
        </div>

        <div className="flex gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => onViewDetails(place)}
            className="flex-1 rounded-[11px] bg-ink px-3.5 py-2.5 text-[13px] font-bold text-canvas transition-colors hover:bg-ink/90 whitespace-nowrap"
          >
            View details
          </button>
          <button
            type="button"
            onClick={() => onOpenMaps(place)}
            className="inline-flex items-center gap-1.5 rounded-[11px] bg-restaurant px-3.5 py-2.5 text-[13px] font-extrabold text-surface transition-colors hover:bg-restaurant/90 whitespace-nowrap"
          >
            <Navigation className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            Directions
          </button>
        </div>
      </div>
    </div>
  );
}
