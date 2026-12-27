import type {
  BusinessStatus,
  Coordinates,
  OpeningHours,
  Place,
} from "@/domain/entities/place.schema";
import {
  type GoogleOpeningPeriod,
  parseGoogleOpeningPeriods,
} from "@/domain/services/googleHours";
import type {
  CachedGooglePhotoRef,
  CachedGoogleReview,
} from "@/infrastructure/db/drizzleSchema";

export interface LiveGooglePhoto {
  url: string;
  widthPx: number;
  heightPx: number;
  attribution: string | null;
}

export type LiveGoogleReview = CachedGoogleReview;

export interface LivePlaceMediaResult {
  configured: boolean;
  googlePlaceId: string | null;
  formattedAddress: string | null;
  coordinates: Coordinates | null;
  openingHours: OpeningHours | null;
  businessStatus: BusinessStatus | null;
  rating: number | null;
  userRatingCount: number | null;
  googleMapsUri: string | null;
  photoRefs: CachedGooglePhotoRef[];
  photos: LiveGooglePhoto[];
  reviews: LiveGoogleReview[];
  syncedAt: string | null;
}

interface GooglePlacesPhotoRef {
  name?: string;
  widthPx?: number;
  heightPx?: number;
  authorAttributions?: Array<{ displayName?: string }>;
}

interface GooglePlacesReviewRef {
  rating?: number;
  relativePublishTimeDescription?: string;
  text?: { text?: string };
  authorAttribution?: { displayName?: string };
}

interface GooglePlaceRecord {
  id?: string;
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  businessStatus?: string;
  regularOpeningHours?: { periods?: GoogleOpeningPeriod[] };
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  photos?: GooglePlacesPhotoRef[];
  reviews?: GooglePlacesReviewRef[];
}

interface GooglePlacesSearchResponse {
  places?: GooglePlaceRecord[];
}

interface GooglePhotoMediaResponse {
  photoUri?: string;
}

interface CacheEntry {
  expiresAt: number;
  result: LivePlaceMediaResult;
}

interface ResolvedPhotoCacheEntry {
  expiresAt: number;
  uri: string;
}

const MAX_PHOTOS_PER_PLACE = 10;
const ENRICHMENT_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const PHOTO_URI_CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 250;

const mediaCache = new Map<string, CacheEntry>();
const resolvedPhotoUriCache = new Map<string, ResolvedPhotoCacheEntry>();
const inFlightRequests = new Map<string, Promise<LivePlaceMediaResult>>();

const FIELD_MASK = [
  "places.id",
  "places.formattedAddress",
  "places.location",
  "places.businessStatus",
  "places.regularOpeningHours",
  "places.rating",
  "places.userRatingCount",
  "places.googleMapsUri",
  "places.photos",
  "places.reviews",
].join(",");

const SINGLE_PLACE_FIELD_MASK = [
  "id",
  "formattedAddress",
  "location",
  "businessStatus",
  "regularOpeningHours",
  "rating",
  "userRatingCount",
  "googleMapsUri",
  "photos",
  "reviews",
].join(",");

const UNCONFIGURED_RESULT: LivePlaceMediaResult = {
  configured: false,
  googlePlaceId: null,
  formattedAddress: null,
  coordinates: null,
  openingHours: null,
  businessStatus: null,
  rating: null,
  userRatingCount: null,
  googleMapsUri: null,
  photoRefs: [],
  photos: [],
  reviews: [],
  syncedAt: null,
};

function parseBusinessStatus(raw: string | undefined): BusinessStatus | null {
  if (
    raw === "OPERATIONAL" ||
    raw === "CLOSED_TEMPORARILY" ||
    raw === "CLOSED_PERMANENTLY"
  ) {
    return raw;
  }
  return null;
}

function isWithinMilanBounds(lat: number, lng: number): boolean {
  return lat >= 45.35 && lat <= 45.6 && lng >= 9.0 && lng <= 9.35;
}

function buildProxiedPhotos(
  slug: string,
  photoRefs: readonly CachedGooglePhotoRef[],
): LiveGooglePhoto[] {
  return photoRefs.slice(0, MAX_PHOTOS_PER_PLACE).map((ref, index) => ({
    url: `/api/v1/places/${encodeURIComponent(slug)}/photo?i=${index}`,
    widthPx: ref.widthPx,
    heightPx: ref.heightPx,
    attribution: ref.attribution,
  }));
}

