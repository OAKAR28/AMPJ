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

interface RouteContext {
  params: Promise<{ id: string }>;
}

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
    `admin-rep:${extractClientKey(request.headers)}`,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Admin API rate limit reached" },
      { status: 429, headers: NOINDEX_SECURITY_HEADERS },
    );
  }

  const { id } = await context.params;
  const resolved = await repo.resolveReport(id);
  if (!resolved) {
    return NextResponse.json(
      { error: "Report not found" },
      { status: 404, headers: NOINDEX_SECURITY_HEADERS },
    );
  }

  await repo.recordAudit({
    actor: auth.actor,
    action: "resolve_report",
    targetId: id,
    summary: `Resolved issue report ${id}`,
  });

  return NextResponse.json(
    { report: resolved },
    { status: 200, headers: NOINDEX_SECURITY_HEADERS },
  );
}
