import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type {
  AdminAuditEntry,
  ChangeRequest,
  ChangeRequestActor,
  ChangeRequestDiffItem,
  ChangeRequestStatus,
  IssueReport,
  IssueReportInput,
  Place,
  PlaceEditProposalInput,
  PlaceReview,
  PlaceReviewInput,
  PlaceSubmission,
  PlaceSubmissionInput,
  SecurityScanResult,
  SyncDelta,
} from "@/domain/entities/place.schema";
import type {
  CreateChangeRequestParams,
  IFeedbackRepository,
  IPlaceRepository,
  ReviewDecisionResult,
} from "@/domain/ports/placeRepository";
import { MILAN_SEED_PLACES } from "@/infrastructure/data/milanSeed";
import type {
  CachedGooglePhotoRef,
  CachedGoogleReview,
} from "@/infrastructure/db/drizzleSchema";
import type { LivePlaceMediaResult } from "@/infrastructure/providers/googlePlacesEnricher";
import {
  applyApprovedEditToPlace,
  applyGoogleEnrichmentToPlace,
  buildPlaceFromApprovedSubmission,
} from "./placeApproval";

const MAX_IN_MEMORY_RECORDS = 500;
const DEFAULT_STATE_FILE = path.join(process.cwd(), ".data", "state.json");

export interface GooglePlaceCacheRecord {
  photos: CachedGooglePhotoRef[];
  reviews: CachedGoogleReview[];
  syncedAt: string;
}

export interface InMemoryFeedbackStore {
  submissions: PlaceSubmission[];
  reports: IssueReport[];
  reviews: PlaceReview[];
  changeRequests?: ChangeRequest[];
  auditLogs?: AdminAuditEntry[];
  googleCache?: Record<string, GooglePlaceCacheRecord>;
  placesOverride?: Place[];
  deletedPlaceIds?: string[];
  revokedSessions?: Record<string, number>;
}

interface NormalizedStore {
  submissions: PlaceSubmission[];
  reports: IssueReport[];
  reviews: PlaceReview[];
  changeRequests: ChangeRequest[];
  auditLogs: AdminAuditEntry[];
  googleCache: Record<string, GooglePlaceCacheRecord>;
  deletedPlaceIds: string[];
  revokedSessions: Record<string, number>;
}

const GLOBAL_STORE_KEY = "__milanoAsiaAppStoreV2" as const;

interface GlobalStoreContainer {
  store: NormalizedStore;
  places: readonly Place[];
}

type GlobalWithStore = typeof globalThis & {
  [GLOBAL_STORE_KEY]?: GlobalStoreContainer;
};

function loadPersistedStore(filePath: string): Partial<InMemoryFeedbackStore> {
  try {
    if (!fs.existsSync(filePath)) {
      return {};
    }
    const raw = fs.readFileSync(filePath, "utf8");
    return JSON.parse(raw) as Partial<InMemoryFeedbackStore>;
  } catch {
    return {};
  }
}

function savePersistedStore(
  filePath: string,
  store: NormalizedStore,
  places: readonly Place[],
): void {
  try {
    const dir = path.dirname(filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    const payload: InMemoryFeedbackStore = {
      submissions: store.submissions,
      reports: store.reports,
      reviews: store.reviews,
      changeRequests: store.changeRequests,
      auditLogs: store.auditLogs,
      googleCache: store.googleCache,
      deletedPlaceIds: store.deletedPlaceIds,
      revokedSessions: store.revokedSessions,
      placesOverride: [...places],
    };
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), "utf8");
    fs.renameSync(tmpPath, filePath);
  } catch {
    // Gracefully degrade on read-only serverless filesystems
  }
}

