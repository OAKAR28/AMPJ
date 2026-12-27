import { fetchLiveMilanOsmPlaces } from "@/infrastructure/providers/overpassMilanProvider";
import { getPlaceRepository } from "@/infrastructure/repositories";
import { safeEqualSecret } from "@/infrastructure/security/adminAuth";
import {
  extractClientKey,
  refreshEndpointLimiter,
} from "@/infrastructure/security/rateLimit";
import { type NextRequest, NextResponse } from "next/server";

function isAuthorizedRefresh(
  request: NextRequest,
  expectedTokens: readonly string[],
): boolean {
  const authHeader = request.headers.get("authorization") ?? "";
  const tokenHeader = request.headers.get("x-refresh-token") ?? "";
  const presented = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : tokenHeader.trim();

  if (!presented) {
    return false;
  }

  return expectedTokens.some((expected) =>
    safeEqualSecret(presented, expected),
  );
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const configuredTokens = [
    process.env.REFRESH_API_TOKEN?.trim(),
    process.env.ADMIN_API_TOKEN?.trim(),
  ].filter((t): t is string => Boolean(t && t.length > 0));

  if (configuredTokens.length === 0) {
    return NextResponse.json(
      {
        error: "Live refresh endpoint is disabled",
      },
      { status: 403 },
    );
  }

  if (!isAuthorizedRefresh(request, configuredTokens)) {
    return NextResponse.json(
      { error: "Unauthorized refresh request" },
      { status: 401 },
    );
  }

  const rate = refreshEndpointLimiter.check(extractClientKey(request.headers));
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Refresh cooldown active. Try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  try {
    const repo = getPlaceRepository();
    const livePlaces = await fetchLiveMilanOsmPlaces();
    const merged = await repo.mergePlaces(livePlaces);
    return NextResponse.json({
      source: "OpenStreetMap Overpass API (merged)",
      ...merged,
      refreshedAt: repo.getLastRefreshedAt(),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Live Overpass refresh failed";
    return NextResponse.json(
      {
        error: "Could not refresh from OpenStreetMap Overpass API",
        detail: message,
      },
      { status: 502 },
    );
  }
}
