import {
  DELETE as deleteAdminAuth,
  POST as postAdminAuth,
} from "@/app/api/v1/admin/auth/route";
import { POST as postApprove } from "@/app/api/v1/admin/queue/[id]/approve/route";
import { POST as postReject } from "@/app/api/v1/admin/queue/[id]/reject/route";
import { GET as getAdminQueue } from "@/app/api/v1/admin/queue/route";
import { POST as postSyncGoogle } from "@/app/api/v1/admin/sync-google/route";
import { POST as postPlaceEdit } from "@/app/api/v1/places/[slug]/edits/route";
import { GET as getPlacePhoto } from "@/app/api/v1/places/[slug]/photo/route";
import { POST as postReview } from "@/app/api/v1/places/[slug]/reviews/route";
import { POST as postReport } from "@/app/api/v1/reports/route";
import { POST as postSubmission } from "@/app/api/v1/submissions/route";
import { defaultPlaceRepository } from "@/infrastructure/repositories/seedPlaceRepository";
import {
  ADMIN_COOKIE_NAME,
  createSignedAdminSessionToken,
} from "@/infrastructure/security/adminAuth";
import {
  adminApiLimiter,
  adminAuthLimiter,
  adminSyncLimiter,
  photoProxyEndpointLimiter,
  writeEndpointLimiter,
} from "@/infrastructure/security/rateLimit";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const ORIGINAL_ENV = { ...process.env };

