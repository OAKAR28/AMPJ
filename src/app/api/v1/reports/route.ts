import { IssueReportInputSchema } from "@/domain/entities/place.schema";
import {
  isHoneypotTriggered,
  scanPublicTextPayload,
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
    `rep:${extractClientKey(request.headers)}`,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many reports. Please wait a moment." },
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
      { error: "Report payload is too large" },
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

  const parsed = IssueReportInputSchema.safeParse(body);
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
      { error: "Report blocked by automated security filter." },
      { status: 400 },
    );
  }

  const scan = scanPublicTextPayload({
    texts: [{ field: "note", value: parsed.data.note }],
    honeypot: parsed.data.companyWebsite,
  });
  if (scan.verdict === "blocked") {
    return NextResponse.json(
      { error: "Report blocked by automated security filter." },
      { status: 400 },
    );
  }

  const repo = getPlaceRepository();
  const targetPlace = await repo.findById(parsed.data.placeId);
  if (!targetPlace) {
    return NextResponse.json(
      {
        error: "Referenced place does not exist",
        placeId: parsed.data.placeId,
      },
      { status: 404 },
    );
  }

  const created = await repo.createReport(parsed.data);
  return NextResponse.json(created, {
    status: 201,
    headers: { "X-RateLimit-Remaining": String(rate.remaining) },
  });
}
