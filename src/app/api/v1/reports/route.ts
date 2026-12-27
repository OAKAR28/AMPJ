import { IssueReportInputSchema } from "@/domain/entities/place.schema";
import { scanPublicTextPayload } from "@/domain/services/securityScanner";
import { getPlaceRepository } from "@/infrastructure/repositories";
import {
  extractClientKey,
  writeEndpointLimiter,
} from "@/infrastructure/security/rateLimit";
import { type NextRequest, NextResponse } from "next/server";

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

  let body: unknown;
  try {
    body = await request.json();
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
