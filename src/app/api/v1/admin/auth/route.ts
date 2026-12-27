import { getPlaceRepository } from "@/infrastructure/repositories";
import {
  ADMIN_COOKIE_NAME,
  NOINDEX_SECURITY_HEADERS,
  authenticateAdminRequest,
  buildAdminCookieOptions,
  createSignedAdminSessionToken,
  revokeAdminSessionJti,
  stealthNotFoundResponse,
  verifyAdminPassword,
  verifyAdminPathSecret,
  verifySameOriginForCookieMutation,
} from "@/infrastructure/security/adminAuth";
import {
  adminAuthLimiter,
  extractClientKey,
} from "@/infrastructure/security/rateLimit";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const LoginBodySchema = z.object({
  accessKey: z.string().min(1).max(200),
  password: z.string().min(1).max(200),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const clientKey = extractClientKey(request.headers);

  // Rate-limit BEFORE checking path secret so brute-force secret probing is also throttled
  const rate = adminAuthLimiter.check(`admin-auth:${clientKey}`);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many failed attempts. Wait before retrying." },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(rate.retryAfterSeconds),
        },
      },
    );
  }

  if (!verifySameOriginForCookieMutation(request)) {
    return stealthNotFoundResponse();
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return stealthNotFoundResponse();
  }

  const parsed = LoginBodySchema.safeParse(body);
  if (!parsed.success || !verifyAdminPathSecret(parsed.data.accessKey)) {
    return stealthNotFoundResponse();
  }

  if (!verifyAdminPassword(parsed.data.password)) {
    const repo = getPlaceRepository();
    await repo.recordAudit({
      actor: "system",
      action: "admin_login_failed",
      summary: "Failed Control Space password attempt blocked",
    });
    return NextResponse.json(
      { error: "Invalid credentials" },
      { status: 401, headers: NOINDEX_SECURITY_HEADERS },
    );
  }

  const token = createSignedAdminSessionToken();
  if (!token) {
    return stealthNotFoundResponse();
  }

  const repo = getPlaceRepository();
  await repo.recordAudit({
    actor: "admin",
    action: "admin_login_success",
    summary: "Admin signed in to Control Space",
  });

  const isSecure =
    request.url.startsWith("https://") ||
    request.headers.get("x-forwarded-proto") === "https";
  const response = NextResponse.json(
    { ok: true },
    { status: 200, headers: NOINDEX_SECURITY_HEADERS },
  );
  response.cookies.set(
    ADMIN_COOKIE_NAME,
    token,
    buildAdminCookieOptions(isSecure),
  );
  return response;
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const auth = authenticateAdminRequest(request);
  if (!auth.authenticated || auth.method !== "cookie") {
    // Unauthenticated DELETE returns stealth 404 (no Set-Cookie oracle)
    return stealthNotFoundResponse();
  }
  if (!verifySameOriginForCookieMutation(request)) {
    return stealthNotFoundResponse();
  }

  revokeAdminSessionJti(auth.sessionJti);

  const response = NextResponse.json(
    { ok: true },
    { status: 200, headers: NOINDEX_SECURITY_HEADERS },
  );
  response.cookies.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    secure:
      request.url.startsWith("https://") ||
      process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  return response;
}