function normalizeStore(raw: Partial<InMemoryFeedbackStore>): NormalizedStore {
  return {
    submissions: Array.isArray(raw.submissions) ? raw.submissions : [],
    reports: Array.isArray(raw.reports) ? raw.reports : [],
    reviews: Array.isArray(raw.reviews) ? raw.reviews : [],
    changeRequests: Array.isArray(raw.changeRequests) ? raw.changeRequests : [],
    auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs : [],
    googleCache:
      raw.googleCache && typeof raw.googleCache === "object"
        ? raw.googleCache
        : {},
    deletedPlaceIds: Array.isArray(raw.deletedPlaceIds)
      ? raw.deletedPlaceIds
      : [],
    revokedSessions:
      raw.revokedSessions && typeof raw.revokedSessions === "object"
        ? raw.revokedSessions
        : {},
  };
}

function getSharedStore(persistFilePath: string | null): GlobalStoreContainer {
  const globalRef = globalThis as GlobalWithStore;
  if (globalRef[GLOBAL_STORE_KEY]) {
    return globalRef[GLOBAL_STORE_KEY];
  }

  const fromDisk = persistFilePath ? loadPersistedStore(persistFilePath) : {};
  const normalized = normalizeStore(fromDisk);
  const container: GlobalStoreContainer = {
    store: normalized,
    places: Array.isArray(fromDisk.placesOverride)
      ? fromDisk.placesOverride
      : MILAN_SEED_PLACES,
  };
  globalRef[GLOBAL_STORE_KEY] = container;
  return container;
}

function appendBounded<T>(list: T[], item: T, maxItems: number): void {
  if (list.length >= maxItems) {
    list.shift();
  }
  list.push(item);
}

export interface IAppRepository extends IPlaceRepository, IFeedbackRepository {
  getStorageMode(): "postgres" | "local";
  getLastRefreshedAt(): string | null;
  mergePlaces(
    incoming: readonly Place[],
  ): Promise<{ total: number; added: number; updated: number }>;
  getGoogleCache(placeId: string): Promise<GooglePlaceCacheRecord | null>;
  saveGoogleEnrichment(
    placeId: string,
    enrichment: LivePlaceMediaResult,
  ): Promise<{ place: Place | null; removedPermanentlyClosed: boolean }>;
}

export class SeedPlaceRepository implements IAppRepository {
  private readonly sharedContainer: GlobalStoreContainer | null;
  private places: readonly Place[];
  private readonly store: NormalizedStore;
  private readonly persistFilePath: string | null;
  private lastRefreshedAt: string | null = null;

  constructor(
    places?: readonly Place[],
    store?: InMemoryFeedbackStore,
    persistFilePath?: string | null,
  ) {
    const resolvedPersistPath =
      persistFilePath !== undefined
        ? persistFilePath
        : store === undefined && process.env.NODE_ENV !== "test"
          ? DEFAULT_STATE_FILE
          : null;
    this.persistFilePath = resolvedPersistPath;

    if (store) {
      this.sharedContainer = null;
      this.store = normalizeStore(store);
      this.places = places ?? MILAN_SEED_PLACES;
    } else {
      const shared = getSharedStore(resolvedPersistPath);
      this.sharedContainer = shared;
      this.store = shared.store;
      this.places = places ?? shared.places;
    }
  }

  private setPlaces(next: readonly Place[]): void {
    this.places = next;
    if (this.sharedContainer) {
      this.sharedContainer.places = next;
    }
  }

  private persist(): void {
    if (this.persistFilePath) {
      savePersistedStore(this.persistFilePath, this.store, this.places);
    }
  }

  public getStorageMode(): "postgres" | "local" {
    return "local";
  }

  public getLastRefreshedAt(): string | null {
    return this.lastRefreshedAt;
  }

