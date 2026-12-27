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
const MAX_PHOTO_INDEX = 9;
const PHOTO_REF_TTL_MS = 24 * 60 * 60 * 1000;
const GALLERY_UPGRADE_CUTOFF_MS = Date.parse("2026-12-27T23:15:00.000Z");

function unavailablePhotoResponse(): NextResponse {
  return NextResponse.json(
    { error: "Photo unavailable" },
    {
      status: 404,
      headers: {
        "Cache-Control": "private, max-age=1800",
      },
    },
  );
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
 * SSRF-, XSS-, and Google Maps Platform ToS-compliant photo proxy:
 * - Resolves Google CDN URIs strictly server-side with host allowlisting.
 * - Strictly allows raster image MIME types only (never SVG).
 * - Never re-hosts or permanently stores image binaries on a shared CDN
 *   (browser-private HTTP caching only).
 * - Preserves photographer attribution via X-Photo-Attribution header.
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
    Number.isFinite(rawIndex) && rawIndex >= 0 && rawIndex <= MAX_PHOTO_INDEX
      ? rawIndex
      : 0;

  if (!process.env.GOOGLE_PLACES_API_KEY?.trim()) {
    return unavailablePhotoResponse();
  }

  let cache = await repo.getGoogleCache(place.id);
  const syncedMs = cache ? new Date(cache.syncedAt).getTime() : Number.NaN;
  const cacheAgeMs = Number.isFinite(syncedMs)
    ? Date.now() - syncedMs
    : Number.POSITIVE_INFINITY;
  const needsGalleryUpgrade =
    cache !== null &&
    photoIndex >= cache.photos.length &&
    cache.photos.length <= 3 &&
    (!Number.isFinite(syncedMs) || syncedMs < GALLERY_UPGRADE_CUTOFF_MS);
  const cacheFresh =
    cache !== null &&
    Number.isFinite(cacheAgeMs) &&
    cacheAgeMs < PHOTO_REF_TTL_MS &&
    !needsGalleryUpgrade;

  if (!cache || !cacheFresh) {
    const live = await fetchLiveGooglePlaceMedia(place);
    await repo.saveGoogleEnrichment(place.id, live);
    cache = {
      photos: live.photoRefs,
      reviews: live.reviews,
      syncedAt: live.syncedAt ?? new Date().toISOString(),
    };
  }

  const ref = cache.photos[photoIndex];
  if (!ref) {
    return unavailablePhotoResponse();
  }

  try {
    let remoteUri = await resolveGooglePhotoMediaUri(ref.name, 1080);
    let fetched = remoteUri ? await fetchSafeGoogleImage(remoteUri) : null;

    if (!fetched) {
      remoteUri = await resolveGooglePhotoMediaUri(ref.name, 1080, {
        bypassCache: true,
      });
      fetched = remoteUri ? await fetchSafeGoogleImage(remoteUri) : null;
    }

    if (!fetched) {
      return unavailablePhotoResponse();
    }

    const headers: Record<string, string> = {
      "Content-Type": fetched.contentType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    };
    if (ref.attribution) {
      headers["X-Photo-Attribution"] = ref.attribution.replace(/[\r\n]/g, " ");
    }

    return new NextResponse(Buffer.from(fetched.bytes), {
      status: 200,
      headers,
    });
  } catch {
    return unavailablePhotoResponse();
  }
}
