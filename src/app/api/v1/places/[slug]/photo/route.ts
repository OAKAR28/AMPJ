import {
  fetchLiveGooglePlaceMedia,
  isTrustedGooglePhotoUri,
  resolveGooglePhotoMediaUri,
} from "@/infrastructure/providers/googlePlacesEnricher";
import { getPlaceRepository } from "@/infrastructure/repositories";
import {
  extractClientKey,
  photoProxyEndpointLimiter,
} from "@/infrastructure/security/rateLimit";
import { type NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ slug: string }>;
}

const ALLOWED_RASTER_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const NEGATIVE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function redirectToLocalFallback(
  request: NextRequest,
  fallbackPath: string | null,
): NextResponse {
  const safePath = fallbackPath?.startsWith("/images/places/")
    ? fallbackPath
    : "/images/places/food-noodles.jpg";
  return NextResponse.redirect(new URL(safePath, request.url), {
    status: 302,
    headers: {
      "Cache-Control": "public, max-age=3600",
    },
  });
}

async function fetchSafeGoogleImage(
  remoteUri: string,
): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  if (!isTrustedGooglePhotoUri(remoteUri)) {
    return null;
  }

  let currentUri = remoteUri;
  for (let hop = 0; hop < 2; hop += 1) {
    const upstream = await fetch(currentUri, {
      redirect: "manual",
      signal: AbortSignal.timeout(7_000),
    });

    if (
      upstream.status >= 300 &&
      upstream.status < 400 &&
      upstream.headers.get("location")
    ) {
      const nextLoc = upstream.headers.get("location");
      if (!nextLoc || !isTrustedGooglePhotoUri(nextLoc)) {
        return null;
      }
      currentUri = nextLoc;
      continue;
    }

    if (!upstream.ok) {
      return null;
    }

    const rawContentType = (upstream.headers.get("content-type") ?? "")
      .split(";")[0]
      ?.trim()
      .toLowerCase();
    if (!rawContentType || !ALLOWED_RASTER_MIME_TYPES.has(rawContentType)) {
      return null;
    }

    const declaredLength = Number(upstream.headers.get("content-length") ?? 0);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_PHOTO_BYTES) {
      return null;
    }

    if (!upstream.body) {
      return null;
    }

    const reader = upstream.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > MAX_PHOTO_BYTES) {
          await reader.cancel();
          return null;
        }
        chunks.push(value);
      }
    }

    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { bytes: merged, contentType: rawContentType };
  }

  return null;
}

/**
 * Quota-safe, SSRF- and XSS-hardened Google Places photo proxy:
 * - Resolves Google CDN URIs strictly server-side with host allowlisting.
 * - Strictly allows raster image MIME types only (never SVG).
 * - Enforces a 5 MB streaming cap and 30-day CDN caching so ~120 venues stay
 *   well under Google's 1,000/month free Photo SKU.
 */
export async function GET(
  request: NextRequest,
  context: RouteContext,
): Promise<NextResponse> {
  const rate = photoProxyEndpointLimiter.check(
    `photo:${extractClientKey(request.headers)}`,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many photo requests" },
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

  const rawIndex = Number.parseInt(
    request.nextUrl.searchParams.get("i") ?? "0",
    10,
  );
  const photoIndex =
    Number.isFinite(rawIndex) && rawIndex >= 0 && rawIndex <= 2 ? rawIndex : 0;

  if (!process.env.GOOGLE_PLACES_API_KEY?.trim()) {
    return redirectToLocalFallback(request, place.thumbnailUrl);
  }

  let cache = await repo.getGoogleCache(place.id);
  const cacheFresh =
    cache !== null &&
    Date.now() - new Date(cache.syncedAt).getTime() < NEGATIVE_CACHE_TTL_MS;

  if (!cache || (!cacheFresh && cache.photos.length === 0)) {
    const live = await fetchLiveGooglePlaceMedia(place);
    // Persist even empty photo results so photo-less venues don't trigger repeated searches
    await repo.saveGoogleEnrichment(place.id, live);
    cache = {
      photos: live.photoRefs,
      reviews: live.reviews,
      syncedAt: live.syncedAt ?? new Date().toISOString(),
    };
  }

  const ref = cache.photos[photoIndex];
  if (!ref) {
    return redirectToLocalFallback(request, place.thumbnailUrl);
  }

  try {
    let remoteUri = await resolveGooglePhotoMediaUri(ref.name, 1080);
    let fetched = remoteUri ? await fetchSafeGoogleImage(remoteUri) : null;

    // Retry once with a fresh resolve if Google expired a cached short-lived URI
    if (!fetched) {
      remoteUri = await resolveGooglePhotoMediaUri(ref.name, 1080, {
        bypassCache: true,
      });
      fetched = remoteUri ? await fetchSafeGoogleImage(remoteUri) : null;
    }

    if (!fetched) {
      return redirectToLocalFallback(request, place.thumbnailUrl);
    }

    return new NextResponse(Buffer.from(fetched.bytes), {
      status: 200,
      headers: {
        "Content-Type": fetched.contentType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control":
          "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400",
      },
    });
  } catch {
    return redirectToLocalFallback(request, place.thumbnailUrl);
  }
}
