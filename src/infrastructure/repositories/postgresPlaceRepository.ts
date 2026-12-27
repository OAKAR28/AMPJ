import { randomUUID } from "node:crypto";
import {
  type AdminAuditEntry,
  type ChangeRequest,
  type ChangeRequestActor,
  type ChangeRequestDiffItem,
  type ChangeRequestStatus,
  type IssueReport,
  type IssueReportInput,
  type Place,
  type PlaceEditProposalInput,
  type PlaceReview,
  type PlaceReviewInput,
  PlaceSchema,
  type PlaceSubmission,
  type PlaceSubmissionInput,
  type SecurityScanResult,
  type SyncDelta,
} from "@/domain/entities/place.schema";
import type {
  CreateChangeRequestParams,
  ReviewDecisionResult,
} from "@/domain/ports/placeRepository";
import { MILAN_SEED_PLACES } from "@/infrastructure/data/milanSeed";
import {
  BOOTSTRAP_TABLES_SQL,
  adminAuditLogsTable,
  adminRevokedSessionsTable,
  changeRequestsTable,
  issueReportsTable,
  placeReviewsTable,
  placesTable,
} from "@/infrastructure/db/drizzleSchema";
import type { LivePlaceMediaResult } from "@/infrastructure/providers/googlePlacesEnricher";
import {
  and,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  sql,
} from "drizzle-orm";
import { type PostgresJsDatabase, drizzle } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import {
  applyApprovedEditToPlace,
  applyGoogleEnrichmentToPlace,
  buildPlaceFromApprovedSubmission,
} from "./placeApproval";
import type {
  GooglePlaceCacheRecord,
  IAppRepository,
} from "./seedPlaceRepository";

type PlaceRow = typeof placesTable.$inferSelect;
type PlaceInsert = typeof placesTable.$inferInsert;

