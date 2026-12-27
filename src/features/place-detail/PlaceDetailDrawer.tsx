"use client";

import type { Place } from "@/domain/entities/place.schema";
import { useAnimatedPresence } from "@/features/ui/useAnimatedPresence";
import { ArrowLeft, X } from "lucide-react";
import { useEffect } from "react";
import { PlaceDetailContent } from "./PlaceDetailContent";

interface PlaceDetailDrawerProps {
  place: Place | null;
  allPlaces: readonly Place[];
  nowUtc: Date;
  saved: boolean;
  liveMediaEnabled?: boolean;
  suppressEscape?: boolean;
  onToggleSaved: (place: Place) => void;
  onSelectNearby: (place: Place) => void;
  onNotify?: (message: string) => void;
  onClose: () => void;
  onOpenMaps: (place: Place) => void;
  onSuggestEdit: (place: Place) => void;
  onReportIssue: (place: Place) => void;
}

export function PlaceDetailDrawer({
  place,
  allPlaces,
  nowUtc,
  saved,
  liveMediaEnabled = false,
  suppressEscape = false,
  onToggleSaved,
  onSelectNearby,
  onNotify,
  onClose,
  onOpenMaps,
  onSuggestEdit,
  onReportIssue,
}: PlaceDetailDrawerProps) {
  const { renderedValue: renderedPlace, isExiting } = useAnimatedPresence(
    place,
    180,
  );

  useEffect(() => {
    if (!place || suppressEscape) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [place, suppressEscape, onClose]);

  if (!renderedPlace) {
    return null;
  }

  return (
    <aside
      aria-label={`${renderedPlace.name} details`}
      className={`theme-canvas-bg fixed inset-0 z-30 flex flex-col lg:absolute lg:inset-0 lg:z-20 lg:border-r lg:border-hairline ${
        isExiting ? "animate-fade-out" : "animate-fade-in"
      }`}
    >
      <div className="glass-surface sticky top-0 z-10 flex h-14 items-center justify-between border-x-0 border-t-0 px-4">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-ink transition-colors hover:text-restaurant whitespace-nowrap"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          Back to list
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close place details"
          className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-hairline bg-surface px-2.5 text-[12px] font-semibold text-ink-muted hover:border-ink/40 hover:text-ink whitespace-nowrap"
        >
          Close
          <X className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-5">
        <PlaceDetailContent
          key={renderedPlace.id}
          place={renderedPlace}
          allPlaces={allPlaces}
          nowUtc={nowUtc}
          saved={saved}
          liveMediaEnabled={liveMediaEnabled}
          onToggleSaved={onToggleSaved}
          onSelectNearby={onSelectNearby}
          onNotify={onNotify}
          onOpenMaps={onOpenMaps}
          onSuggestEdit={onSuggestEdit}
          onReportIssue={onReportIssue}
          showPermalink
        />
      </div>
    </aside>
  );
}
