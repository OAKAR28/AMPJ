import { searchMilanAddresses } from "@/infrastructure/providers/photonGeocoder";
import {
  extractClientKey,
  geocodeEndpointLimiter,
} from "@/infrastructure/security/rateLimit";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const GeocodeQuerySchema = z.object({
  q: z.string().trim().min(3, "Enter at least 3 characters").max(120),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const rate = geocodeEndpointLimiter.check(
    `geo:${extractClientKey(request.headers)}`,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many address lookups. Slow down slightly." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  const rawQuery = request.nextUrl.searchParams.get("q") ?? "";
  const parsed = GeocodeQuerySchema.safeParse({ q: rawQuery });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid geocode query",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  try {
    const { results, cacheHit, provider } = await searchMilanAddresses(
      parsed.data.q,
      6,
    );
    return NextResponse.json(
      {
        provider,
        results,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
          "X-Cache": cacheHit ? "HIT" : "MISS",
          "X-RateLimit-Remaining": String(rate.remaining),
        },
      },
    );
  } catch {
    return NextResponse.json(
      {
        provider: "photon-komoot",
        results: [],
        warning: "Geocoder temporarily unreachable",
      },
      { status: 200 },
    );
  }
}
