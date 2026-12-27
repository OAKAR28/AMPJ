import { PlaceSubmissionInputSchema } from "@/domain/entities/place.schema";
import {
  isHoneypotTriggered,
  scanPlaceSubmission,
} from "@/domain/services/securityScanner";
import { getPlaceRepository } from "@/infrastructure/repositories";
import {
  extractClientKey,
  writeEndpointLimiter,
} from "@/infrastructure/security/rateLimit";
import { type NextRequest, NextResponse } from "next/server";

const MAX_BODY_BYTES = 16 * 1024;

export async function POST(request: NextRequest): Promise<NextResponse> {
  const rate = writeEndpointLimiter.check(
    `sub:${extractClientKey(request.headers)}`,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many submissions. Please wait a moment." },
      {
        status: 429,
        headers: {
          "Retry-After": String(rate.retryAfterSeconds),
          "X-RateLimit-Remaining": "0",
        },
      },
    );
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
      { error: "Submission payload is too large" },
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

  const parsed = PlaceSubmissionInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  // Drop bot honeypot traffic without polluting the moderation queue
  if (isHoneypotTriggered(parsed.data.companyWebsite)) {
    return NextResponse.json(
      {
        error: "Submission could not be accepted. Check your fields and links.",
      },
      { status: 400 },
    );
  }

  const repo = getPlaceRepository();
  const existingPlaces = await repo.findAll();
  const scan = scanPlaceSubmission(parsed.data, existingPlaces);
  const created = await repo.createSubmission(parsed.data, scan);

  if (scan.verdict === "blocked") {
    return NextResponse.json(
      {
        error: "Submission could not be accepted. Check your fields and links.",
      },
      { status: 400 },
    );
  }

  return NextResponse.json(
    {
      ...created,
      verdict: scan.verdict,
    },
    {
      status: 201,
      headers: { "X-RateLimit-Remaining": String(rate.remaining) },
    },
  );
}