  public async mergePlaces(incoming: readonly Place[]): Promise<{
    total: number;
    added: number;
    updated: number;
  }> {
    const byId = new Map<string, Place>();
    const bySlug = new Map<string, string>();
    const deletedSet = new Set(this.store.deletedPlaceIds);

    for (const existing of this.places) {
      byId.set(existing.id, existing);
      bySlug.set(existing.slug, existing.id);
    }

    let added = 0;
    let updated = 0;

    for (const next of incoming) {
      if (deletedSet.has(next.id)) {
        continue;
      }
      if (byId.has(next.id)) {
        const prev = byId.get(next.id);
        if (prev) {
          const keepHours =
            prev.hoursSource === "google" || prev.hoursSource === "community";
          const keepPhoto =
            prev.photoSource === "google" || prev.photoSource === "community";
          byId.set(next.id, {
            ...next,
            fieldBrief: prev.fieldBrief,
            shortPreview: prev.shortPreview,
            nativeName: prev.nativeName ?? next.nativeName,
            externalLinks: { ...next.externalLinks, ...prev.externalLinks },
            openingHours: keepHours ? prev.openingHours : next.openingHours,
            hoursSource: keepHours ? prev.hoursSource : next.hoursSource,
            thumbnailUrl: keepPhoto ? prev.thumbnailUrl : next.thumbnailUrl,
            photoSource: keepPhoto ? prev.photoSource : next.photoSource,
            googlePlaceId: prev.googlePlaceId ?? next.googlePlaceId,
            googleMapsUri: prev.googleMapsUri ?? next.googleMapsUri,
            googleRating: prev.googleRating ?? next.googleRating,
            googleReviewCount: prev.googleReviewCount ?? next.googleReviewCount,
            businessStatus: prev.businessStatus ?? next.businessStatus,
            version: Math.max(prev.version, next.version) + 1,
          });
          updated += 1;
        }
      } else if (!bySlug.has(next.slug)) {
        byId.set(next.id, next);
        bySlug.set(next.slug, next.id);
        added += 1;
      }
    }

    this.setPlaces(Array.from(byId.values()));
    this.lastRefreshedAt = new Date().toISOString();
    this.persist();

    return { total: this.places.length, added, updated };
  }

  public async findAll(): Promise<Place[]> {
    return [...this.places];
  }

  public async findBySlug(slug: string): Promise<Place | null> {
    return this.places.find((place) => place.slug === slug) ?? null;
  }

  public async findById(id: string): Promise<Place | null> {
    return this.places.find((place) => place.id === id) ?? null;
  }

  public async getDeltaSince(sinceVersion: number): Promise<SyncDelta> {
    const latestVersion = this.places.reduce(
      (max, place) => Math.max(max, place.version),
      0,
    );
    const updated = this.places.filter((place) => place.version > sinceVersion);
    return {
      version: latestVersion,
      updated,
      deletedIds: [...this.store.deletedPlaceIds],
    };
  }

  public async getGoogleCache(
    placeId: string,
  ): Promise<GooglePlaceCacheRecord | null> {
    return this.store.googleCache[placeId] ?? null;
  }

  public async saveGoogleEnrichment(
    placeId: string,
    enrichment: LivePlaceMediaResult,
  ): Promise<{ place: Place | null; removedPermanentlyClosed: boolean }> {
    const existing = this.places.find((p) => p.id === placeId);
    if (!existing) {
      return { place: null, removedPermanentlyClosed: false };
    }

    const { updated, isPermanentlyClosed } = applyGoogleEnrichmentToPlace(
      existing,
      enrichment,
    );

    if (isPermanentlyClosed) {
      this.setPlaces(this.places.filter((p) => p.id !== placeId));
      if (!this.store.deletedPlaceIds.includes(placeId)) {
        this.store.deletedPlaceIds.push(placeId);
      }
      delete this.store.googleCache[placeId];
      this.persist();
      return { place: null, removedPermanentlyClosed: true };
    }

    this.setPlaces(this.places.map((p) => (p.id === placeId ? updated : p)));
    this.store.googleCache[placeId] = {
      photos: enrichment.photoRefs,
      reviews: enrichment.reviews,
      syncedAt: enrichment.syncedAt ?? new Date().toISOString(),
    };
    this.lastRefreshedAt = new Date().toISOString();
    this.persist();

    return { place: updated, removedPermanentlyClosed: false };
  }

