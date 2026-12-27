import { PlaceEditProposalInputSchema } from "@/domain/entities/place.schema";
import {
  isHoneypotTriggered,
  scanPlaceEditProposal,
} from "@/domain/services/securityScanner";
import { getPlaceRepository } from "@/infrastructure/repositories";
import {
  extractClientKey,
  writeEndpointLimiter,
} from "@/infrastructure/security/rateLimit";
import { type NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ slug: string }>;
}

const MAX_BODY_BYTES = 16 * 1024;

export async function POST(
  request: NextRequest,
  context: RouteContext,
): Promise<NextResponse> {
  const rate = writeEndpointLimiter.check(
    `edit:${extractClientKey(request.headers)}`,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many edit proposals. Please wait a minute." },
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

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload" },
      { status: 400 },
    );
  }
  if (Buffer.byteLength(rawText, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: "Edit payload is too large" },
      { status: 413 },
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON" },
      { status: 400 },
    );
  }

  const parsed = PlaceEditProposalInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  if (isHoneypotTriggered(parsed.data.companyWebsite)) {
    return NextResponse.json(
      { error: "Edit could not be accepted. Check your fields and links." },
      { status: 400 },
    );
  }

  const { scan, diff } = scanPlaceEditProposal(parsed.data, place);
  const created = await repo.createEditProposal(place, parsed.data, diff, scan);

  if (scan.verdict === "blocked") {
    return NextResponse.json(
      {
        error: "Edit could not be accepted. Check your fields and links.",
      },
      { status: 400 },
    );
  }

  return NextResponse.json(
    {
      id: created.id,
      status: created.status,
      verdict: scan.verdict,
      diffCount: diff.length,
    },
    {
      status: 201,
      headers: { "X-RateLimit-Remaining": String(rate.remaining) },
    },
  );
}
