import type {
  BusinessStatus,
  ChangeRequestActor,
  ChangeRequestDiffItem,
  ChangeRequestStatus,
  ChangeRequestType,
  Cuisine,
  DietaryTag,
  DiningStyle,
  ExternalLinks,
  FieldBrief,
  HoursSource,
  IssueReason,
  MarketScale,
  NearestMetro,
  OpeningHours,
  PhotoSource,
  RegionStocked,
  SecurityScanResult,
  StockTag,
} from "@/domain/entities/place.schema";
import {
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export interface CachedGooglePhotoRef {
  name: string;
  widthPx: number;
  heightPx: number;
  attribution: string | null;
}

export interface CachedGoogleReview {
  authorName: string;
  rating: number;
  relativeTime: string;
  text: string;
}

export const placesTable = pgTable(
  "places",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    kind: text("kind").$type<"restaurant" | "market">().notNull(),
    name: text("name").notNull(),
    nativeName: text("native_name"),
    zone: text("zone").notNull(),
    nearestMetro: jsonb("nearest_metro").$type<NearestMetro>().notNull(),
    address: text("address").notNull(),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    priceTier: integer("price_tier").notNull(),
    thumbnailUrl: text("thumbnail_url"),
    shortPreview: text("short_preview").notNull(),
    fieldBrief: jsonb("field_brief").$type<FieldBrief>().notNull(),
    externalLinks: jsonb("external_links").$type<ExternalLinks>().notNull(),
    openingHours: jsonb("opening_hours").$type<OpeningHours>().notNull(),
    hoursSource: text("hours_source").$type<HoursSource>(),
    photoSource: text("photo_source").$type<PhotoSource>(),
    googlePlaceId: text("google_place_id"),
    googleMapsUri: text("google_maps_uri"),
    googleRating: doublePrecision("google_rating"),
    googleReviewCount: integer("google_review_count"),
    businessStatus: text("business_status").$type<BusinessStatus>(),
    cachedPhotos: jsonb("cached_photos").$type<CachedGooglePhotoRef[]>(),
    cachedReviews: jsonb("cached_reviews").$type<CachedGoogleReview[]>(),
    googleSyncedAt: timestamp("google_synced_at", { withTimezone: true }),
    // Restaurant-specific columns
    cuisines: jsonb("cuisines").$type<Cuisine[]>(),
    diningStyle: text("dining_style").$type<DiningStyle>(),
    dietaryTags: jsonb("dietary_tags").$type<DietaryTag[]>(),
    // Market-specific columns
    scale: text("scale").$type<MarketScale>(),
    regionsStocked: jsonb("regions_stocked").$type<RegionStocked[]>(),
    stockTags: jsonb("stock_tags").$type<StockTag[]>(),
    lastVerified: text("last_verified").notNull(),
    version: integer("version").notNull().default(1),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("places_kind_idx").on(table.kind),
    index("places_zone_idx").on(table.zone),
    index("places_version_idx").on(table.version),
    index("places_google_id_idx").on(table.googlePlaceId),
  ],
);

export const changeRequestsTable = pgTable(
  "change_requests",
  {
    id: text("id").primaryKey(),
    requestType: text("request_type").$type<ChangeRequestType>().notNull(),
    targetPlaceId: text("target_place_id"),
    targetPlaceSlug: text("target_place_slug"),
    targetPlaceName: text("target_place_name").notNull(),
    submittedBy: text("submitted_by").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    diff: jsonb("diff").$type<ChangeRequestDiffItem[]>().notNull(),
    securityScan: jsonb("security_scan").$type<SecurityScanResult>().notNull(),
    status: text("status")
      .$type<ChangeRequestStatus>()
      .notNull()
      .default("pending"),
    reviewedBy: text("reviewed_by").$type<ChangeRequestActor | null>(),
    reviewNote: text("review_note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (table) => [
    index("change_requests_status_idx").on(table.status),
    index("change_requests_created_idx").on(table.createdAt),
  ],
);

export const issueReportsTable = pgTable(
  "issue_reports",
  {
    id: text("id").primaryKey(),
    placeId: text("place_id")
      .notNull()
      .references(() => placesTable.id, { onDelete: "cascade" }),
    reason: text("reason").$type<IssueReason>().notNull(),
    note: text("note").notNull(),
    status: text("status")
      .$type<"open" | "resolved">()
      .notNull()
      .default("open"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("issue_reports_place_id_idx").on(table.placeId),
    index("issue_reports_status_idx").on(table.status),
  ],
);

export const placeReviewsTable = pgTable(
  "place_reviews",
  {
    id: text("id").primaryKey(),
    placeId: text("place_id")
      .notNull()
      .references(() => placesTable.id, { onDelete: "cascade" }),
    authorName: text("author_name").notNull(),
    rating: integer("rating").notNull(),
    dishOrdered: text("dish_ordered"),
    comment: text("comment").notNull(),
    menuPhotoUrl: text("menu_photo_url"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("place_reviews_place_id_idx").on(table.placeId),
    index("place_reviews_created_at_idx").on(table.createdAt),
  ],
);

export const adminAuditLogsTable = pgTable(
  "admin_audit_logs",
  {
    id: text("id").primaryKey(),
    actor: text("actor").$type<ChangeRequestActor>().notNull(),
    action: text("action").notNull(),
    targetId: text("target_id"),
    summary: text("summary").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("admin_audit_logs_created_idx").on(table.createdAt)],
);

export const adminRevokedSessionsTable = pgTable(
  "admin_revoked_sessions",
  {
    jti: text("jti").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("admin_revoked_expires_idx").on(table.expiresAt)],
);

/**
 * Idempotent DDL so a brand-new Neon or Supabase Postgres database works
 * immediately with zero PostGIS extensions required.
 */
export const BOOTSTRAP_TABLES_SQL = `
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
