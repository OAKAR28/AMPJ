#!/usr/bin/env node
/**
 * Initializes PostgreSQL tables (Neon / Supabase / local Postgres) and seeds
 * verified Asian Milan listings idempotently.
 *
 * Usage:
 *   DATABASE_URL=postgres://... node scripts/setup-db.mjs
 */

import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";

const DATABASE_URL = process.env.DATABASE_URL?.trim();
if (!DATABASE_URL) {
  console.error("Missing DATABASE_URL environment variable.");
  process.exit(1);
}

const PROJECT_ROOT = path.resolve(import.meta.dirname, "..");
const SNAPSHOT_PATH = path.join(
  PROJECT_ROOT,
  "src/infrastructure/data/milanOsmSnapshot.json",
);

const TABLES_SQL = `
CREATE TABLE IF NOT EXISTS places (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  native_name TEXT,
  zone TEXT NOT NULL,
  nearest_metro JSONB NOT NULL,
  address TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  price_tier INTEGER NOT NULL,
  thumbnail_url TEXT,
  short_preview TEXT NOT NULL,
  field_brief JSONB NOT NULL,
  external_links JSONB NOT NULL,
  opening_hours JSONB NOT NULL,
  hours_source TEXT,
  photo_source TEXT,
  google_place_id TEXT,
  google_maps_uri TEXT,
  google_rating DOUBLE PRECISION,
  google_review_count INTEGER,
  business_status TEXT,
  cached_photos JSONB,
  cached_reviews JSONB,
  google_synced_at TIMESTAMPTZ,
  cuisines JSONB,
  dining_style TEXT,
  dietary_tags JSONB,
  scale TEXT,
  regions_stocked JSONB,
  stock_tags JSONB,
  last_verified TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS places_kind_idx ON places (kind);
CREATE INDEX IF NOT EXISTS places_zone_idx ON places (zone);
CREATE INDEX IF NOT EXISTS places_version_idx ON places (version);
CREATE INDEX IF NOT EXISTS places_google_id_idx ON places (google_place_id);

CREATE TABLE IF NOT EXISTS change_requests (
  id TEXT PRIMARY KEY,
  request_type TEXT NOT NULL,
  target_place_id TEXT,
  target_place_slug TEXT,
  target_place_name TEXT NOT NULL,
  submitted_by TEXT NOT NULL,
  payload JSONB NOT NULL,
  diff JSONB NOT NULL,
  security_scan JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  reviewed_by TEXT,
  review_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS change_requests_status_idx ON change_requests (status);
CREATE INDEX IF NOT EXISTS change_requests_created_idx ON change_requests (created_at);

CREATE TABLE IF NOT EXISTS issue_reports (
  id TEXT PRIMARY KEY,
  place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  note TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS issue_reports_place_id_idx ON issue_reports (place_id);
CREATE INDEX IF NOT EXISTS issue_reports_status_idx ON issue_reports (status);

CREATE TABLE IF NOT EXISTS place_reviews (
  id TEXT PRIMARY KEY,
  place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  rating INTEGER NOT NULL,
  dish_ordered TEXT,
  comment TEXT NOT NULL,
  menu_photo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS place_reviews_place_id_idx ON place_reviews (place_id);
CREATE INDEX IF NOT EXISTS place_reviews_created_at_idx ON place_reviews (created_at);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target_id TEXT,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS admin_audit_logs_created_idx ON admin_audit_logs (created_at);

CREATE TABLE IF NOT EXISTS admin_revoked_sessions (
  jti TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS admin_revoked_expires_idx ON admin_revoked_sessions (expires_at);
`;

async function main() {
  const sql = postgres(DATABASE_URL, { max: 2, prepare: false });
  try {
    const statements = TABLES_SQL.split(";")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const stmt of statements) {
      await sql.unsafe(stmt);
    }

    const snapshot = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf8"));
    let seeded = 0;
    for (const p of snapshot.places) {
      await sql`
        INSERT INTO places (
          id, slug, kind, name, native_name, zone, nearest_metro, address,
          lat, lng, price_tier, thumbnail_url, short_preview, field_brief,
          external_links, opening_hours, hours_source, photo_source,
          google_place_id, google_maps_uri, google_rating, google_review_count,
          business_status, cuisines, dining_style, dietary_tags,
          scale, regions_stocked, stock_tags, last_verified, version
        ) VALUES (
          ${p.id}, ${p.slug}, ${p.kind}, ${p.name}, ${p.nativeName ?? null},
          ${p.zone}, ${sql.json(p.nearestMetro)}, ${p.address},
          ${p.coordinates.lat}, ${p.coordinates.lng}, ${p.priceTier},
          ${p.thumbnailUrl ?? null}, ${p.shortPreview}, ${sql.json(p.fieldBrief)},
          ${sql.json(p.externalLinks ?? {})}, ${sql.json(p.openingHours)},
          ${p.hoursSource ?? null}, ${p.photoSource ?? null},
          ${p.googlePlaceId ?? null}, ${p.googleMapsUri ?? null},
          ${p.googleRating ?? null}, ${p.googleReviewCount ?? null},
          ${p.businessStatus ?? "OPERATIONAL"},
          ${p.kind === "restaurant" ? sql.json(p.cuisines) : null},
          ${p.kind === "restaurant" ? p.diningStyle : null},
          ${p.kind === "restaurant" ? sql.json(p.dietaryTags ?? []) : null},
          ${p.kind === "market" ? p.scale : null},
          ${p.kind === "market" ? sql.json(p.regionsStocked) : null},
          ${p.kind === "market" ? sql.json(p.stockTags ?? []) : null},
          ${p.lastVerified}, ${p.version ?? 1}
        )
        ON CONFLICT (id) DO NOTHING
      `;
      seeded += 1;
    }

    // Remove any legacy local stock image paths for clean SVG fallback
    await sql`
      UPDATE places
      SET thumbnail_url = NULL, photo_source = NULL, updated_at = NOW()
      WHERE thumbnail_url LIKE '/images/places/%'
    `;

    const [{ count }] = await sql`SELECT count(*)::int AS count FROM places WHERE deleted_at IS NULL`;
    console.log(JSON.stringify({ status: "ok", attemptedSeed: seeded, activePlaces: count }));
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
