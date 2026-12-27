import {
  createHash,
  createHmac,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import type { ChangeRequestActor } from "@/domain/entities/place.schema";
import type { IFeedbackRepository } from "@/domain/ports/placeRepository";
import { type NextRequest, NextResponse } from "next/server";

export const ADMIN_COOKIE_NAME = "milano_control_session";
export const ADMIN_HOST_COOKIE_NAME = "__Host-milano_control_session";
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_REVOKED_TOKENS = 500;

interface AdminSessionPayload {
  sub: "admin";
  jti: string;
  iat: number;
  exp: number;
}

export interface AdminAuthResult {
  authenticated: boolean;
  actor: ChangeRequestActor;
  method: "cookie" | "bearer" | "none";
  sessionJti?: string;
  sessionExp?: number;
}

export const NOINDEX_SECURITY_HEADERS: Record<string, string> = {
  "X-Robots-Tag": "noindex, nofollow, noarchive, nosnippet",
  "Cache-Control": "private, no-store, no-cache, must-revalidate",
  "Referrer-Policy": "no-referrer",
};

const revokedJtis = new Map<string, number>();

function pruneRevokedJtis(nowMs: number): void {
  for (const [jti, exp] of revokedJtis) {
    if (exp <= nowMs) {
      revokedJtis.delete(jti);
    }
  }
}

export function revokeAdminSessionJti(jti: string | undefined): void {
  if (!jti) {
    return;
  }
  const now = Date.now();
  pruneRevokedJtis(now);
  if (revokedJtis.size >= MAX_REVOKED_TOKENS) {
    const oldest = revokedJtis.keys().next().value;
    if (oldest !== undefined) {
      revokedJtis.delete(oldest);
    }
  }
  revokedJtis.set(jti, now + SESSION_TTL_MS);
}

export function getAdminCookieName(isSecureRequest: boolean): string {
  return isSecureRequest || process.env.NODE_ENV === "production"
    ? ADMIN_HOST_COOKIE_NAME
    : ADMIN_COOKIE_NAME;
}

export function readAdminCookieToken(cookies: {
  get: (name: string) => { value: string } | undefined;
}): string | undefined {
  return (
    cookies.get(ADMIN_HOST_COOKIE_NAME)?.value ??
    cookies.get(ADMIN_COOKIE_NAME)?.value
  );
}

/**
 * Hashes both inputs with SHA-256 before timingSafeEqual so neither value nor
 * length can ever leak through timing side-channels.
 */
export function safeEqualSecret(candidate: string, expected: string): boolean {
  if (!candidate || !expected) {
    return false;
  }
  const hashA = createHash("sha256").update(candidate, "utf8").digest();
  const hashB = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(hashA, hashB);
}

export function isControlSpaceConfigured(): boolean {
  const pathSecret = process.env.ADMIN_PATH_SECRET?.trim() ?? "";
  const password = process.env.ADMIN_PASSWORD?.trim() ?? "";
  const sessionSecret = process.env.ADMIN_SESSION_SECRET?.trim() ?? "";
  return (
    pathSecret.length >= 16 &&
    password.length >= 12 &&
    sessionSecret.length >= 16
  );
}

export function verifyAdminPathSecret(candidateSlug: string): boolean {
  const configured = process.env.ADMIN_PATH_SECRET?.trim() ?? "";
  if (configured.length < 16) {
    return false;
  }
  return safeEqualSecret(candidateSlug, configured);
}

export function verifyAdminPassword(candidatePassword: string): boolean {
  const configured = process.env.ADMIN_PASSWORD?.trim() ?? "";
  if (configured.length < 12) {
    return false;
  }
  return safeEqualSecret(candidatePassword, configured);
}

function getSessionSigningSecret(): string | null {
  const secret = process.env.ADMIN_SESSION_SECRET?.trim() ?? "";
  return secret.length >= 16 ? secret : null;
}

export function createSignedAdminSessionToken(
  nowMs = Date.now(),
): string | null {
  const secret = getSessionSigningSecret();
  if (!secret) {
    return null;
  }
  const payload: AdminSessionPayload = {
    sub: "admin",
    jti: randomUUID(),
    iat: nowMs,
    exp: nowMs + SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const signature = createHmac("sha256", secret)
    .update(encodedPayload, "utf8")
    .digest("base64url");
  return `${encodedPayload}.${signature}`;
}

export function decodeVerifiedAdminSession(
  token: string | undefined,
  nowMs = Date.now(),
): AdminSessionPayload | null {
  const secret = getSessionSigningSecret();
  if (!secret || !token) {
    return null;
  }
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return null;
  }
  const [encodedPayload, presentedSig] = parts;
  const expectedSig = createHmac("sha256", secret)
    .update(encodedPayload, "utf8")
    .digest("base64url");

  if (!safeEqualSecret(presentedSig, expectedSig)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    ) as Partial<AdminSessionPayload>;
    if (
      decoded.sub !== "admin" ||
      typeof decoded.jti !== "string" ||
      decoded.jti.length < 8 ||
      typeof decoded.exp !== "number" ||
      decoded.exp <= nowMs ||
      typeof decoded.iat !== "number" ||
      decoded.iat > nowMs + 60_000
    ) {
      return null;
    }
    pruneRevokedJtis(nowMs);
    if (revokedJtis.has(decoded.jti)) {
      return null;
    }
    return {
      sub: "admin",
      jti: decoded.jti,
      iat: decoded.iat,
      exp: decoded.exp,
    };
  } catch {
    return null;
  }
}

