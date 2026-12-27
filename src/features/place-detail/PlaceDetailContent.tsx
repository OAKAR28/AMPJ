"use client";

import {
  CUISINE_LABELS,
  DIETARY_TAG_LABELS,
  DINING_STYLE_LABELS,
  MARKET_SCALE_LABELS,
  type OpeningHours,
  type Place,
  REGION_STOCKED_LABELS,
  STOCK_TAG_LABELS,
  ZONE_LABELS,
  formatPriceTier,
} from "@/domain/entities/place.schema";
import {
  findNearbyPlaces,
  formatCoordinates,
  formatDistance,
} from "@/domain/services/geo";
import { evaluateOpeningStatus } from "@/domain/services/hours";
import { getPlaceTypography } from "@/domain/services/placeTypography";
import { MetroBadge } from "@/features/directory/MetroBadge";
import { PlacePlateIllustration } from "@/features/directory/PlacePlateIllustration";
import { useAnimatedPresence } from "@/features/ui/useAnimatedPresence";
import type { LivePlaceMediaResult } from "@/infrastructure/providers/googlePlacesEnricher";
import {
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Flag,
  Link2,
  Navigation,
  Pencil,
  Star,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { FieldBriefBox } from "./FieldBriefBox";
import { OpeningHoursTable } from "./OpeningHoursTable";
import {
  type BannerVenuePhoto,
  PlaceBannerGallery,
} from "./PlaceBannerGallery";
import { ReviewsAndMenuSection } from "./ReviewsAndMenuSection";

interface PlaceDetailContentProps {
  place: Place;
  allPlaces: readonly Place[];
  nowUtc: Date;
  saved: boolean;
  liveMediaEnabled?: boolean;
  onToggleSaved: (place: Place) => void;
  onOpenMaps: (place: Place) => void;
  onSuggestEdit: (place: Place) => void;
  onReportIssue: (place: Place) => void;
  onSelectNearby?: (place: Place) => void;
  onNotify?: (message: string) => void;
  showPermalink?: boolean;
}

export function PlaceDetailContent({
  place,
  allPlaces,
  nowUtc,
  saved,
  liveMediaEnabled = false,
  onToggleSaved,
  onOpenMaps,
  onSuggestEdit,
  onReportIssue,
  onSelectNearby,
  onNotify,
  showPermalink = true,
}: PlaceDetailContentProps) {
  const [copiedAddress, setCopiedAddress] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [liveUpdate, setLiveUpdate] = useState<LivePlaceMediaResult | null>(
    null,
  );
  const [liveLoading, setLiveLoading] = useState(liveMediaEnabled);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const { renderedValue: renderedLightboxIndex, isExiting: lightboxExiting } =
    useAnimatedPresence(lightboxIndex, 180);

  const bannerPhotos = useMemo<BannerVenuePhoto[]>(() => {
    if (liveUpdate && liveUpdate.photos.length > 0) {
      return liveUpdate.photos.map((photo) => ({
        url: photo.url,
        attribution: photo.attribution,
        verified: true,
      }));
    }
    if (place.thumbnailUrl) {
      return [
        {
          url: place.thumbnailUrl,
          attribution: null,
          verified: place.photoSource === "google",
        },
      ];
    }
    return [];
  }, [liveUpdate, place.thumbnailUrl, place.photoSource]);

  const handleOpenBannerLightbox = useCallback((index: number) => {
    setLightboxIndex(index);
  }, []);

  const handleLiveDataResolved = useCallback(
    (media: LivePlaceMediaResult | null, loading: boolean) => {
      setLiveUpdate(media);
      setLiveLoading(loading);
    },
    [],
  );

  useEffect(() => {
    if (lightboxIndex === null) {
      return;
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setLightboxIndex(null);
      } else if (event.key === "ArrowRight" && bannerPhotos.length > 1) {
        event.preventDefault();
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % bannerPhotos.length,
        );
      } else if (event.key === "ArrowLeft" && bannerPhotos.length > 1) {
        event.preventDefault();
        setLightboxIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + bannerPhotos.length) % bannerPhotos.length,
        );
      }
    };
    window.addEventListener("keydown", handleKey, true);
    return () => window.removeEventListener("keydown", handleKey, true);
  }, [lightboxIndex, bannerPhotos.length]);

  const effectiveAddress = liveUpdate?.formattedAddress ?? place.address;
  const effectiveCoords = liveUpdate?.coordinates ?? place.coordinates;
  const effectiveOpeningHours: OpeningHours =
    liveUpdate?.openingHours ?? place.openingHours;
  const effectiveHoursSource = liveUpdate?.openingHours
    ? "google"
    : (place.hoursSource ?? "osm");
  const effectiveRating = liveUpdate?.rating ?? place.googleRating ?? null;
  const effectiveReviewCount =
    liveUpdate?.userRatingCount ?? place.googleReviewCount ?? null;

  const hasBannerPhotos = bannerPhotos.length > 0;

  const status = evaluateOpeningStatus(effectiveOpeningHours, nowUtc);
  const isEstimatedHours = effectiveHoursSource === "estimated";
  const typography = getPlaceTypography(place);
  const nearbyPlaces = useMemo(
    () => findNearbyPlaces(place, allPlaces, 3),
    [place, allPlaces],
  );

  const specificCuisine =
    place.kind === "restaurant"
      ? (place.cuisines.find((c) => c !== "chinese" && c !== "japanese") ??
        place.cuisines[0] ??
        "chinese")
      : null;

  const primaryLabel =
    place.kind === "restaurant" && specificCuisine
      ? `${CUISINE_LABELS[specificCuisine]} restaurant`
      : MARKET_SCALE_LABELS[
          place.kind === "market" ? place.scale : "supermarket"
        ];

  const effectivePlaceTarget = useMemo(
    () => ({
      ...place,
      address: effectiveAddress,
      coordinates: effectiveCoords,
    }),
    [place, effectiveAddress, effectiveCoords],
  );

  async function handleCopyAddress(): Promise<void> {
    try {
      await navigator.clipboard.writeText(effectiveAddress);
      setCopiedAddress(true);
      onNotify?.("Address copied");
      window.setTimeout(() => setCopiedAddress(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  }

  async function handleShareLink(): Promise<void> {
    const shareUrl = `${window.location.origin}/place/${place.slug}`;
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function"
    ) {
      try {
        await navigator.share({
          title: `${place.name} — milano asia`,
          text: `${place.shortPreview} (${effectiveAddress})`,
          url: shareUrl,
        });
        return;
      } catch {
        // User dismissed share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      onNotify?.("Link copied");
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  }

  const externalItems = [
    place.externalLinks.menuUrl
      ? { label: "Official menu", href: place.externalLinks.menuUrl }
      : null,
    place.externalLinks.website
      ? { label: "Website", href: place.externalLinks.website }
      : null,
    place.externalLinks.instagram
      ? { label: "Instagram", href: place.externalLinks.instagram }
      : null,
  ].filter((item): item is { label: string; href: string } => item !== null);

  const secondaryMetadata: string[] =
    place.kind === "restaurant"
      ? [
          DINING_STYLE_LABELS[place.diningStyle],
          ...place.cuisines.map((c) => CUISINE_LABELS[c]),
          ...place.dietaryTags.map((d) => DIETARY_TAG_LABELS[d]),
        ]
      : [
          MARKET_SCALE_LABELS[place.scale],
          ...place.regionsStocked.map((r) => REGION_STOCKED_LABELS[r]),
          ...place.stockTags.map((s) => STOCK_TAG_LABELS[s]),
        ];

  return (
    <article className="animate-fade-in-up space-y-5">
      {/* Main Header Card */}
      <div className="glass-elevated @container space-y-4 rounded-[18px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                place.kind === "restaurant" ? "bg-restaurant" : "bg-market"
              }`}
            />
            <span className="text-[12.5px] font-semibold text-ink-muted">
              {primaryLabel}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-[7px] px-2.5 py-0.5 text-[12px] font-semibold whitespace-nowrap tabular-nums ${
                isEstimatedHours
                  ? "bg-brief text-ink-muted"
                  : status.isOpen
                    ? "bg-tint-sage text-open"
                    : "bg-tint-terracotta text-closed"
              }`}
            >
              {!isEstimatedHours ? (
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    status.isOpen ? "bg-open" : "bg-closed"
                  }`}
                />
              ) : null}
              {isEstimatedHours
                ? "Estimated hours"
                : status.isOpen
                  ? status.statusLabel
                      .replace(/^OPEN UNTIL /, "Open until ")
                      .replace(/^OPEN 24 HOURS$/, "Open 24h")
                  : status.statusLabel
                      .replace(/^OPENS /, "Opens ")
                      .replace(/^CLOSED · OPENS /, "Closed · opens ")
                      .replace(/^TEMPORARILY CLOSED$/, "Closed")}
            </span>

            {showPermalink ? (
              <Link
                href={`/place/${place.slug}`}
                className="inline-flex items-center gap-1 rounded-[7px] border border-hairline bg-canvas px-2.5 py-0.5 text-[12px] font-semibold text-ink hover:border-ink/40 whitespace-nowrap"
              >
                Page
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
              </Link>
            ) : null}
          </div>
        </div>

        {/* Multi-Photo Venue Banner (Official Restaurant Photos Only — Zero Review Photos) */}
        {hasBannerPhotos ? (
          <PlaceBannerGallery
            key={place.id}
            place={place}
            photos={bannerPhotos}
            loadingGallery={liveMediaEnabled && liveLoading}
            onOpenLightbox={handleOpenBannerLightbox}
          />
        ) : null}

        {/* Venue Title */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h1
              className={`${typography.titleClassName} text-[26px] font-bold leading-[1.12] tracking-[-0.02em] text-ink sm:text-[30px]`}
            >
              {place.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13.5px] font-medium text-ink-muted">
              {place.nativeName ? (
                <span
                  lang={typography.nativeLang}
                  className={`${typography.nativeClassName} text-[15px] text-ink`}
                >
                  {place.nativeName}
                </span>
              ) : null}
              <span>{formatPriceTier(place.priceTier)}</span>
              {effectiveRating !== null ? (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-ink tabular-nums">
                    <Star
                      className="h-3.5 w-3.5 text-saffron"
                      fill="currentColor"
                    />
                    {effectiveRating.toFixed(1)}
                    {effectiveReviewCount !== null ? (
                      <span className="font-normal text-ink-subtle">
                        ({effectiveReviewCount.toLocaleString("en-US")})
                      </span>
                    ) : null}
                  </span>
                </>
              ) : null}
              <span>·</span>
              <span className="inline-flex items-center gap-1.5 text-ink">
                <MetroBadge line={place.nearestMetro.line} />
                <span>{place.nearestMetro.station}</span>
                <span className="text-ink-subtle">
                  ({place.nearestMetro.walkMinutes}m)
                </span>
              </span>
            </div>
          </div>

          {!hasBannerPhotos ? (
            <div className="h-[60px] w-[76px] shrink-0 overflow-hidden rounded-[10px] border border-hairline bg-canvas">
              <PlacePlateIllustration place={place} />
            </div>
          ) : null}
        </div>

        {/* Action Row: Container-Aware Full-Width Directions on Narrow Panes/Phones + Single Row on Wide Pages */}
        <div className="flex flex-col gap-2 pt-1 @[480px]:flex-row @[480px]:items-center">
          <button
            type="button"
            onClick={() => onOpenMaps(effectivePlaceTarget)}
            className="btn-accent-glow inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] px-4 text-[14px] font-semibold whitespace-nowrap @[480px]:w-auto @[480px]:min-w-[152px] @[480px]:flex-1"
          >
            <Navigation className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            Directions
          </button>

          <div className="grid w-full grid-cols-3 gap-2 @[480px]:flex @[480px]:w-auto @[480px]:shrink-0">
            <button
              type="button"
              onClick={() => onToggleSaved(place)}
              className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-[10px] px-3 text-[13.5px] font-semibold transition-all duration-150 whitespace-nowrap @[480px]:px-3.5 ${
                saved
                  ? "border border-ink bg-ink text-canvas shadow-[var(--theme-shadow-btn)]"
                  : "btn-glass-hover text-ink"
              }`}
            >
              <Bookmark
                className="h-4 w-4 shrink-0"
                strokeWidth={1.5}
                fill={saved ? "currentColor" : "none"}
              />
              {saved ? "Saved" : "Save"}
            </button>

            <button
              type="button"
              onClick={handleShareLink}
              className="btn-glass-hover inline-flex h-11 items-center justify-center gap-1.5 rounded-[10px] px-3 text-[13.5px] font-semibold text-ink whitespace-nowrap @[480px]:px-3.5"
            >
              {copiedLink ? (
                <>
                  <Check
                    className="h-4 w-4 shrink-0 text-open"
                    strokeWidth={1.75}
                  />
                  Copied
                </>
              ) : (
                <>
                  <Link2 className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                  Share
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onSuggestEdit(place)}
              className="btn-glass-hover inline-flex h-11 items-center justify-center gap-1.5 rounded-[10px] px-3 text-[13.5px] font-semibold text-ink-muted hover:text-ink whitespace-nowrap @[480px]:px-3.5"
            >
              <Pencil className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
              Edit
            </button>
          </div>
        </div>

        {/* Metadata Pills */}
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {secondaryMetadata.map((label) => (
            <span
              key={label}
              className="rounded-[7px] border border-hairline bg-canvas px-2.5 py-0.5 text-[11.5px] font-medium text-ink-muted whitespace-nowrap"
            >
              {label}
            </span>
          ))}
        </div>
      </div>

      {/* Curated Field Brief */}
      <FieldBriefBox place={place} />

      {/* Reviews & Friend Tasting Notes (Official Venue Gallery Lives in Place Banner Above) */}
      <ReviewsAndMenuSection
        place={place}
        liveMediaEnabled={liveMediaEnabled}
        onLiveDataResolved={handleLiveDataResolved}
        onNotify={onNotify}
      />

      {/* External Links */}
      {externalItems.length > 0 ? (
        <section
          aria-label="External links"
          className="glass-surface space-y-2.5 rounded-[16px] p-5"
        >
          <h2 className="text-[13.5px] font-semibold text-ink">
            Menu &amp; links
          </h2>
          <div className="flex flex-wrap gap-2">
            {externalItems.map((item) => (
              <a
                key={item.label}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-hairline bg-canvas px-3.5 text-[13px] font-semibold text-ink hover:border-ink/40 whitespace-nowrap"
              >
                {item.label}
                <ArrowUpRight
                  className="h-3.5 w-3.5 shrink-0"
                  strokeWidth={1.5}
                />
              </a>
            ))}
          </div>
        </section>
      ) : null}

      {/* Location & Direct Device Navigation Card */}
      <section
        aria-label="Location and navigation"
        className="glass-surface space-y-3 rounded-[16px] p-5"
      >
        <div className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-ink tabular-nums">
          <MetroBadge line={place.nearestMetro.line} size="md" />
          <span>
            {ZONE_LABELS[place.zone]} · {place.nearestMetro.station} ·{" "}
            {place.nearestMetro.walkMinutes} min walk
          </span>
        </div>

        <div className="space-y-0.5">
          <p className="text-[15px] font-semibold text-ink">
            {effectiveAddress}
          </p>
          <p className="font-mono text-[11.5px] text-ink-subtle tabular-nums">
            {effectiveCoords.lat.toFixed(6)}, {effectiveCoords.lng.toFixed(6)} (
            {formatCoordinates(effectiveCoords)})
          </p>
        </div>

        <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
          <button
            type="button"
            onClick={() => onOpenMaps(effectivePlaceTarget)}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-[10px] bg-ink px-4 text-[14px] font-semibold text-canvas transition-opacity hover:opacity-90 whitespace-nowrap"
          >
            <Navigation className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            Open directions on device
          </button>
          <button
            type="button"
            onClick={handleCopyAddress}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-[10px] border border-hairline bg-canvas px-4 text-[13.5px] font-semibold text-ink hover:border-ink/40 whitespace-nowrap"
          >
            {copiedAddress ? (
              <>
                <Check
                  className="h-4 w-4 shrink-0 text-open"
                  strokeWidth={1.75}
                />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                Copy address
              </>
            )}
          </button>
        </div>
      </section>

      {/* Weekly Opening Hours with Honest Provenance */}
      <OpeningHoursTable
        openingHours={effectiveOpeningHours}
        currentDay={status.currentDay}
        hoursSource={effectiveHoursSource}
        onSuggestEdit={() => onSuggestEdit(place)}
      />

      {/* Nearby Places */}
      {nearbyPlaces.length > 0 ? (
        <section aria-label="Nearby places in Milan" className="space-y-2.5">
          <h2 className="text-[14px] font-extrabold text-ink">
            Nearby in Milan
          </h2>
          <div className="divide-y divide-hairline overflow-hidden rounded-[16px] border border-hairline bg-surface">
            {nearbyPlaces.map(({ place: neighbor, distanceMeters }) => {
              const dotClass =
                neighbor.kind === "restaurant" ? "bg-restaurant" : "bg-market";
              const inner = (
                <div className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-canvas">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotClass}`}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-bold text-ink">
                        {neighbor.name}
                      </p>
                      <p className="truncate text-[12px] text-ink-subtle">
                        {ZONE_LABELS[neighbor.zone]} ·{" "}
                        {formatPriceTier(neighbor.priceTier)}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[12px] font-semibold text-ink tabular-nums">
                    {formatDistance(distanceMeters)}
                  </span>
                </div>
              );

              if (onSelectNearby) {
                return (
                  <button
                    key={neighbor.id}
                    type="button"
                    onClick={() => onSelectNearby(neighbor)}
                    className="block w-full text-left"
                  >
                    {inner}
                  </button>
                );
              }

              return (
                <Link
                  key={neighbor.id}
                  href={`/place/${neighbor.slug}`}
                  className="block"
                >
                  {inner}
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Verification & Legal Attribution Footer */}
      <footer className="space-y-2 border-t border-hairline pt-4 text-[12px] font-medium text-ink-subtle tabular-nums">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>
            Last checked {place.lastVerified} · Hours &amp; photos Powered by
            Google
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onSuggestEdit(place)}
              className="inline-flex items-center gap-1 text-ink hover:text-restaurant whitespace-nowrap"
            >
              <Pencil className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
              Suggest an edit
            </button>
            <button
              type="button"
              onClick={() => onReportIssue(place)}
              className="inline-flex items-center gap-1 text-ink-muted hover:text-closed whitespace-nowrap"
            >
              <Flag className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
              Report / takedown
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px]">
          <Link
            href="/legal"
            className="text-ink-muted underline underline-offset-4 hover:text-ink"
          >
            Privacy, Cookies &amp; Legal (GDPR / IT)
          </Link>
          <span>·</span>
          <span>© OpenStreetMap contributors</span>
        </div>
      </footer>

      {/* Multi-Photo Venue Lightbox (portaled to document.body so fixed inset-0 is never clipped) */}
      {renderedLightboxIndex !== null &&
      bannerPhotos[renderedLightboxIndex] &&
      typeof document !== "undefined"
        ? createPortal(
            (() => {
              const activePhoto = bannerPhotos[renderedLightboxIndex];
              if (!activePhoto) return null;
              const caption = activePhoto.attribution
                ? `${place.name} · Photo by ${activePhoto.attribution} (Google)`
                : `${place.name} · Verified venue photo (Google)`;
              return (
                <dialog
                  open
                  aria-modal="true"
                  aria-label={`${place.name} photo viewer`}
                  className={`fixed inset-0 z-50 m-0 flex h-full w-full max-w-none max-h-none items-center justify-center border-0 bg-[var(--theme-backdrop)] p-4 ${
                    lightboxExiting ? "animate-fade-out" : "animate-fade-in"
                  }`}
                >
                  <button
                    type="button"
                    aria-label="Close photo backdrop"
                    onClick={() => setLightboxIndex(null)}
                    className="fixed inset-0 cursor-default bg-transparent"
                  />
                  <div
                    className={`relative z-10 w-full max-w-3xl overflow-hidden rounded-[16px] border border-hairline bg-surface shadow-[var(--theme-shadow-floating)] ${
                      lightboxExiting ? "animate-zoom-out" : "animate-zoom-in"
                    }`}
                  >
                    <div className="relative bg-brief">
                      <img
                        src={activePhoto.url}
                        alt={caption}
                        className="max-h-[76dvh] w-full object-contain"
                      />
                      {bannerPhotos.length > 1 ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxIndex(
                                (renderedLightboxIndex -
                                  1 +
                                  bannerPhotos.length) %
                                  bannerPhotos.length,
                              )
                            }
                            aria-label="Previous photo"
                            className="absolute left-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--theme-overlay-dark)] text-[var(--theme-on-overlay-dark)] shadow-lg"
                          >
                            <ChevronLeft className="h-5 w-5" strokeWidth={2} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxIndex(
                                (renderedLightboxIndex + 1) %
                                  bannerPhotos.length,
                              )
                            }
                            aria-label="Next photo"
                            className="absolute right-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--theme-overlay-dark)] text-[var(--theme-on-overlay-dark)] shadow-lg"
                          >
                            <ChevronRight className="h-5 w-5" strokeWidth={2} />
                          </button>
                          <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-[var(--theme-overlay-dark)] px-3 py-1 text-[12px] font-semibold text-[var(--theme-on-overlay-dark)] tabular-nums">
                            {renderedLightboxIndex + 1} / {bannerPhotos.length}
                          </span>
                        </>
                      ) : null}
                    </div>
                    <div className="flex items-center justify-between gap-3 border-t border-hairline bg-surface px-4 py-3 text-ink">
                      <div className="min-w-0">
                        <p className="truncate text-[14.5px] font-semibold">
                          {caption}
                        </p>
                        <p className="truncate text-[12px] text-ink-muted">
                          {effectiveAddress}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setLightboxIndex(null)}
                        aria-label="Close photo viewer"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-canvas text-ink hover:border-ink/40"
                      >
                        <X className="h-4 w-4" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                </dialog>
              );
            })(),
            document.body,
          )
        : null}
    </article>
  );
}
