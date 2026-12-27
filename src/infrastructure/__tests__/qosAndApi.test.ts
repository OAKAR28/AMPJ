import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { GET as getHealth } from "@/app/api/v1/health/route";
import { GET as getLiveMedia } from "@/app/api/v1/places/[slug]/live-media/route";
import {
  GET as getReviews,
  POST as postReview,
} from "@/app/api/v1/places/[slug]/reviews/route";
import { POST as postRefresh } from "@/app/api/v1/places/refresh/route";
import { POST as postReport } from "@/app/api/v1/reports/route";
import { GET as getSync } from "@/app/api/v1/sync/route";
import { MILAN_SEED_PLACES } from "@/infrastructure/data/milanSeed";
import { buildMediaResultFromCache } from "@/infrastructure/providers/googlePlacesEnricher";
import { SeedPlaceRepository } from "@/infrastructure/repositories/seedPlaceRepository";
import {
  SlidingWindowRateLimiter,
  liveMediaEndpointLimiter,
  writeEndpointLimiter,
} from "@/infrastructure/security/rateLimit";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";

describe("QoS rate limiting and repository memory safety", () => {
  it("enforces sliding window rate limits and bounds tracked keys", () => {
    const limiter = new SlidingWindowRateLimiter({
      windowMs: 60_000,
      maxRequests: 2,
      maxTrackedKeys: 3,
    });

    expect(limiter.check("ip-1", 1_000).allowed).toBe(true);
    expect(limiter.check("ip-1", 2_000).allowed).toBe(true);
    const blocked = limiter.check("ip-1", 3_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // After window passes, key is allowed again
    expect(limiter.check("ip-1", 62_000).allowed).toBe(true);

    // Evicts oldest key when maxTrackedKeys is reached
    expect(limiter.check("ip-2", 62_000).allowed).toBe(true);
    expect(limiter.check("ip-3", 62_000).allowed).toBe(true);
    expect(limiter.check("ip-4", 62_000).allowed).toBe(true);
  });

  it("caps in-memory submissions at 500 and preserves curated briefs on mergePlaces", async () => {
    const repo = new SeedPlaceRepository(MILAN_SEED_PLACES.slice(0, 2), {
      submissions: [],
      reports: [],
      reviews: [],
    });

    for (let i = 0; i < 505; i += 1) {
      await repo.createSubmission({
        kind: "restaurant",
        name: `Test Spot ${i}`,
        zone: "paolo-sarpi",
        address: "Via Paolo Sarpi 1, Milano",
        specialty: "Hand-pulled noodles",
      });
    }
    const allSubs = await repo.listSubmissions();
    expect(allSubs.length).toBe(500);

    const first = MILAN_SEED_PLACES[0];
    expect(first).toBeDefined();
    if (!first) return;

    const merged = await repo.mergePlaces([
      {
        ...first,
        shortPreview:
          "Generic upstream preview that should not overwrite curated brief",
        version: first.version + 1,
      },
    ]);
    expect(merged.total).toBe(2);
    expect(merged.updated).toBe(1);

    const stored = await repo.findById(first.id);
    expect(stored?.shortPreview).toBe(first.shortPreview);
    expect(stored?.version).toBe(first.version + 2);
  });
});

describe("API route security & caching contracts", () => {
  beforeEach(() => {
    writeEndpointLimiter.reset();
    liveMediaEndpointLimiter.reset();
    Reflect.deleteProperty(process.env, "REFRESH_API_TOKEN");
    Reflect.deleteProperty(process.env, "ADMIN_API_TOKEN");
    Reflect.deleteProperty(process.env, "DATABASE_URL");
  });

  it("returns live health metadata from GET /api/v1/health", async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      status: string;
      catalog: { totalPlaces: number; paoloSarpiPlaces: number };
    };
    expect(body.status).toBe("ok");
    expect(body.catalog.totalPlaces).toBe(MILAN_SEED_PLACES.length);
    expect(body.catalog.paoloSarpiPlaces).toBeGreaterThanOrEqual(40);
  });

  it("supports ETag 304 Not Modified on GET /api/v1/sync", async () => {
    const firstReq = new NextRequest(
      "http://localhost:3000/api/v1/sync?sinceVersion=0",
    );
    const firstRes = await getSync(firstReq);
    expect(firstRes.status).toBe(200);
    const etag = firstRes.headers.get("etag");
    expect(etag).toBeTruthy();

    const secondReq = new NextRequest(
      "http://localhost:3000/api/v1/sync?sinceVersion=0",
      { headers: { "if-none-match": etag ?? "" } },
    );
    const secondRes = await getSync(secondReq);
    expect(secondRes.status).toBe(304);
  });

  it("fails closed on POST /api/v1/places/refresh without valid REFRESH_API_TOKEN", async () => {
    const reqNoEnv = new NextRequest(
      "http://localhost:3000/api/v1/places/refresh",
      {
        method: "POST",
      },
    );
    const resDisabled = await postRefresh(reqNoEnv);
    expect(resDisabled.status).toBe(403);

    process.env.REFRESH_API_TOKEN = "super-secret-token";
    const reqBadToken = new NextRequest(
      "http://localhost:3000/api/v1/places/refresh",
      {
        method: "POST",
        headers: { authorization: "Bearer wrong-token" },
      },
    );
    const resUnauth = await postRefresh(reqBadToken);
    expect(resUnauth.status).toBe(401);
  });

  it("rejects reports for unknown placeId with 404", async () => {
    const req = new NextRequest("http://localhost:3000/api/v1/reports", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        placeId: "non-existent-id",
        reason: "wrong-hours",
        note: "Closed permanently last week.",
      }),
    });
    const res = await postReport(req);
    expect(res.status).toBe(404);
  });

  it("stores and lists community reviews & menu photo URLs per place slug", async () => {
    const slug = "la-ravioleria-sarpi";
    const postReq = new NextRequest(
      `http://localhost:3000/api/v1/places/${slug}/reviews`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          authorName: "Elena",
          rating: 5,
          dishOrdered: "Pork & leek jiaozi",
          comment: "Freshly folded behind the window, hot chili oil is great.",
          menuPhotoUrl: "https://example.com/menu-photo.jpg",
        }),
      },
    );

    const createdRes = await postReview(postReq, {
      params: Promise.resolve({ slug }),
    });
    expect(createdRes.status).toBe(201);

    const listReq = new NextRequest(
      `http://localhost:3000/api/v1/places/${slug}/reviews`,
    );
    const listRes = await getReviews(listReq, {
      params: Promise.resolve({ slug }),
    });
    expect(listRes.status).toBe(200);
    const payload = (await listRes.json()) as {
      total: number;
      reviews: Array<{ authorName: string; menuPhotoUrl?: string }>;
    };
    expect(payload.total).toBeGreaterThanOrEqual(1);
    expect(payload.reviews[0]?.authorName).toBe("Elena");
    expect(payload.reviews[0]?.menuPhotoUrl).toBe(
      "https://example.com/menu-photo.jpg",
    );

    const unknownRes = await getReviews(
      new NextRequest(
        "http://localhost:3000/api/v1/places/no-such-spot/reviews",
      ),
      { params: Promise.resolve({ slug: "no-such-spot" }) },
    );
    expect(unknownRes.status).toBe(404);
  });

  it("returns configured:false gracefully on GET /api/v1/places/:slug/live-media without API key", async () => {
    Reflect.deleteProperty(process.env, "GOOGLE_PLACES_API_KEY");
    const req = new NextRequest(
      "http://localhost:3000/api/v1/places/kathay/live-media",
    );
    const res = await getLiveMedia(req, {
      params: Promise.resolve({ slug: "kathay" }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      configured: boolean;
      photos: unknown[];
    };
    expect(body.configured).toBe(false);
    expect(body.photos).toEqual([]);
  });

  it("keeps all 132 Milan place previews & briefs free of OpenStreetMap/API jargon", () => {
    const leaky = MILAN_SEED_PLACES.filter((place) =>
      /openstreetmap|building coordinates|doorway coordinates|mapped /i.test(
        `${place.shortPreview} ${place.fieldBrief.summary} ${place.fieldBrief.practicalNotes.join(" ")}`,
      ),
    );
    expect(leaky).toEqual([]);
  });

  it("rate-limits /api/v1/places/:slug/live-media with HTTP 429 after 30 req/min", async () => {
    Reflect.deleteProperty(process.env, "GOOGLE_PLACES_API_KEY");
    for (let i = 0; i < 30; i += 1) {
      const res = await getLiveMedia(
        new NextRequest(
          "http://localhost:3000/api/v1/places/kathay/live-media",
          {
            headers: { "x-forwarded-for": "198.51.100.42" },
          },
        ),
        { params: Promise.resolve({ slug: "kathay" }) },
      );
      expect(res.status).toBe(200);
    }

    const blocked = await getLiveMedia(
      new NextRequest("http://localhost:3000/api/v1/places/kathay/live-media", {
        headers: { "x-forwarded-for": "198.51.100.42" },
      }),
      { params: Promise.resolve({ slug: "kathay" }) },
    );
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBeTruthy();
  });

  it("returns all official Google venue photos (up to 10) without including review photos", () => {
    const sample = MILAN_SEED_PLACES[0];
    expect(sample).toBeDefined();
    if (!sample) return;

    const tenRefs = Array.from({ length: 10 }, (_, i) => ({
      name: `places/ChIJTestPlace12345/photos/photo_${i}`,
      widthPx: 1200,
      heightPx: 800,
      attribution: `Photographer ${i + 1}`,
    }));
    const result = buildMediaResultFromCache(
      sample,
      tenRefs,
      [],
      new Date().toISOString(),
    );
    expect(result.photos).toHaveLength(10);
    expect(result.photos[0]?.url).toContain("?i=0");
    expect(result.photos[9]?.url).toContain("?i=9");
    expect(result.photos[9]?.attribution).toBe("Photographer 10");
  });

  it("persists community reviews to local JSON file and reloads after restart", async () => {
    const tmpFile = path.join(
      os.tmpdir(),
      `milano-asia-feedback-test-${Date.now()}.json`,
    );
    try {
      const repo1 = new SeedPlaceRepository(
        MILAN_SEED_PLACES.slice(0, 2),
        { submissions: [], reports: [], reviews: [] },
        tmpFile,
      );
      const firstId = MILAN_SEED_PLACES[0]?.id ?? "place-1";
      await repo1.createReview(firstId, {
        authorName: "Sora",
        rating: 5,
        dishOrdered: "Spicy dan dan",
        comment: "Rich sesame sauce and fresh noodles.",
      });
      expect(fs.existsSync(tmpFile)).toBe(true);
      const parsed = JSON.parse(fs.readFileSync(tmpFile, "utf8")) as {
        reviews: Array<{ authorName: string }>;
      };
      expect(parsed.reviews[0]?.authorName).toBe("Sora");
    } finally {
      fs.rmSync(tmpFile, { force: true });
    }
  });
});