export function verifySignedAdminSessionToken(
  token: string | undefined,
  nowMs = Date.now(),
): boolean {
  return decodeVerifiedAdminSession(token, nowMs) !== null;
}

export function verifyAdminBearerToken(authHeader: string | null): boolean {
  const configuredToken = process.env.ADMIN_API_TOKEN?.trim() ?? "";
  if (configuredToken.length < 16 || !authHeader) {
    return false;
  }
  if (!authHeader.startsWith("Bearer ")) {
    return false;
  }
  const presented = authHeader.slice(7).trim();
  return safeEqualSecret(presented, configuredToken);
}

/**
 * Verifies same-origin for cookie-authenticated mutating requests and fails
 * closed if neither Origin nor Referer matches the request origin.
 */
export function verifySameOriginForCookieMutation(
  request: NextRequest,
): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (
    secFetchSite &&
    secFetchSite !== "same-origin" &&
    secFetchSite !== "none"
  ) {
    return false;
  }

  let expectedOrigin: string;
  try {
    expectedOrigin = new URL(request.url).origin;
  } catch {
    return false;
  }

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).origin === expectedOrigin;
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).origin === expectedOrigin;
    } catch {
      return false;
    }
  }

  return secFetchSite === "same-origin";
}

/**
 * Authenticates an admin UI request (signed HttpOnly cookie -> actor "admin")
 * or an external AI agent request (Bearer ADMIN_API_TOKEN -> strictly actor "ai-agent").
 * Never trusts client-supplied actor headers.
 */
export function authenticateAdminRequest(
  request: NextRequest,
): AdminAuthResult {
  const authHeader = request.headers.get("authorization");
  if (verifyAdminBearerToken(authHeader)) {
    return { authenticated: true, actor: "ai-agent", method: "bearer" };
  }

  const cookieToken = readAdminCookieToken(request.cookies);
  const session = decodeVerifiedAdminSession(cookieToken);
  if (session) {
    return {
      authenticated: true,
      actor: "admin",
      method: "cookie",
      sessionJti: session.jti,
      sessionExp: session.exp,
    };
  }

  return { authenticated: false, actor: "system", method: "none" };
}

/**
 * Full async authentication check that also validates persistent cross-instance
 * session revocation in Postgres / local storage.
 */
export async function authenticateAdminRequestAsync(
  request: NextRequest,
  repo: Pick<IFeedbackRepository, "isAdminSessionRevoked">,
): Promise<AdminAuthResult> {
  const base = authenticateAdminRequest(request);
  if (!base.authenticated || base.method !== "cookie" || !base.sessionJti) {
    return base;
  }
  const revoked = await repo.isAdminSessionRevoked(base.sessionJti);
  if (revoked) {
    revokeAdminSessionJti(base.sessionJti);
    return { authenticated: false, actor: "system", method: "none" };
  }
  return base;
}

/**
 * Returns a minimal, uniform 404 Not Found with zero route-specific discovery
 * headers so scanners and scrapers cannot distinguish hidden admin endpoints
 * from nonexistent paths.
 */
export function stealthNotFoundResponse(): NextResponse {
  return NextResponse.json(
    { error: "Not found" },
    {
      status: 404,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}

export function buildAdminCookieOptions(isSecureRequest: boolean) {
  return {
    httpOnly: true,
    secure: isSecureRequest || process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  };
}
