import { fetchLiveGooglePlaceMedia } from "@/infrastructure/providers/googlePlacesEnricher";
import { getPlaceRepository } from "@/infrastructure/repositories";
import {
  NOINDEX_SECURITY_HEADERS,
  authenticateAdminRequestAsync,
  stealthNotFoundResponse,
  verifySameOriginForCookieMutation,
} from "@/infrastructure/security/adminAuth";
import {
  adminSyncLimiter,
  extractClientKey,
} from "@/infrastructure/security/rateLimit";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const SyncGoogleBodySchema = z
  .object({
    slug: z.string().trim().min(1).max(120).optional(),
    limit: z.number().int().min(1).max(20).optional(),
    force: z.boolean().optional(),
  })
  .optional();

export async function POST(request: NextRequest): Promise<NextResponse> {
  const repo = getPlaceRepository();
  const auth = await authenticateAdminRequestAsync(request, repo);
  if (!auth.authenticated) {
    return stealthNotFoundResponse();
  }
  if (auth.method === "cookie" && !verifySameOriginForCookieMutation(request)) {
    return stealthNotFoundResponse();
  }

  const rate = adminSyncLimiter.check(
    `admin-sync:${extractClientKey(request.headers)}`,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error:
          "Google sync cooldown active. Wait before syncing another batch.",
      },
      {
        status: 429,
        headers: {
          ...NOINDEX_SECURITY_HEADERS,
          "Retry-After": String(rate.retryAfterSeconds),
        },
      },
    );
  }

  if (!process.env.GOOGLE_PLACES_API_KEY?.trim()) {
    return NextResponse.json(
      {
        error: "Google Places integration is not configured on the server.",
      },
      { status: 400, headers: NOINDEX_SECURITY_HEADERS },
    );
  }

  let body: unknown = undefined;
  try {
    const text = await request.text();
    if (text.trim().length > 0) {
      body = JSON.parse(text);
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400, headers: NOINDEX_SECURITY_HEADERS },
    );
  }

  const parsed = SyncGoogleBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid sync parameters" },
      { status: 400, headers: NOINDEX_SECURITY_HEADERS },
    );
  }

  const limit = parsed.data?.limit ?? 10;
  const force = parsed.data?.force ?? false;

  const targets = parsed.data?.slug
    ? [await repo.findBySlug(parsed.data.slug)].filter(
        (p): p is NonNullable<typeof p> => p !== null,
      )
    : (await repo.findAll())
        .filter((p) => force || p.hoursSource !== "google" || !p.googlePlaceId)
        .slice(0, limit);

  let checked = 0;
  let updated = 0;
  let removedClosed = 0;

  for (const place of targets) {
    checked += 1;
    const enrichment = await fetchLiveGooglePlaceMedia(place, {
      forceRefresh: force,
    });
    const saved = await repo.saveGoogleEnrichment(place.id, enrichment);
    if (saved.removedPermanentlyClosed) {
      removedClosed += 1;
    } else if (
      saved.place &&
      (enrichment.googlePlaceId || enrichment.photoRefs.length > 0)
    ) {
      updated += 1;
    }
  }

  await repo.recordAudit({
    actor: auth.actor,
    action: "sync_google_places",
    summary: `Google Places sync checked ${checked} places (${updated} updated, ${removedClosed} closed removed)`,
  });

  return NextResponse.json(
    {
      checked,
      updated,
      removedClosed,
    },
    { status: 200, headers: NOINDEX_SECURITY_HEADERS },
  );
}