function rowToPlace(row: PlaceRow): Place | null {
  const base = {
    id: row.id,
    slug: row.slug,
    name: row.name,
    nativeName: row.nativeName ?? undefined,
    zone: row.zone,
    nearestMetro: row.nearestMetro,
    address: row.address,
    coordinates: { lat: row.lat, lng: row.lng },
    priceTier: row.priceTier,
    thumbnailUrl: row.thumbnailUrl,
    shortPreview: row.shortPreview,
    fieldBrief: row.fieldBrief,
    externalLinks: row.externalLinks,
    openingHours: row.openingHours,
    hoursSource: row.hoursSource ?? undefined,
    photoSource: row.photoSource ?? undefined,
    googlePlaceId: row.googlePlaceId ?? undefined,
    googleMapsUri: row.googleMapsUri ?? undefined,
    googleRating: row.googleRating ?? undefined,
    googleReviewCount: row.googleReviewCount ?? undefined,
    businessStatus: row.businessStatus ?? undefined,
    lastVerified: row.lastVerified,
    version: row.version,
  };

  const candidate =
    row.kind === "market"
      ? {
          ...base,
          kind: "market" as const,
          scale: row.scale ?? "mini-market",
          regionsStocked: row.regionsStocked ?? ["pan-asian"],
          stockTags: row.stockTags ?? [],
        }
      : {
          ...base,
          kind: "restaurant" as const,
          cuisines: row.cuisines ?? ["chinese"],
          diningStyle: row.diningStyle ?? "authentic",
          dietaryTags: row.dietaryTags ?? [],
        };

  const parsed = PlaceSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

function placeToInsert(place: Place): PlaceInsert {
  return {
    id: place.id,
    slug: place.slug,
    kind: place.kind,
    name: place.name,
    nativeName: place.nativeName ?? null,
    zone: place.zone,
    nearestMetro: place.nearestMetro,
    address: place.address,
    lat: place.coordinates.lat,
    lng: place.coordinates.lng,
    priceTier: place.priceTier,
    thumbnailUrl: place.thumbnailUrl,
    shortPreview: place.shortPreview,
    fieldBrief: place.fieldBrief,
    externalLinks: place.externalLinks,
    openingHours: place.openingHours,
    hoursSource: place.hoursSource ?? null,
    photoSource: place.photoSource ?? null,
    googlePlaceId: place.googlePlaceId ?? null,
    googleMapsUri: place.googleMapsUri ?? null,
    googleRating: place.googleRating ?? null,
    googleReviewCount: place.googleReviewCount ?? null,
    businessStatus: place.businessStatus ?? null,
    cuisines: place.kind === "restaurant" ? place.cuisines : null,
    diningStyle: place.kind === "restaurant" ? place.diningStyle : null,
    dietaryTags: place.kind === "restaurant" ? place.dietaryTags : null,
    scale: place.kind === "market" ? place.scale : null,
    regionsStocked: place.kind === "market" ? place.regionsStocked : null,
    stockTags: place.kind === "market" ? place.stockTags : null,
    lastVerified: place.lastVerified,
    version: place.version,
    updatedAt: new Date(),
  };
}

export class PostgresPlaceRepository implements IAppRepository {
  private readonly client: Sql;
  private readonly db: PostgresJsDatabase;
  private initPromise: Promise<void> | null = null;
  private lastRefreshedAt: string | null = null;
  private placesCache: { places: Place[]; expiresAt: number } | null = null;
  private static readonly PLACES_CACHE_TTL_MS = 15_000;

  private invalidatePlacesCache(): void {
    this.placesCache = null;
  }

  constructor(databaseUrl: string) {
    this.client = postgres(databaseUrl, {
      max: 5,
      idle_timeout: 20,
      connect_timeout: 10,
      prepare: false,
    });
    this.db = drizzle(this.client);
  }

  public getStorageMode(): "postgres" | "local" {
    return "postgres";
  }

  public getLastRefreshedAt(): string | null {
    return this.lastRefreshedAt;
  }

  public async ensureInitialized(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.bootstrapAndSeed().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    return this.initPromise;
  }

  private async bootstrapAndSeed(): Promise<void> {
    const statements = BOOTSTRAP_TABLES_SQL.split(";")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    for (const stmt of statements) {
      await this.client.unsafe(stmt);
    }

    const existing = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(placesTable);
    const total = existing[0]?.count ?? 0;

    if (total === 0 && MILAN_SEED_PLACES.length > 0) {
      const rows = MILAN_SEED_PLACES.map(placeToInsert);
      await this.db.insert(placesTable).values(rows).onConflictDoNothing();
    }
  }

  public async findAll(): Promise<Place[]> {
    await this.ensureInitialized();
    const now = Date.now();
    if (this.placesCache && this.placesCache.expiresAt > now) {
      return this.placesCache.places;
    }
    const rows = await this.db
      .select()
      .from(placesTable)
      .where(isNull(placesTable.deletedAt));
    const parsed = rows
      .map(rowToPlace)
      .filter((item): item is Place => item !== null);
    this.placesCache = {
      places: parsed,
      expiresAt: now + PostgresPlaceRepository.PLACES_CACHE_TTL_MS,
    };
    return parsed;
  }

  public async findBySlug(slug: string): Promise<Place | null> {
    await this.ensureInitialized();
    const now = Date.now();
    if (this.placesCache && this.placesCache.expiresAt > now) {
      const hit = this.placesCache.places.find((p) => p.slug === slug);
      if (hit) {
        return hit;
      }
    }
    const rows = await this.db
      .select()
      .from(placesTable)
      .where(and(eq(placesTable.slug, slug), isNull(placesTable.deletedAt)))
      .limit(1);
    const row = rows[0];
    return row ? rowToPlace(row) : null;
  }

  public async findById(id: string): Promise<Place | null> {
    await this.ensureInitialized();
    const rows = await this.db
      .select()
      .from(placesTable)
      .where(and(eq(placesTable.id, id), isNull(placesTable.deletedAt)))
      .limit(1);
    const row = rows[0];
    return row ? rowToPlace(row) : null;
  }

  public async getDeltaSince(sinceVersion: number): Promise<SyncDelta> {
    await this.ensureInitialized();
    const [updatedRows, deletedRows, maxRow] = await Promise.all([
      this.db
        .select()
        .from(placesTable)
        .where(
          and(
            gt(placesTable.version, sinceVersion),
            isNull(placesTable.deletedAt),
          ),
        ),
      this.db
        .select({ id: placesTable.id })
        .from(placesTable)
        .where(isNotNull(placesTable.deletedAt)),
      this.db
        .select({ maxVersion: sql<number>`coalesce(max(version), 0)::int` })
        .from(placesTable),
    ]);

    return {
      version: maxRow[0]?.maxVersion ?? 0,
      updated: updatedRows
        .map(rowToPlace)
        .filter((p): p is Place => p !== null),
      deletedIds: deletedRows.map((r) => r.id),
    };
  }

  public async mergePlaces(incoming: readonly Place[]): Promise<{
    total: number;
    added: number;
    updated: number;
  }> {
    await this.ensureInitialized();
    const existingRows = await this.db.select().from(placesTable);
    const byId = new Map<string, PlaceRow>(existingRows.map((r) => [r.id, r]));
    const bySlug = new Set<string>(existingRows.map((r) => r.slug));

    let added = 0;
    let updated = 0;

    for (const next of incoming) {
      const prev = byId.get(next.id);
      if (prev) {
        if (prev.deletedAt) continue;
        const keepHours =
          prev.hoursSource === "google" || prev.hoursSource === "community";
        const keepPhoto =
          prev.photoSource === "google" || prev.photoSource === "community";
        const merged: Place = {
          ...next,
          fieldBrief: prev.fieldBrief,
          shortPreview: prev.shortPreview,
          nativeName: prev.nativeName ?? next.nativeName,
          externalLinks: { ...next.externalLinks, ...prev.externalLinks },
          openingHours: keepHours ? prev.openingHours : next.openingHours,
          hoursSource: keepHours
            ? (prev.hoursSource ?? undefined)
            : next.hoursSource,
          thumbnailUrl: keepPhoto ? prev.thumbnailUrl : next.thumbnailUrl,
          photoSource: keepPhoto
            ? (prev.photoSource ?? undefined)
            : next.photoSource,
          googlePlaceId: prev.googlePlaceId ?? next.googlePlaceId,
          googleMapsUri: prev.googleMapsUri ?? next.googleMapsUri,
          googleRating: prev.googleRating ?? next.googleRating,
          googleReviewCount: prev.googleReviewCount ?? next.googleReviewCount,
          businessStatus: prev.businessStatus ?? next.businessStatus,
          version: Math.max(prev.version, next.version) + 1,
        };
        await this.db
          .update(placesTable)
          .set(placeToInsert(merged))
          .where(eq(placesTable.id, next.id));
        updated += 1;
      } else if (!bySlug.has(next.slug)) {
        await this.db
          .insert(placesTable)
          .values(placeToInsert(next))
          .onConflictDoNothing();
        bySlug.add(next.slug);
        added += 1;
      }
    }

    const active = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(placesTable)
      .where(isNull(placesTable.deletedAt));
    this.lastRefreshedAt = new Date().toISOString();
    this.invalidatePlacesCache();

    return { total: active[0]?.count ?? 0, added, updated };
  }

  public async getGoogleCache(
    placeId: string,
  ): Promise<GooglePlaceCacheRecord | null> {
    await this.ensureInitialized();
    const rows = await this.db
      .select({
        cachedPhotos: placesTable.cachedPhotos,
        cachedReviews: placesTable.cachedReviews,
        googleSyncedAt: placesTable.googleSyncedAt,
      })
      .from(placesTable)
      .where(eq(placesTable.id, placeId))
      .limit(1);
    const row = rows[0];
    if (!row?.googleSyncedAt) {
      return null;
    }
    return {
      photos: row.cachedPhotos ?? [],
      reviews: row.cachedReviews ?? [],
      syncedAt: row.googleSyncedAt.toISOString(),
    };
  }

  public async saveGoogleEnrichment(
    placeId: string,
    enrichment: LivePlaceMediaResult,
  ): Promise<{ place: Place | null; removedPermanentlyClosed: boolean }> {
    await this.ensureInitialized();
    const existing = await this.findById(placeId);
    if (!existing) {
      return { place: null, removedPermanentlyClosed: false };
    }

    const { updated, isPermanentlyClosed } = applyGoogleEnrichmentToPlace(
      existing,
      enrichment,
    );

    if (isPermanentlyClosed) {
      await this.db
        .update(placesTable)
        .set({
          businessStatus: "CLOSED_PERMANENTLY",
          deletedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(placesTable.id, placeId));
      this.invalidatePlacesCache();
      return { place: null, removedPermanentlyClosed: true };
    }

    await this.db
      .update(placesTable)
      .set({
        ...placeToInsert(updated),
        cachedPhotos: enrichment.photoRefs,
        cachedReviews: enrichment.reviews,
        googleSyncedAt: new Date(enrichment.syncedAt ?? Date.now()),
      })
      .where(eq(placesTable.id, placeId));

    this.lastRefreshedAt = new Date().toISOString();
    this.invalidatePlacesCache();
    return { place: updated, removedPermanentlyClosed: false };
  }

  public async createSubmission(
    input: PlaceSubmissionInput,
    scan?: SecurityScanResult,
  ): Promise<PlaceSubmission> {
    await this.ensureInitialized();
    const effectiveScan: SecurityScanResult = scan ?? {
      verdict: "clean",
      riskScore: 0,
      flags: [],
    };
    const createdReq = await this.createChangeRequest({
      requestType: "add",
      targetPlaceId: null,
      targetPlaceSlug: null,
      targetPlaceName: input.name,
      submittedBy: input.submitterName?.trim() || "Friend submission",
      payload: { ...input },
      diff: [
        { field: "kind", before: null, after: input.kind },
        { field: "name", before: null, after: input.name },
        { field: "address", before: null, after: input.address },
        { field: "zone", before: null, after: input.zone },
        { field: "specialty", before: null, after: input.specialty },
      ],
      securityScan: effectiveScan,
      status: effectiveScan.verdict === "blocked" ? "quarantined" : "pending",
    });

    return {
      ...input,
      id: createdReq.id,
      createdAt: createdReq.createdAt,
      status: "pending_review",
    };
  }

  public async listSubmissions(): Promise<PlaceSubmission[]> {
    const adds = await this.listChangeRequests();
    return adds
      .filter((r) => r.requestType === "add")
      .map((r) => ({
        id: r.id,
        kind: (r.payload.kind === "market" ? "market" : "restaurant") as
          | "restaurant"
          | "market",
        name: String(r.payload.name ?? r.targetPlaceName),
        zone: String(r.payload.zone ?? "other") as PlaceSubmission["zone"],
        address: String(r.payload.address ?? ""),
        specialty: String(r.payload.specialty ?? ""),
        createdAt: r.createdAt,
        status:
          r.status === "approved"
            ? "approved"
            : r.status === "rejected"
              ? "rejected"
              : "pending_review",
      }));
  }

  public async createReport(input: IssueReportInput): Promise<IssueReport> {
    await this.ensureInitialized();
    const id = `rep_${randomUUID().slice(0, 8)}`;
    const now = new Date();
    await this.db.insert(issueReportsTable).values({
      id,
      placeId: input.placeId,
      reason: input.reason,
      note: input.note,
      status: "open",
      createdAt: now,
    });
    return {
      ...input,
      id,
      createdAt: now.toISOString(),
      status: "open",
    };
  }

  public async listReports(): Promise<IssueReport[]> {
    await this.ensureInitialized();
    const rows = await this.db
      .select()
      .from(issueReportsTable)
      .orderBy(desc(issueReportsTable.createdAt))
      .limit(200);
    return rows.map((row) => ({
      id: row.id,
      placeId: row.placeId,
      reason: row.reason,
      note: row.note,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  public async resolveReport(id: string): Promise<IssueReport | null> {
    await this.ensureInitialized();
    const rows = await this.db
      .update(issueReportsTable)
      .set({ status: "resolved" })
      .where(eq(issueReportsTable.id, id))
      .returning();
    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      placeId: row.placeId,
      reason: row.reason,
      note: row.note,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    };
  }

  public async createReview(
    placeId: string,
    input: PlaceReviewInput,
  ): Promise<PlaceReview> {
    await this.ensureInitialized();
    const id = `rev_${randomUUID().slice(0, 8)}`;
    const now = new Date();
    await this.db.insert(placeReviewsTable).values({
      id,
      placeId,
      authorName: input.authorName,
      rating: input.rating,
      dishOrdered: input.dishOrdered ?? null,
      comment: input.comment,
      menuPhotoUrl: input.menuPhotoUrl ?? null,
      createdAt: now,
    });
    return {
      ...input,
      id,
      placeId,
      createdAt: now.toISOString(),
    };
  }

  public async listReviewsByPlaceId(placeId: string): Promise<PlaceReview[]> {
    await this.ensureInitialized();
    const rows = await this.db
      .select()
      .from(placeReviewsTable)
      .where(eq(placeReviewsTable.placeId, placeId))
      .orderBy(desc(placeReviewsTable.createdAt))
      .limit(100);
    return rows.map((row) => ({
      id: row.id,
      placeId: row.placeId,
      authorName: row.authorName,
      rating: row.rating,
      dishOrdered: row.dishOrdered ?? undefined,
      comment: row.comment,
      menuPhotoUrl: row.menuPhotoUrl ?? undefined,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  public async createChangeRequest(
    params: CreateChangeRequestParams,
  ): Promise<ChangeRequest> {
    await this.ensureInitialized();
    const id = `chg_${randomUUID().slice(0, 8)}`;
    const now = new Date();
    await this.db.insert(changeRequestsTable).values({
      id,
      requestType: params.requestType,
      targetPlaceId: params.targetPlaceId,
      targetPlaceSlug: params.targetPlaceSlug,
      targetPlaceName: params.targetPlaceName,
      submittedBy: params.submittedBy,
      payload: params.payload,
      diff: params.diff,
      securityScan: params.securityScan,
      status: params.status,
      reviewedBy: null,
      reviewNote: null,
      createdAt: now,
      reviewedAt: null,
    });
    return {
      id,
      requestType: params.requestType,
      targetPlaceId: params.targetPlaceId,
      targetPlaceSlug: params.targetPlaceSlug,
      targetPlaceName: params.targetPlaceName,
      submittedBy: params.submittedBy,
      payload: params.payload,
      diff: params.diff,
      securityScan: params.securityScan,
      status: params.status,
      reviewedBy: null,
      reviewNote: null,
      createdAt: now.toISOString(),
      reviewedAt: null,
    };
  }

  public async createEditProposal(
    targetPlace: Place,
    input: PlaceEditProposalInput,
    diff: ChangeRequestDiffItem[],
    scan: SecurityScanResult,
  ): Promise<ChangeRequest> {
    return this.createChangeRequest({
      requestType: "edit",
      targetPlaceId: targetPlace.id,
      targetPlaceSlug: targetPlace.slug,
      targetPlaceName: targetPlace.name,
      submittedBy: input.submittedBy?.trim() || "Friend edit",
      payload: { ...input },
      diff,
      securityScan: scan,
      status: scan.verdict === "blocked" ? "quarantined" : "pending",
    });
  }

  private mapChangeRequestRow(
    row: typeof changeRequestsTable.$inferSelect,
  ): ChangeRequest {
    return {
      id: row.id,
      requestType: row.requestType,
      targetPlaceId: row.targetPlaceId,
      targetPlaceSlug: row.targetPlaceSlug,
      targetPlaceName: row.targetPlaceName,
      submittedBy: row.submittedBy,
      payload: row.payload,
      diff: row.diff,
      securityScan: row.securityScan,
      status: row.status,
      reviewedBy: row.reviewedBy,
      reviewNote: row.reviewNote,
      createdAt: row.createdAt.toISOString(),
      reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    };
  }

  public async listChangeRequests(
    status?: ChangeRequestStatus,
  ): Promise<ChangeRequest[]> {
    await this.ensureInitialized();
    const rows = status
      ? await this.db
          .select()
          .from(changeRequestsTable)
          .where(eq(changeRequestsTable.status, status))
          .orderBy(desc(changeRequestsTable.createdAt))
          .limit(200)
      : await this.db
          .select()
          .from(changeRequestsTable)
          .orderBy(desc(changeRequestsTable.createdAt))
          .limit(200);
    return rows.map((row) => this.mapChangeRequestRow(row));
  }

  public async getChangeRequestById(id: string): Promise<ChangeRequest | null> {
    await this.ensureInitialized();
    const rows = await this.db
      .select()
      .from(changeRequestsTable)
      .where(eq(changeRequestsTable.id, id))
      .limit(1);
    const row = rows[0];
    return row ? this.mapChangeRequestRow(row) : null;
  }

  public async approveChangeRequest(
    id: string,
    actor: ChangeRequestActor,
    reviewNote?: string,
  ): Promise<ReviewDecisionResult | null> {
    await this.ensureInitialized();

    return this.db.transaction(async (tx) => {
      const now = new Date();
      // Atomic conditional claim prevents double-apply and approve-after-reject races
      const claimedRows = await tx
        .update(changeRequestsTable)
        .set({
          status: "approved",
          reviewedBy: actor,
          reviewNote: reviewNote?.trim() || null,
          reviewedAt: now,
        })
        .where(
          and(
            eq(changeRequestsTable.id, id),
            inArray(changeRequestsTable.status, ["pending", "quarantined"]),
          ),
        )
        .returning();

      const claimed = claimedRows[0];
      if (!claimed) {
        return null;
      }

      let appliedPlace: Place | null = null;
      let removedPlaceId: string | null = null;

      if (claimed.requestType === "add") {
        // Query ALL slugs including soft-deleted rows to prevent UNIQUE 23505 collisions
        const allSlugs = await tx
          .select({ slug: placesTable.slug })
          .from(placesTable);
        const slugSet = new Set(allSlugs.map((r) => r.slug));
        const built = buildPlaceFromApprovedSubmission(
          claimed.payload,
          slugSet,
        );
        if (!built) {
          throw new Error("INVALID_SUBMISSION_PAYLOAD");
        }
        await tx.insert(placesTable).values(placeToInsert(built));
        appliedPlace = built;
      } else if (claimed.requestType === "edit" && claimed.targetPlaceId) {
        const targetRows = await tx
          .select()
          .from(placesTable)
          .where(
            and(
              eq(placesTable.id, claimed.targetPlaceId),
              isNull(placesTable.deletedAt),
            ),
          )
          .limit(1);
        const targetRow = targetRows[0];
        const target = targetRow ? rowToPlace(targetRow) : null;
        if (!target) {
          throw new Error("TARGET_PLACE_NOT_FOUND");
        }
        const result = applyApprovedEditToPlace(target, claimed.payload);
        if (result.shouldRemove) {
          await tx
            .update(placesTable)
            .set({ deletedAt: now, updatedAt: now })
            .where(eq(placesTable.id, target.id));
          removedPlaceId = target.id;
        } else if (result.updated) {
          await tx
            .update(placesTable)
            .set(placeToInsert(result.updated))
            .where(eq(placesTable.id, target.id));
          appliedPlace = result.updated;
        } else {
          throw new Error("INVALID_EDIT_PAYLOAD");
        }
      }

      await tx.insert(adminAuditLogsTable).values({
        id: `aud_${randomUUID().slice(0, 8)}`,
        actor,
        action: removedPlaceId
          ? "approve_remove_place"
          : `approve_${claimed.requestType}`,
        targetId: claimed.id,
        summary: removedPlaceId
          ? `Removed "${claimed.targetPlaceName}" (${removedPlaceId})`
          : `Approved ${claimed.requestType} for "${claimed.targetPlaceName}"`,
        createdAt: now,
      });

      this.invalidatePlacesCache();
      return {
        request: this.mapChangeRequestRow(claimed),
        appliedPlace,
        removedPlaceId,
      };
    });
  }

  public async rejectChangeRequest(
    id: string,
    actor: ChangeRequestActor,
    reviewNote?: string,
  ): Promise<ChangeRequest | null> {
    await this.ensureInitialized();
    const now = new Date();
    const updatedRows = await this.db
      .update(changeRequestsTable)
      .set({
        status: "rejected",
        reviewedBy: actor,
        reviewNote: reviewNote?.trim() || null,
        reviewedAt: now,
      })
      .where(
        and(
          eq(changeRequestsTable.id, id),
          inArray(changeRequestsTable.status, ["pending", "quarantined"]),
        ),
      )
      .returning();

    const updatedRow = updatedRows[0];
    if (!updatedRow) {
      return null;
    }

    await this.recordAudit({
      actor,
      action: `reject_${updatedRow.requestType}`,
      targetId: updatedRow.id,
      summary: `Rejected ${updatedRow.requestType} for "${updatedRow.targetPlaceName}"`,
    });

    return this.mapChangeRequestRow(updatedRow);
  }

  public async recordAudit(entry: {
    actor: ChangeRequestActor;
    action: string;
    targetId?: string | null;
    summary: string;
  }): Promise<AdminAuditEntry> {
    await this.ensureInitialized();
    const id = `aud_${randomUUID().slice(0, 8)}`;
    const now = new Date();
    await this.db.insert(adminAuditLogsTable).values({
      id,
      actor: entry.actor,
      action: entry.action,
      targetId: entry.targetId ?? null,
      summary: entry.summary,
      createdAt: now,
    });
    return {
      id,
      actor: entry.actor,
      action: entry.action,
      targetId: entry.targetId ?? null,
      summary: entry.summary,
      createdAt: now.toISOString(),
    };
  }

  public async listAuditLogs(limit = 60): Promise<AdminAuditEntry[]> {
    await this.ensureInitialized();
    const rows = await this.db
      .select()
      .from(adminAuditLogsTable)
      .orderBy(desc(adminAuditLogsTable.createdAt))
      .limit(limit);
    return rows.map((row) => ({
      id: row.id,
      actor: row.actor,
      action: row.action,
      targetId: row.targetId,
      summary: row.summary,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  public async revokeAdminSession(
    jti: string,
    expiresAtMs: number,
  ): Promise<void> {
    await this.ensureInitialized();
    const now = new Date();
    await this.db
      .delete(adminRevokedSessionsTable)
      .where(lt(adminRevokedSessionsTable.expiresAt, now));
    await this.db
      .insert(adminRevokedSessionsTable)
      .values({
        jti,
        expiresAt: new Date(expiresAtMs),
        createdAt: now,
      })
      .onConflictDoNothing();
  }

  public async isAdminSessionRevoked(jti: string): Promise<boolean> {
    await this.ensureInitialized();
    const rows = await this.db
      .select({ jti: adminRevokedSessionsTable.jti })
      .from(adminRevokedSessionsTable)
      .where(
        and(
          eq(adminRevokedSessionsTable.jti, jti),
          gt(adminRevokedSessionsTable.expiresAt, new Date()),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  public async countRecentFailedAdminLogins(windowMs: number): Promise<number> {
    await this.ensureInitialized();
    const cutoff = new Date(Date.now() - windowMs);
    const rows = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(adminAuditLogsTable)
      .where(
        and(
          eq(adminAuditLogsTable.action, "admin_login_failed"),
          gte(adminAuditLogsTable.createdAt, cutoff),
        ),
      );
    return rows[0]?.count ?? 0;
  }
}
