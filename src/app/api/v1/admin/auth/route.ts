import { getPlaceRepository } from "@/infrastructure/repositories";
import {
  ADMIN_COOKIE_NAME,
  ADMIN_HOST_COOKIE_NAME,
  NOINDEX_SECURITY_HEADERS,
  SESSION_TTL_MS,
  authenticateAdminRequestAsync,
  buildAdminCookieOptions,
  createSignedAdminSessionToken,
  getAdminCookieName,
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

const MAX_AUTH_BODY_BYTES = 4 * 1024;
const GLOBAL_LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
const GLOBAL_LOCKOUT_MAX_FAILURES = 8;

const LoginBodySchema = z.object({
  accessKey: z.string().min(1).max(200),
  password: z.string().min(1).max(200),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const clientKey = extractClientKey(request.headers);

  // Per-instance rate limit BEFORE checking path secret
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

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return stealthNotFoundResponse();
  }
  if (Buffer.byteLength(rawText, "utf8") > MAX_AUTH_BODY_BYTES) {
    return stealthNotFoundResponse();
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return stealthNotFoundResponse();
  }

  const parsed = LoginBodySchema.safeParse(body);
  if (!parsed.success || !verifyAdminPathSecret(parsed.data.accessKey)) {
    return stealthNotFoundResponse();
  }

  // Persistent cross-instance brute-force lockout via DB audit log
  const repo = getPlaceRepository();
  const recentFailures = await repo.countRecentFailedAdminLogins(
    GLOBAL_LOCKOUT_WINDOW_MS,
  );
  if (recentFailures >= GLOBAL_LOCKOUT_MAX_FAILURES) {
    return NextResponse.json(
      { error: "Too many failed attempts. Control Space temporarily locked." },
      {
        status: 429,
        headers: {
          ...NOINDEX_SECURITY_HEADERS,
          "Retry-After": "900",
        },
      },
    );
  }

  if (!verifyAdminPassword(parsed.data.password)) {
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

  await repo.recordAudit({
    actor: "admin",
    action: "admin_login_success",
    summary: "Admin signed in to Control Space",
  });

  const isSecure =
    request.url.startsWith("https://") ||
    request.headers.get("x-forwarded-proto") === "https";
  const cookieName = getAdminCookieName(isSecure);
  const response = NextResponse.json(
    { ok: true },
    { status: 200, headers: NOINDEX_SECURITY_HEADERS },
  );
  response.cookies.set(cookieName, token, buildAdminCookieOptions(isSecure));
  return response;
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const repo = getPlaceRepository();
  const auth = await authenticateAdminRequestAsync(request, repo);
  if (!auth.authenticated || auth.method !== "cookie") {
    return stealthNotFoundResponse();
  }
  if (!verifySameOriginForCookieMutation(request)) {
    return stealthNotFoundResponse();
  }

  if (auth.sessionJti) {
    revokeAdminSessionJti(auth.sessionJti);
    await repo.revokeAdminSession(
      auth.sessionJti,
      auth.sessionExp ?? Date.now() + SESSION_TTL_MS,
    );
  }

  const isSecure =
    request.url.startsWith("https://") ||
    request.headers.get("x-forwarded-proto") === "https" ||
    process.env.NODE_ENV === "production";

  const response = NextResponse.json(
    { ok: true },
    { status: 200, headers: NOINDEX_SECURITY_HEADERS },
  );
  for (const name of [ADMIN_HOST_COOKIE_NAME, ADMIN_COOKIE_NAME]) {
    response.cookies.set(name, "", {
      httpOnly: true,
      secure: isSecure,
      sameSite: "strict",
      path: "/",
      maxAge: 0,
    });
  }
  return response;
}