export function isTrustedGooglePhotoUri(rawUri: string): boolean {
  try {
    const parsed = new URL(rawUri);
    if (parsed.protocol !== "https:") {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    return (
      host === "places.googleapis.com" ||
      host.endsWith(".googleusercontent.com") ||
      host.endsWith(".ggpht.com")
    );
  } catch {
    return false;
  }
}

/**
 * Resolves a Google Places photo resource name (`places/.../photos/...`) into
 * a short-lived HTTPS CDN image URI strictly server-side so GOOGLE_PLACES_API_KEY
 * never leaves the server. Cached in memory + behind CDN s-maxage on the proxy route.
 */
export async function resolveGooglePhotoMediaUri(
  photoName: string,
  maxWidthPx = 1080,
  options?: { bypassCache?: boolean },
): Promise<string | null> {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (
    !apiKey ||
    !/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/.test(photoName)
  ) {
    return null;
  }

  const clampedWidth = Math.max(240, Math.min(1600, Math.round(maxWidthPx)));
  const cacheKey = `${photoName}:${clampedWidth}`;
  const now = Date.now();
  if (!options?.bypassCache) {
    const cached = resolvedPhotoUriCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.uri;
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6_000);

  try {
    const endpoint = `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=${clampedWidth}&skipHttpRedirect=true`;
    const response = await fetch(endpoint, {
      headers: {
        "X-Goog-Api-Key": apiKey,
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      return null;
    }
    const payload = (await response.json()) as GooglePhotoMediaResponse;
    if (
      typeof payload.photoUri !== "string" ||
      !isTrustedGooglePhotoUri(payload.photoUri)
    ) {
      return null;
    }

    if (resolvedPhotoUriCache.size >= MAX_CACHE_ENTRIES * 3) {
      const oldest = resolvedPhotoUriCache.keys().next().value;
      if (oldest !== undefined) {
        resolvedPhotoUriCache.delete(oldest);
      }
    }
    resolvedPhotoUriCache.set(cacheKey, {
      expiresAt: now + PHOTO_URI_CACHE_TTL_MS,
      uri: payload.photoUri,
    });
    return payload.photoUri;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function normalizePlaceRecord(
  place: Place,
  matched: GooglePlaceRecord,
  syncedAtIso: string,
): LivePlaceMediaResult {
  const lat = matched.location?.latitude;
  const lng = matched.location?.longitude;
  const coordinates: Coordinates | null =
    typeof lat === "number" &&
    typeof lng === "number" &&
    isWithinMilanBounds(lat, lng)
      ? { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) }
      : null;

  const formattedAddress =
    typeof matched.formattedAddress === "string" &&
    matched.formattedAddress.trim().length >= 5
      ? matched.formattedAddress
          .replace(/,\s*Italy$/i, "")
          .trim()
          .slice(0, 180)
      : null;

  const openingHours = parseGoogleOpeningPeriods(
    matched.regularOpeningHours?.periods,
  );

  const photoRefs: CachedGooglePhotoRef[] = (matched.photos ?? [])
    .slice(0, MAX_PHOTOS_PER_PLACE)
    .flatMap((photo): CachedGooglePhotoRef[] => {
      if (
        typeof photo.name !== "string" ||
        !/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/.test(photo.name)
      ) {
        return [];
      }
      return [
        {
          name: photo.name,
          widthPx: photo.widthPx ?? 1080,
          heightPx: photo.heightPx ?? 720,
          attribution: photo.authorAttributions?.[0]?.displayName ?? null,
        },
      ];
    });

  const reviews: LiveGoogleReview[] = (matched.reviews ?? [])
    .slice(0, 5)
    .flatMap((review): LiveGoogleReview[] => {
      const text = review.text?.text?.trim();
      if (!text) {
        return [];
      }
      return [
        {
          authorName: review.authorAttribution?.displayName ?? "Google diner",
          rating:
            typeof review.rating === "number"
              ? Math.max(1, Math.min(5, Math.round(review.rating)))
              : 5,
          relativeTime: review.relativePublishTimeDescription ?? "Recent",
          text,
        },
      ];
    });

  return {
    configured: true,
    googlePlaceId:
      typeof matched.id === "string" && matched.id.length > 0
        ? matched.id
        : (place.googlePlaceId ?? null),
    formattedAddress,
    coordinates,
    openingHours,
    businessStatus: parseBusinessStatus(matched.businessStatus),
    rating: typeof matched.rating === "number" ? matched.rating : null,
    userRatingCount:
      typeof matched.userRatingCount === "number"
        ? matched.userRatingCount
        : null,
    googleMapsUri:
      typeof matched.googleMapsUri === "string" &&
      /^https:\/\//i.test(matched.googleMapsUri)
        ? matched.googleMapsUri
        : null,
    photoRefs,
    photos: buildProxiedPhotos(place.slug, photoRefs),
    reviews,
    syncedAt: syncedAtIso,
  };
}

/**
 * Quota-safe Google Places API (New) lookup:
 * - Zero-config when GOOGLE_PLACES_API_KEY is absent.
 * - Uses Place Details by stored googlePlaceId when available, otherwise Text Search
 *   tightly biased around the verified Milan coordinates.
 * - Does NOT eagerly call `/media` for every photo on search; instead returns
 *   proxied `/api/v1/places/[slug]/photo?i=N` URLs cached on Vercel CDN so ~120
 *   venues stay well under the 1,000/month free Photo SKU.
 */
export async function fetchLiveGooglePlaceMedia(
  place: Place,
  options?: { forceRefresh?: boolean },
): Promise<LivePlaceMediaResult> {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!apiKey) {
    return UNCONFIGURED_RESULT;
  }

  const now = Date.now();
  if (!options?.forceRefresh) {
    const cached = mediaCache.get(place.id);
    if (cached && cached.expiresAt > now) {
      return cached.result;
    }
  }

  const existingInFlight = inFlightRequests.get(place.id);
  if (existingInFlight) {
    return existingInFlight;
  }

  const task = executeGooglePlaceLookup(place, apiKey, now).finally(() => {
    inFlightRequests.delete(place.id);
  });
  inFlightRequests.set(place.id, task);
  return task;
}

async function executeGooglePlaceLookup(
  place: Place,
  apiKey: string,
  now: number,
): Promise<LivePlaceMediaResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);

  const emptyConfigured: LivePlaceMediaResult = {
    ...UNCONFIGURED_RESULT,
    configured: true,
  };

  try {
    let matched: GooglePlaceRecord | undefined;

    if (
      place.googlePlaceId &&
      /^[A-Za-z0-9_-]{8,160}$/.test(place.googlePlaceId)
    ) {
      const detailRes = await fetch(
        `https://places.googleapis.com/v1/places/${encodeURIComponent(place.googlePlaceId)}`,
        {
          headers: {
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask": SINGLE_PLACE_FIELD_MASK,
          },
          signal: controller.signal,
        },
      );
      if (detailRes.ok) {
        matched = (await detailRes.json()) as GooglePlaceRecord;
      }
    }

    if (!matched) {
      const searchRes = await fetch(
        "https://places.googleapis.com/v1/places:searchText",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask": FIELD_MASK,
          },
          body: JSON.stringify({
            textQuery: `${place.name} ${place.address}`,
            maxResultCount: 1,
            locationBias: {
              circle: {
                center: {
                  latitude: place.coordinates.lat,
                  longitude: place.coordinates.lng,
                },
                radius: 250,
              },
            },
          }),
          signal: controller.signal,
        },
      );

      if (!searchRes.ok) {
        return emptyConfigured;
      }
      const data = (await searchRes.json()) as GooglePlacesSearchResponse;
      matched = data.places?.[0];
    }

    if (!matched) {
      return emptyConfigured;
    }

    const syncedAtIso = new Date(now).toISOString();
    const result = normalizePlaceRecord(place, matched, syncedAtIso);

    if (mediaCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = mediaCache.keys().next().value;
      if (oldestKey !== undefined) {
        mediaCache.delete(oldestKey);
      }
    }
    mediaCache.set(place.id, {
      expiresAt: now + ENRICHMENT_CACHE_TTL_MS,
      result,
    });

    return result;
  } catch {
    return emptyConfigured;
  } finally {
    clearTimeout(timeout);
  }
}

export function buildMediaResultFromCache(
  place: Place,
  cachedPhotos: readonly CachedGooglePhotoRef[],
  cachedReviews: readonly CachedGoogleReview[],
  syncedAtIso: string | null,
): LivePlaceMediaResult {
  return {
    configured:
      Boolean(process.env.GOOGLE_PLACES_API_KEY?.trim()) ||
      cachedPhotos.length > 0,
    googlePlaceId: place.googlePlaceId ?? null,
    formattedAddress: place.address,
    coordinates: place.coordinates,
    openingHours: place.hoursSource === "google" ? place.openingHours : null,
    businessStatus: place.businessStatus ?? null,
    rating: place.googleRating ?? null,
    userRatingCount: place.googleReviewCount ?? null,
    googleMapsUri: place.googleMapsUri ?? null,
    photoRefs: [...cachedPhotos],
    photos: buildProxiedPhotos(place.slug, cachedPhotos),
    reviews: [...cachedReviews],
    syncedAt: syncedAtIso,
  };
}
