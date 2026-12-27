import { PlaceReviewInputSchema } from "@/domain/entities/place.schema";
import { scanPublicTextPayload } from "@/domain/services/securityScanner";
import { getPlaceRepository } from "@/infrastructure/repositories";
import {
  extractClientKey,
  writeEndpointLimiter,
} from "@/infrastructure/security/rateLimit";
import { type NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ slug: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  const repo = getPlaceRepository();
  const place = await repo.findBySlug(slug);
  if (!place) {
    return NextResponse.json({ error: "Place not found" }, { status: 404 });
  }

  const reviews = await repo.listReviewsByPlaceId(place.id);
  return NextResponse.json(
    {
      placeId: place.id,
      slug: place.slug,
      total: reviews.length,
      reviews,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}

export async function POST(request: NextRequest, context: RouteContext) {
  const rateCheck = writeEndpointLimiter.check(
    `rev:${extractClientKey(request.headers)}`,
  );
  if (!rateCheck.allowed) {
    return NextResponse.json(
      { error: "Too many review submissions. Please wait a minute." },
      {
        status: 429,
        headers: { "Retry-After": String(rateCheck.retryAfterSeconds) },
      },
    );
  }

  const { slug } = await context.params;
  const repo = getPlaceRepository();
  const place = await repo.findBySlug(slug);
  if (!place) {
    return NextResponse.json({ error: "Place not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = PlaceReviewInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const scan = scanPublicTextPayload({
    texts: [
      { field: "authorName", value: parsed.data.authorName },
      { field: "dishOrdered", value: parsed.data.dishOrdered },
      { field: "comment", value: parsed.data.comment },
    ],
    urls: [{ field: "menuPhotoUrl", value: parsed.data.menuPhotoUrl }],
    honeypot: parsed.data.companyWebsite,
  });
  if (scan.verdict === "blocked") {
    return NextResponse.json(
      { error: "Note blocked by automated security filter." },
      { status: 400 },
    );
  }

  const review = await repo.createReview(place.id, parsed.data);
  return NextResponse.json({ review }, { status: 201 });
}
