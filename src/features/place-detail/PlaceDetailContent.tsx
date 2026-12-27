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
  Copy,
  Flag,
  Link2,
  Maximize2,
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
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);
  const [liveUpdate, setLiveUpdate] = useState<LivePlaceMediaResult | null>(
    null,
  );
  const [lightbox, setLightbox] = useState<{
    url: string;
    caption: string;
  } | null>(null);

  const { renderedValue: renderedLightbox, isExiting: lightboxExiting } =
    useAnimatedPresence(lightbox, 180);

  const handleOpenPhoto = useCallback((url: string, caption: string) => {
    setLightbox({ url, caption });
  }, []);

  const handleLiveDataResolved = useCallback(
    (media: LivePlaceMediaResult | null) => {
      setLiveUpdate(media);
    },
    [],
  );

  useEffect(() => {
    if (!lightbox) {
      return;
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setLightbox(null);
      }
    };
    window.addEventListener("keydown", handleKey, true);
    return () => window.removeEventListener("keydown", handleKey, true);
  }, [lightbox]);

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

  const liveHeroUrl = liveUpdate?.photos[0]?.url ?? null;
  const activeHeroUrl = liveHeroUrl ?? place.thumbnailUrl;
  const isVerifiedVenuePhoto =
    liveHeroUrl !== null || place.photoSource === "google";
  const showHeroPhoto =
    activeHeroUrl !== null && failedPhotoUrl !== activeHeroUrl;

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
      <div className="glass-elevated space-y-4 rounded-[18px] p-5">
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

        {/* Hero Photo */}
        {showHeroPhoto && activeHeroUrl ? (
          <button
            type="button"
            onClick={() =>
              handleOpenPhoto(
                activeHeroUrl,
                isVerifiedVenuePhoto
                  ? `${place.name} · Verified Google venue photo`
                  : `${place.name} · Representative ${place.kind === "restaurant" ? "dish" : "market"} photo`,
              )
            }
            aria-label={`Expand ${place.name} photo`}
            className="group relative block w-full overflow-hidden rounded-[12px] border border-hairline bg-brief text-left"
          >
            <img
              key={activeHeroUrl}
              src={activeHeroUrl}
              alt={place.name}
              onError={() => setFailedPhotoUrl(activeHeroUrl)}
              className="h-[200px] w-full object-cover sm:h-[240px]"
            />
            <span className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-[7px] bg-[var(--theme-overlay-dark)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--theme-on-overlay-dark)]">
              {isVerifiedVenuePhoto
                ? "Verified venue photo"
                : place.kind === "restaurant"
                  ? "Representative dish photo"
                  : "Representative market photo"}
            </span>
            <span className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-[7px] bg-[var(--theme-overlay-light)] px-2.5 py-1 text-[11.5px] font-semibold text-ink">
              <Maximize2 className="h-3 w-3" strokeWidth={1.5} />
              Zoom
            </span>
          </button>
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

          {!showHeroPhoto ? (
            <div className="h-[60px] w-[76px] shrink-0 overflow-hidden rounded-[10px] border border-hairline bg-canvas">
              <PlacePlateIllustration place={place} />
            </div>
          ) : null}
        </div>

        {/* Action Row: Direct OS Directions + Save + Share + Suggest Edit */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => onOpenMaps(effectivePlaceTarget)}
            className="btn-accent-glow inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-[10px] px-4 text-[14px] font-semibold whitespace-nowrap"
          >
            <Navigation className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            Directions
          </button>

          <button
            type="button"
            onClick={() => onToggleSaved(place)}
            className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-[10px] px-3.5 text-[13.5px] font-semibold transition-all duration-150 whitespace-nowrap ${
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
            className="btn-glass-hover inline-flex h-11 items-center justify-center gap-1.5 rounded-[10px] px-3.5 text-[13.5px] font-semibold text-ink whitespace-nowrap"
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
            className="btn-glass-hover inline-flex h-11 items-center justify-center gap-1.5 rounded-[10px] px-3.5 text-[13.5px] font-semibold text-ink-muted hover:text-ink whitespace-nowrap"
          >
            <Pencil className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
            Edit
          </button>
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

      {/* Reviews, Live Google Gallery & Menu Photos */}
      <ReviewsAndMenuSection
        place={place}
        liveMediaEnabled={liveMediaEnabled}
        onOpenPhoto={handleOpenPhoto}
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

      {/* Photo Lightbox (portaled to document.body so fixed inset-0 is never clipped) */}
      {renderedLightbox && typeof document !== "undefined"
        ? createPortal(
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
                onClick={() => setLightbox(null)}
                className="fixed inset-0 cursor-default bg-transparent"
              />
              <div
                className={`relative z-10 max-w-3xl overflow-hidden rounded-[16px] border border-hairline bg-surface shadow-[var(--theme-shadow-floating)] ${
                  lightboxExiting ? "animate-zoom-out" : "animate-zoom-in"
                }`}
              >
                <img
                  src={renderedLightbox.url}
                  alt={renderedLightbox.caption}
                  className="max-h-[80dvh] w-full bg-brief object-contain"
                />
                <div className="flex items-center justify-between gap-3 border-t border-hairline bg-surface px-4 py-3 text-ink">
                  <div className="min-w-0">
                    <p className="truncate text-[14.5px] font-semibold">
                      {renderedLightbox.caption}
                    </p>
                    <p className="truncate text-[12px] text-ink-muted">
                      {effectiveAddress}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLightbox(null)}
                    aria-label="Close photo viewer"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-canvas text-ink hover:border-ink/40"
                  >
                    <X className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            </dialog>,
            document.body,
          )
        : null}
    </article>
  );
}
