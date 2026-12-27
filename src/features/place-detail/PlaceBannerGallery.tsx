"use client";

import type { Place } from "@/domain/entities/place.schema";
import { ChevronLeft, ChevronRight, Images, Maximize2 } from "lucide-react";
import { type TouchEvent, useEffect, useMemo, useRef, useState } from "react";

export interface BannerVenuePhoto {
  url: string;
  attribution: string | null;
  verified: boolean;
}

interface PlaceBannerGalleryProps {
  place: Place;
  photos: readonly BannerVenuePhoto[];
  loadingGallery?: boolean;
  onOpenLightbox: (index: number) => void;
}

export function PlaceBannerGallery({
  place,
  photos,
  loadingGallery = false,
  onOpenLightbox,
}: PlaceBannerGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [failedUrls, setFailedUrls] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const touchStartXRef = useRef<number | null>(null);
  const thumbStripRef = useRef<HTMLDivElement | null>(null);

  const visiblePhotos = useMemo(
    () => photos.filter((photo) => !failedUrls.has(photo.url)),
    [photos, failedUrls],
  );

  // Clamp active index when photo list shrinks
  useEffect(() => {
    setActiveIndex((prev) =>
      visiblePhotos.length === 0 ? 0 : Math.min(prev, visiblePhotos.length - 1),
    );
  }, [visiblePhotos.length]);

  // Keep active thumbnail gently visible in the horizontal strip
  useEffect(() => {
    const strip = thumbStripRef.current;
    if (!strip) {
      return;
    }
    const activeThumb = strip.children[activeIndex];
    if (activeThumb instanceof HTMLElement) {
      activeThumb.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  }, [activeIndex]);

  if (visiblePhotos.length === 0) {
    return null;
  }

  const safeIndex = Math.min(activeIndex, visiblePhotos.length - 1);
  const current = visiblePhotos[safeIndex];
  if (!current) {
    return null;
  }
  const total = visiblePhotos.length;
  const hasMultiple = total > 1;

  function step(delta: number): void {
    setActiveIndex((prev) => (prev + delta + total) % total);
  }

  function handleTouchStart(event: TouchEvent<HTMLDivElement>): void {
    if (!hasMultiple) return;
    touchStartXRef.current = event.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>): void {
    if (!hasMultiple || touchStartXRef.current === null) return;
    const endX = event.changedTouches[0]?.clientX;
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;
    if (typeof endX !== "number") return;
    const delta = endX - startX;
    if (Math.abs(delta) >= 42) {
      step(delta < 0 ? 1 : -1);
    }
  }

  function handleImageError(url: string): void {
    setFailedUrls((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }

  const attributionLabel = current.attribution
    ? `© ${current.attribution} · Google`
    : current.verified
      ? "Verified venue photo · Google"
      : `${place.kind === "restaurant" ? "Venue" : "Market"} photo`;

  return (
    <div className="space-y-2.5">
      {/* Main Hero Banner Stage */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="relative overflow-hidden rounded-[14px] border border-hairline bg-brief"
      >
        <button
          type="button"
          onClick={() => onOpenLightbox(safeIndex)}
          aria-label={`Open ${place.name} photo ${safeIndex + 1} of ${total} fullscreen`}
          className="block w-full text-left focus-visible:outline-offset-[-2px]"
        >
          <img
            key={current.url}
            src={current.url}
            alt={`${place.name} — view ${safeIndex + 1} of ${total}`}
            onError={() => handleImageError(current.url)}
            className="h-[220px] w-full object-cover sm:h-[272px]"
          />
        </button>

        {/* Subtle bottom readability scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/55 via-black/20 to-transparent"
        />

        {/* Top-Right Photo Counter / Loading Indicator */}
        {hasMultiple ? (
          <span className="pointer-events-none absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full bg-[var(--theme-overlay-dark)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--theme-on-overlay-dark)] tabular-nums">
            <Images className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            {safeIndex + 1} / {total}
          </span>
        ) : loadingGallery ? (
          <span className="pointer-events-none absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full bg-[var(--theme-overlay-dark)] px-2.5 py-1 text-[11px] font-semibold text-[var(--theme-on-overlay-dark)]">
            <Images className="h-3 w-3 shrink-0" strokeWidth={1.75} />
            Loading photos…
          </span>
        ) : null}

        {/* Prev / Next Navigation Buttons */}
        {hasMultiple ? (
          <>
            <button
              type="button"
              onClick={() => step(-1)}
              aria-label="Previous restaurant photo"
              className="absolute left-2.5 top-1/2 z-10 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--theme-overlay-dark)] text-[var(--theme-on-overlay-dark)] shadow-md transition-transform active:scale-95"
            >
              <ChevronLeft className="h-5 w-5" strokeWidth={2} />
            </button>

            <button
              type="button"
              onClick={() => step(1)}
              aria-label="Next restaurant photo"
              className="absolute right-2.5 top-1/2 z-10 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--theme-overlay-dark)] text-[var(--theme-on-overlay-dark)] shadow-md transition-transform active:scale-95"
            >
              <ChevronRight className="h-5 w-5" strokeWidth={2} />
            </button>
          </>
        ) : null}

        {/* Bottom Metadata Row (Zero Overlap Between Attribution & Zoom) */}
        <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-2">
          <span className="max-w-[70%] truncate rounded-[7px] bg-[var(--theme-overlay-dark)] px-2.5 py-1 text-[11px] font-semibold text-[var(--theme-on-overlay-dark)]">
            {attributionLabel}
          </span>

          <button
            type="button"
            onClick={() => onOpenLightbox(safeIndex)}
            aria-label={`Expand ${place.name} photo ${safeIndex + 1}`}
            className="pointer-events-auto inline-flex shrink-0 items-center gap-1 rounded-[7px] bg-[var(--theme-overlay-light)] px-2.5 py-1 text-[11.5px] font-semibold text-ink shadow-sm"
          >
            <Maximize2 className="h-3 w-3 shrink-0" strokeWidth={1.6} />
            Zoom
          </button>
        </div>
      </div>

      {/* Horizontal All-Photos Filmstrip (Official Venue Photos Only) */}
      {hasMultiple ? (
        <div
          ref={thumbStripRef}
          aria-label={`${place.name} photo gallery thumbnails`}
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
        >
          {visiblePhotos.map((photo, index) => {
            const selected = index === safeIndex;
            return (
              <button
                key={photo.url}
                type="button"
                aria-label={`View photo ${index + 1} of ${total}`}
                aria-current={selected ? "true" : undefined}
                onClick={() => setActiveIndex(index)}
                className={`relative h-[50px] w-[68px] shrink-0 overflow-hidden rounded-[9px] border-2 bg-brief transition-[border-color,opacity,transform] duration-150 ${
                  selected
                    ? "border-restaurant opacity-100 shadow-sm"
                    : "border-transparent opacity-70 hover:opacity-100"
                }`}
              >
                <img
                  src={photo.url}
                  alt={`${place.name} thumbnail ${index + 1}`}
                  loading="lazy"
                  onError={() => handleImageError(photo.url)}
                  className="h-full w-full object-cover"
                />
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
