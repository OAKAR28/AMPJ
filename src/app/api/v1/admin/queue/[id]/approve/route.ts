import { getPlaceRepository } from "@/infrastructure/repositories";
import {
  NOINDEX_SECURITY_HEADERS,
  authenticateAdminRequestAsync,
  stealthNotFoundResponse,
  verifySameOriginForCookieMutation,
} from "@/infrastructure/security/adminAuth";
import {
  adminApiLimiter,
  extractClientKey,
} from "@/infrastructure/security/rateLimit";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const ApproveBodySchema = z
  .object({
    reviewNote: z.string().trim().max(300).optional(),
    forceOverrideBlocked: z.boolean().optional(),
  })
  .optional();

export async function POST(
  request: NextRequest,
  context: RouteContext,
): Promise<NextResponse> {
  const repo = getPlaceRepository();
  const auth = await authenticateAdminRequestAsync(request, repo);
  if (!auth.authenticated) {
    return stealthNotFoundResponse();
  }
  if (auth.method === "cookie" && !verifySameOriginForCookieMutation(request)) {
    return stealthNotFoundResponse();
  }

  const rate = adminApiLimiter.check(
    `admin-app:${extractClientKey(request.headers)}`,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Admin API rate limit reached" },
      { status: 429, headers: NOINDEX_SECURITY_HEADERS },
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

  const parsed = ApproveBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid review parameters" },
      { status: 400, headers: NOINDEX_SECURITY_HEADERS },
    );
  }

  const { id } = await context.params;
  const existing = await repo.getChangeRequestById(id);
  if (!existing) {
    return NextResponse.json(
      { error: "Change request not found" },
      { status: 404, headers: NOINDEX_SECURITY_HEADERS },
    );
  }

  if (existing.status !== "pending" && existing.status !== "quarantined") {
    return NextResponse.json(
      { error: `Request is already ${existing.status}.` },
      { status: 409, headers: NOINDEX_SECURITY_HEADERS },
    );
  }

  // Hard security guardrail: ONLY an authenticated human cookie session can override blocked/quarantined items.
  if (
    existing.status === "quarantined" ||
    existing.securityScan.verdict === "blocked"
  ) {
    if (
      auth.method !== "cookie" ||
      auth.actor !== "admin" ||
      !parsed.data?.forceOverrideBlocked
    ) {
      return NextResponse.json(
        {
          error:
            "Blocked/quarantined request cannot be approved without explicit human admin override.",
          verdict: existing.securityScan.verdict,
          flags: existing.securityScan.flags,
        },
        { status: 409, headers: NOINDEX_SECURITY_HEADERS },
      );
    }
  }

  try {
    const result = await repo.approveChangeRequest(
      id,
      auth.actor,
      parsed.data?.reviewNote,
    );
    if (!result) {
      return NextResponse.json(
        {
          error:
            "Request could not be approved (already finalized or invalid).",
        },
        { status: 409, headers: NOINDEX_SECURITY_HEADERS },
      );
    }
    return NextResponse.json(result, {
      status: 200,
      headers: NOINDEX_SECURITY_HEADERS,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to validate and apply proposed place change." },
      { status: 422, headers: NOINDEX_SECURITY_HEADERS },
    );
  }
}
