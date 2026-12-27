"use client";

import type { Place } from "@/domain/entities/place.schema";
import { useSavedPlaces } from "@/features/directory/useSavedPlaces";
import { ReportIssueModal } from "@/features/feedback/ReportIssueModal";
import { SuggestEditModal } from "@/features/feedback/SuggestEditModal";
import { openNativeDirections } from "@/features/map-launcher/openNativeDirections";
import { ThemeSwitcher } from "@/features/theme/ThemeSwitcher";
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
    <div className="min-h-dvh text-ink">
      <header className="glass-surface sticky top-0 z-20 border-x-0 border-t-0">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-2 px-4 sm:gap-3 sm:px-6">
          <Link
            href={`/explore?place=${encodeURIComponent(place.slug)}`}
            className="inline-flex shrink-0 items-center gap-1.5 text-[13.5px] font-semibold text-ink transition-colors hover:text-restaurant whitespace-nowrap sm:text-[14px]"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            Back to map
          </Link>

          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
            <Link
              href="/"
              className="hidden items-center gap-2 text-[16px] font-bold tracking-[-0.02em] text-ink whitespace-nowrap sm:inline-flex"
            >
              <span
                className="h-2.5 w-2.5 rounded-full bg-restaurant"
                aria-hidden="true"
              />
              milano asia
            </Link>
            <ThemeSwitcher compact />
          </div>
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
