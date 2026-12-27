"use client";

import type { Place } from "@/domain/entities/place.schema";
import { useSavedPlaces } from "@/features/directory/useSavedPlaces";
import { ReportIssueModal } from "@/features/feedback/ReportIssueModal";
import { SuggestEditModal } from "@/features/feedback/SuggestEditModal";
import { openNativeDirections } from "@/features/map-launcher/openNativeDirections";
import { ToastBanner } from "@/features/ui/ToastBanner";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { PlaceDetailContent } from "./PlaceDetailContent";

interface PlaceDetailPageClientProps {
  place: Place;
  allPlaces: readonly Place[];
  initialNowIso: string;
  liveMediaEnabled?: boolean;
}

export function PlaceDetailPageClient({
  place,
  allPlaces,
  initialNowIso,
  liveMediaEnabled = false,
}: PlaceDetailPageClientProps) {
  const [nowUtc, setNowUtc] = useState<Date>(() => new Date(initialNowIso));
  const [reportTarget, setReportTarget] = useState<Place | null>(null);
  const [editTarget, setEditTarget] = useState<Place | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const { isSaved, toggleSaved } = useSavedPlaces();

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2200);
  }, []);

  useEffect(() => {
    setNowUtc(new Date());
    const interval = window.setInterval(() => {
      setNowUtc(new Date());
    }, 60_000);
    return () => {
      window.clearInterval(interval);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const handleToggleSaved = useCallback(
    (target: Place) => {
      const wasSaved = isSaved(target.id);
      toggleSaved(target.id);
      showToast(wasSaved ? "Removed from saved" : `Saved ${target.name}`);
    },
    [isSaved, toggleSaved, showToast],
  );

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <header className="sticky top-0 z-10 border-b border-hairline bg-canvas">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-4 sm:px-6">
          <Link
            href={`/explore?place=${encodeURIComponent(place.slug)}`}
            className="inline-flex items-center gap-1.5 text-[14px] font-bold text-ink transition-colors hover:text-restaurant whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            Back to map
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-2 text-[17px] font-extrabold tracking-[-0.02em] text-ink whitespace-nowrap"
          >
            <span
              className="h-3 w-3 rounded-full bg-restaurant"
              aria-hidden="true"
            />
            milano asia
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
        <PlaceDetailContent
          key={place.id}
          place={place}
          allPlaces={allPlaces}
          nowUtc={nowUtc}
          saved={isSaved(place.id)}
          liveMediaEnabled={liveMediaEnabled}
          onToggleSaved={handleToggleSaved}
          onNotify={showToast}
          onOpenMaps={(target) => openNativeDirections(target)}
          onSuggestEdit={(target) => setEditTarget(target)}
          onReportIssue={(target) => setReportTarget(target)}
          showPermalink={false}
        />
      </main>

      <SuggestEditModal
        place={editTarget}
        onClose={() => setEditTarget(null)}
      />
      <ReportIssueModal
        place={reportTarget}
        onClose={() => setReportTarget(null)}
      />
      <ToastBanner message={toastMessage} />
    </div>
  );
}