  public async createSubmission(
    input: PlaceSubmissionInput,
    scan?: SecurityScanResult,
  ): Promise<PlaceSubmission> {
    const submission: PlaceSubmission = {
      ...input,
      id: `sub_${randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
      status: "pending_review",
    };
    appendBounded(this.store.submissions, submission, MAX_IN_MEMORY_RECORDS);

    if (scan) {
      await this.createChangeRequest({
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
        securityScan: scan,
        status: scan.verdict === "blocked" ? "quarantined" : "pending",
      });
    } else {
      this.persist();
    }

    return submission;
  }

  public async listSubmissions(): Promise<PlaceSubmission[]> {
    return [...this.store.submissions];
  }

  public async createReport(input: IssueReportInput): Promise<IssueReport> {
    const report: IssueReport = {
      ...input,
      id: `rep_${randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
      status: "open",
    };
    appendBounded(this.store.reports, report, MAX_IN_MEMORY_RECORDS);
    this.persist();
    return report;
  }

  public async listReports(): Promise<IssueReport[]> {
    return [...this.store.reports].reverse();
  }

  public async resolveReport(id: string): Promise<IssueReport | null> {
    const idx = this.store.reports.findIndex((r) => r.id === id);
    if (idx < 0) {
      return null;
    }
    const existing = this.store.reports[idx];
    if (!existing) {
      return null;
    }
    const updated: IssueReport = { ...existing, status: "resolved" };
    this.store.reports[idx] = updated;
    this.persist();
    return updated;
  }

  public async createReview(
    placeId: string,
    input: PlaceReviewInput,
  ): Promise<PlaceReview> {
    const review: PlaceReview = {
      ...input,
      id: `rev_${randomUUID().slice(0, 8)}`,
      placeId,
      createdAt: new Date().toISOString(),
    };
    appendBounded(this.store.reviews, review, MAX_IN_MEMORY_RECORDS);
    this.persist();
    return review;
  }

  public async listReviewsByPlaceId(placeId: string): Promise<PlaceReview[]> {
    return this.store.reviews
      .filter((review) => review.placeId === placeId)
      .slice()
      .reverse();
  }

  public async createChangeRequest(
    params: CreateChangeRequestParams,
  ): Promise<ChangeRequest> {
    const request: ChangeRequest = {
      id: `chg_${randomUUID().slice(0, 8)}`,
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
      createdAt: new Date().toISOString(),
      reviewedAt: null,
    };
    appendBounded(this.store.changeRequests, request, MAX_IN_MEMORY_RECORDS);
    this.persist();
    return request;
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

  public async listChangeRequests(
    status?: ChangeRequestStatus,
  ): Promise<ChangeRequest[]> {
    const items = status
      ? this.store.changeRequests.filter((item) => item.status === status)
      : this.store.changeRequests;
    return items.slice().reverse();
  }

  public async getChangeRequestById(id: string): Promise<ChangeRequest | null> {
    return this.store.changeRequests.find((item) => item.id === id) ?? null;
  }

  public async approveChangeRequest(
    id: string,
    actor: ChangeRequestActor,
    reviewNote?: string,
  ): Promise<ReviewDecisionResult | null> {
    const idx = this.store.changeRequests.findIndex((item) => item.id === id);
    if (idx < 0) {
      return null;
    }
    const existing = this.store.changeRequests[idx];
    if (
      !existing ||
      (existing.status !== "pending" && existing.status !== "quarantined")
    ) {
      return null;
    }

    let appliedPlace: Place | null = null;
    let removedPlaceId: string | null = null;

    if (existing.requestType === "add") {
      const slugSet = new Set(this.places.map((p) => p.slug));
      const built = buildPlaceFromApprovedSubmission(existing.payload, slugSet);
      if (!built) {
        return null;
      }
      this.setPlaces([built, ...this.places]);
      appliedPlace = built;
    } else if (existing.requestType === "edit" && existing.targetPlaceId) {
      const target = this.places.find((p) => p.id === existing.targetPlaceId);
      if (!target) {
        return null;
      }
      const result = applyApprovedEditToPlace(target, existing.payload);
      if (result.shouldRemove) {
        this.setPlaces(this.places.filter((p) => p.id !== target.id));
        if (!this.store.deletedPlaceIds.includes(target.id)) {
          this.store.deletedPlaceIds.push(target.id);
        }
        removedPlaceId = target.id;
      } else if (result.updated) {
        this.setPlaces(
          this.places.map((p) =>
            p.id === target.id && result.updated ? result.updated : p,
          ),
        );
        appliedPlace = result.updated;
      } else {
        return null;
      }
    }

    const updatedReq: ChangeRequest = {
      ...existing,
      status: "approved",
      reviewedBy: actor,
      reviewNote: reviewNote?.trim() || null,
      reviewedAt: new Date().toISOString(),
    };
    this.store.changeRequests[idx] = updatedReq;

    await this.recordAudit({
      actor,
      action: removedPlaceId
        ? "approve_remove_place"
        : `approve_${existing.requestType}`,
      targetId: existing.id,
      summary: removedPlaceId
        ? `Removed "${existing.targetPlaceName}" (${removedPlaceId})`
        : `Approved ${existing.requestType} for "${existing.targetPlaceName}"`,
    });

    this.persist();
    return { request: updatedReq, appliedPlace, removedPlaceId };
  }

  public async rejectChangeRequest(
    id: string,
    actor: ChangeRequestActor,
    reviewNote?: string,
  ): Promise<ChangeRequest | null> {
    const idx = this.store.changeRequests.findIndex((item) => item.id === id);
    if (idx < 0) {
      return null;
    }
    const existing = this.store.changeRequests[idx];
    if (
      !existing ||
      (existing.status !== "pending" && existing.status !== "quarantined")
    ) {
      return null;
    }
    const updatedReq: ChangeRequest = {
      ...existing,
      status: "rejected",
      reviewedBy: actor,
      reviewNote: reviewNote?.trim() || null,
      reviewedAt: new Date().toISOString(),
    };
    this.store.changeRequests[idx] = updatedReq;

    await this.recordAudit({
      actor,
      action: `reject_${existing.requestType}`,
      targetId: existing.id,
      summary: `Rejected ${existing.requestType} for "${existing.targetPlaceName}"`,
    });

    this.persist();
    return updatedReq;
  }

  public async recordAudit(entry: {
    actor: ChangeRequestActor;
    action: string;
    targetId?: string | null;
    summary: string;
  }): Promise<AdminAuditEntry> {
    const record: AdminAuditEntry = {
      id: `aud_${randomUUID().slice(0, 8)}`,
      actor: entry.actor,
      action: entry.action,
      targetId: entry.targetId ?? null,
      summary: entry.summary,
      createdAt: new Date().toISOString(),
    };
    appendBounded(this.store.auditLogs, record, MAX_IN_MEMORY_RECORDS);
    this.persist();
    return record;
  }

  public async listAuditLogs(limit = 60): Promise<AdminAuditEntry[]> {
    return this.store.auditLogs.slice(-limit).reverse();
  }

  public async revokeAdminSession(
    jti: string,
    expiresAtMs: number,
  ): Promise<void> {
    const now = Date.now();
    for (const [key, exp] of Object.entries(this.store.revokedSessions)) {
      if (exp <= now) {
        delete this.store.revokedSessions[key];
      }
    }
    this.store.revokedSessions[jti] = expiresAtMs;
    this.persist();
  }

  public async isAdminSessionRevoked(jti: string): Promise<boolean> {
    const exp = this.store.revokedSessions[jti];
    if (typeof exp !== "number") {
      return false;
    }
    if (exp <= Date.now()) {
      delete this.store.revokedSessions[jti];
      return false;
    }
    return true;
  }

  public async countRecentFailedAdminLogins(windowMs: number): Promise<number> {
    const cutoff = Date.now() - windowMs;
    return this.store.auditLogs.filter(
      (entry) =>
        entry.action === "admin_login_failed" &&
        new Date(entry.createdAt).getTime() >= cutoff,
    ).length;
  }
}

export const defaultPlaceRepository = new SeedPlaceRepository();