describe("Hidden Control Space stealth auth, AI agent API & security gates", () => {
  beforeEach(() => {
    writeEndpointLimiter.reset();
    adminAuthLimiter.reset();
    adminApiLimiter.reset();
    adminSyncLimiter.reset();
    photoProxyEndpointLimiter.reset();
    process.env.ADMIN_PATH_SECRET = "secret-control-slug-2026-milano";
    process.env.ADMIN_PASSWORD = "super-strong-milan-pass";
    process.env.ADMIN_SESSION_SECRET = "session-signing-key-32-chars-min!!";
    process.env.ADMIN_API_TOKEN = "agent-bearer-token-32-chars-min!!";
    Reflect.deleteProperty(process.env, "DATABASE_URL");
    Reflect.deleteProperty(process.env, "GOOGLE_PLACES_API_KEY");
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("returns stealth 404 Not Found for all unauthenticated admin probes including DELETE logout", async () => {
    const queueRes = await getAdminQueue(
      new NextRequest("http://localhost:3000/api/v1/admin/queue"),
    );
    expect(queueRes.status).toBe(404);
    expect(queueRes.headers.get("x-robots-tag")).toBeNull();

    const approveRes = await postApprove(
      new NextRequest(
        "http://localhost:3000/api/v1/admin/queue/chg_1/approve",
        {
          method: "POST",
        },
      ),
      { params: Promise.resolve({ id: "chg_1" }) },
    );
    expect(approveRes.status).toBe(404);

    const rejectRes = await postReject(
      new NextRequest("http://localhost:3000/api/v1/admin/queue/chg_1/reject", {
        method: "POST",
      }),
      { params: Promise.resolve({ id: "chg_1" }) },
    );
    expect(rejectRes.status).toBe(404);

    const syncRes = await postSyncGoogle(
      new NextRequest("http://localhost:3000/api/v1/admin/sync-google", {
        method: "POST",
      }),
    );
    expect(syncRes.status).toBe(404);

    const unauthLogout = await deleteAdminAuth(
      new NextRequest("http://localhost:3000/api/v1/admin/auth", {
        method: "DELETE",
      }),
    );
    expect(unauthLogout.status).toBe(404);
    expect(unauthLogout.cookies.get(ADMIN_COOKIE_NAME)).toBeUndefined();

    const wrongSlugAuth = await postAdminAuth(
      new NextRequest("http://localhost:3000/api/v1/admin/auth", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "198.51.100.7",
        },
        body: JSON.stringify({
          accessKey: "wrong-slug-guess",
          password: "super-strong-milan-pass",
        }),
      }),
    );
    expect(wrongSlugAuth.status).toBe(404);
  });

  it("enforces fail-closed CSRF Origin check, brute-force lockout, signed cookie, and persistent logout revocation", async () => {
    // Missing Origin/Referer MUST fail closed with stealth 404
    const missingOriginRes = await postAdminAuth(
      new NextRequest("http://localhost:3000/api/v1/admin/auth", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "203.0.113.5",
        },
        body: JSON.stringify({
          accessKey: "secret-control-slug-2026-milano",
          password: "super-strong-milan-pass",
        }),
      }),
    );
    expect(missingOriginRes.status).toBe(404);

    // Cross-origin CSRF attempt MUST fail closed with stealth 404
    const evilOriginRes = await postAdminAuth(
      new NextRequest("http://localhost:3000/api/v1/admin/auth", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://evil.example",
          "x-forwarded-for": "203.0.113.6",
        },
        body: JSON.stringify({
          accessKey: "secret-control-slug-2026-milano",
          password: "super-strong-milan-pass",
        }),
      }),
    );
    expect(evilOriginRes.status).toBe(404);

    for (let i = 0; i < 5; i += 1) {
      const failRes = await postAdminAuth(
        new NextRequest("http://localhost:3000/api/v1/admin/auth", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
            "x-forwarded-for": "203.0.113.10",
          },
          body: JSON.stringify({
            accessKey: "secret-control-slug-2026-milano",
            password: "wrong-password",
          }),
        }),
      );
      expect(failRes.status).toBe(401);
    }

    const lockedRes = await postAdminAuth(
      new NextRequest("http://localhost:3000/api/v1/admin/auth", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          "x-forwarded-for": "203.0.113.10",
        },
        body: JSON.stringify({
          accessKey: "secret-control-slug-2026-milano",
          password: "super-strong-milan-pass",
        }),
      }),
    );
    expect(lockedRes.status).toBe(429);

    const okRes = await postAdminAuth(
      new NextRequest("http://localhost:3000/api/v1/admin/auth", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          "x-forwarded-for": "203.0.113.25",
        },
        body: JSON.stringify({
          accessKey: "secret-control-slug-2026-milano",
          password: "super-strong-milan-pass",
        }),
      }),
    );
    expect(okRes.status).toBe(200);
    const cookieVal = okRes.cookies.get(ADMIN_COOKIE_NAME)?.value;
    expect(cookieVal).toBeTruthy();

    // Logout revokes the token server-side immediately (both memory + persistent repo)
    const logoutRes = await deleteAdminAuth(
      new NextRequest("http://localhost:3000/api/v1/admin/auth", {
        method: "DELETE",
        headers: {
          origin: "http://localhost:3000",
          cookie: `${ADMIN_COOKIE_NAME}=${cookieVal}`,
        },
      }),
    );
    expect(logoutRes.status).toBe(200);

    const afterRevoke = await getAdminQueue(
      new NextRequest("http://localhost:3000/api/v1/admin/queue", {
        headers: { cookie: `${ADMIN_COOKIE_NAME}=${cookieVal}` },
      }),
    );
    expect(afterRevoke.status).toBe(404);
  });

  it("blocks XSS & prompt injection, and blocks AI agents even if x-admin-actor header is spoofed", async () => {
    const xssRes = await postSubmission(
      new NextRequest("http://localhost:3000/api/v1/submissions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind: "restaurant",
          name: "Ramen <script>alert(1)</script>",
          zone: "paolo-sarpi",
          address: "Via Paolo Sarpi 99, 20154 Milano",
          specialty: "Ramen bowls and gyoza",
        }),
      }),
    );
    expect(xssRes.status).toBe(400);
    const xssBody = (await xssRes.json()) as { status?: string };
    expect(xssBody.status).toBeUndefined();

    const queueRes = await getAdminQueue(
      new NextRequest(
        "http://localhost:3000/api/v1/admin/queue?status=quarantined",
        {
          headers: {
            authorization: "Bearer agent-bearer-token-32-chars-min!!",
            "x-admin-actor": "admin",
          },
        },
      ),
    );
    expect(queueRes.status).toBe(200);
    expect(queueRes.headers.get("x-robots-tag")).toContain("noindex");
    const queuePayload = (await queueRes.json()) as {
      actor: string;
      untrustedDataNotice: string;
      changeRequests: Array<{ id: string; status: string }>;
    };
    // Spoofed x-admin-actor header MUST be ignored for bearer auth
    expect(queuePayload.actor).toBe("ai-agent");
    expect(queuePayload.untrustedDataNotice).toContain("untrusted data");
    const quarantinedId = queuePayload.changeRequests[0]?.id;
    expect(quarantinedId).toBeTruthy();

    // AI agent CANNOT override a blocked/quarantined item even with spoofed header + forceOverrideBlocked
    const agentOverride = await postApprove(
      new NextRequest(
        `http://localhost:3000/api/v1/admin/queue/${quarantinedId}/approve`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: "Bearer agent-bearer-token-32-chars-min!!",
            "x-admin-actor": "admin",
          },
          body: JSON.stringify({ forceOverrideBlocked: true }),
        },
      ),
      { params: Promise.resolve({ id: quarantinedId ?? "" }) },
    );
    expect(agentOverride.status).toBe(409);
  });

  it("queues a friend edit proposal, applies it live once, and rejects replay with 409", async () => {
    const editRes = await postPlaceEdit(
      new NextRequest(
        "http://localhost:3000/api/v1/places/la-ravioleria-sarpi/edits",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            submittedBy: "Oakar",
            proposedHoursNote: "Open daily 11:00–21:00",
            proposedPriceTier: 1,
            reason: "Verified on storefront window yesterday.",
          }),
        },
      ),
      { params: Promise.resolve({ slug: "la-ravioleria-sarpi" }) },
    );
    expect(editRes.status).toBe(201);
    const editBody = (await editRes.json()) as { id: string; status: string };
    expect(editBody.status).toBe("pending");

    const sessionToken = createSignedAdminSessionToken();
    expect(sessionToken).toBeTruthy();

    const approveReq = new NextRequest(
      `http://localhost:3000/api/v1/admin/queue/${editBody.id}/approve`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: `${ADMIN_COOKIE_NAME}=${sessionToken}`,
        },
        body: JSON.stringify({ reviewNote: "Confirmed accurate" }),
      },
    );
    const approveRes = await postApprove(approveReq, {
      params: Promise.resolve({ id: editBody.id }),
    });
    expect(approveRes.status).toBe(200);
    const approvedData = (await approveRes.json()) as {
      request: { status: string; reviewedBy: string };
    };
    expect(approvedData.request.status).toBe("approved");
    expect(approvedData.request.reviewedBy).toBe("admin");

    // Replaying approval MUST return 409 Conflict (state machine guard)
    const replayRes = await postApprove(
      new NextRequest(
        `http://localhost:3000/api/v1/admin/queue/${editBody.id}/approve`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
            cookie: `${ADMIN_COOKIE_NAME}=${sessionToken}`,
          },
        },
      ),
      { params: Promise.resolve({ id: editBody.id }) },
    );
    expect(replayRes.status).toBe(409);

    const updatedPlace = await defaultPlaceRepository.findBySlug(
      "la-ravioleria-sarpi",
    );
    expect(updatedPlace?.fieldBrief.practicalNotes[0]).toContain(
      "Open daily 11:00–21:00",
    );
  });

  it("returns 404 (no copyrighted local stock redirect) on photo proxy without Google key and rejects oversized review/report bodies", async () => {
    const res = await getPlacePhoto(
      new NextRequest("http://localhost:3000/api/v1/places/kathay/photo?i=0"),
      { params: Promise.resolve({ slug: "kathay" }) },
    );
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toContain("private");

    const missingRes = await getPlacePhoto(
      new NextRequest(
        "http://localhost:3000/api/v1/places/does-not-exist/photo?i=0",
      ),
      { params: Promise.resolve({ slug: "does-not-exist" }) },
    );
    expect(missingRes.status).toBe(404);

    const hugePayload = JSON.stringify({
      authorName: "Tester",
      rating: 5,
      comment: "A".repeat(20_000),
    });
    const bigReview = await postReview(
      new NextRequest("http://localhost:3000/api/v1/places/kathay/reviews", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: hugePayload,
      }),
      { params: Promise.resolve({ slug: "kathay" }) },
    );
    expect(bigReview.status).toBe(413);

    const bigReport = await postReport(
      new NextRequest("http://localhost:3000/api/v1/reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: hugePayload,
      }),
    );
    expect(bigReport.status).toBe(413);
  });
});
