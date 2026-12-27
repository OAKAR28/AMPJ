import {
  buildMediaResultFromCache,
  fetchLiveGooglePlaceMedia,
} from "@/infrastructure/providers/googlePlacesEnricher";
import { getPlaceRepository } from "@/infrastructure/repositories";
import {
  extractClientKey,
  liveMediaEndpointLimiter,
} from "@/infrastructure/security/rateLimit";
import { type NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ slug: string }>;
}

const PERSISTENT_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const GALLERY_UPGRADE_CUTOFF_MS = Date.parse("2026-12-27T23:15:00.000Z");

export async function GET(request: NextRequest, context: RouteContext) {
  const rate = liveMediaEndpointLimiter.check(
    `media:${extractClientKey(request.headers)}`,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many media lookups. Please wait a moment." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  const { slug } = await context.params;
  const repo = getPlaceRepository();
  const place = await repo.findBySlug(slug);
  if (!place) {
    return NextResponse.json({ error: "Place not found" }, { status: 404 });
  }

  // 1. Serve from persistent DB/state cache first (zero Google API cost!),
  // refreshing once if the cached row predates the full 10-photo venue gallery upgrade.
  const cached = await repo.getGoogleCache(place.id);
  if (cached) {
    const syncedMs = new Date(cached.syncedAt).getTime();
    const ageMs = Date.now() - syncedMs;
    const needsFullGalleryRefresh =
      Boolean(process.env.GOOGLE_PLACES_API_KEY?.trim()) &&
      cached.photos.length <= 3 &&
      (!Number.isFinite(syncedMs) || syncedMs < GALLERY_UPGRADE_CUTOFF_MS);
    if (
      Number.isFinite(ageMs) &&
      ageMs < PERSISTENT_CACHE_TTL_MS &&
      !needsFullGalleryRefresh
    ) {
      const fromCache = buildMediaResultFromCache(
        place,
        cached.photos,
        cached.reviews,
        cached.syncedAt,
      );
      return NextResponse.json(fromCache, {
        headers: {
          "Cache-Control": "public, max-age=1800, stale-while-revalidate=3600",
          "X-Google-Cache": "HIT",
        },
      });
    }
  }

  // 2. Fetch live Google Places API (New) and persist hours/address/photos/reviews
  const media = await fetchLiveGooglePlaceMedia(place);
  if (media.configured && (media.googlePlaceId || media.photoRefs.length > 0)) {
    await repo.saveGoogleEnrichment(place.id, media);
  }

  return NextResponse.json(media, {
    headers: {
      "Cache-Control": media.configured
        ? "public, max-age=1800, stale-while-revalidate=3600"
        : "no-store",
      "X-Google-Cache": "MISS",
    },
  });
}
