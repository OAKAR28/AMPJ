import type {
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
} from "../entities/place.schema";
import type { AdminAuditEntry } from "../entities/place.schema";

export interface IPlaceRepository {
  findAll(): Promise<Place[]>;
  findBySlug(slug: string): Promise<Place | null>;
  findById(id: string): Promise<Place | null>;
  getDeltaSince(sinceVersion: number): Promise<SyncDelta>;
}

export interface CreateChangeRequestParams {
  requestType: "add" | "edit";
  targetPlaceId: string | null;
  targetPlaceSlug: string | null;
  targetPlaceName: string;
  submittedBy: string;
  payload: Record<string, unknown>;
  diff: ChangeRequestDiffItem[];
  securityScan: SecurityScanResult;
  status: ChangeRequestStatus;
}

export interface ReviewDecisionResult {
  request: ChangeRequest;
  appliedPlace: Place | null;
  removedPlaceId: string | null;
}

export interface IFeedbackRepository {
  createSubmission(
    input: PlaceSubmissionInput,
    scan?: SecurityScanResult,
  ): Promise<PlaceSubmission>;
  listSubmissions(): Promise<PlaceSubmission[]>;
  createReport(input: IssueReportInput): Promise<IssueReport>;
  listReports(): Promise<IssueReport[]>;
  resolveReport(id: string): Promise<IssueReport | null>;
  createReview(placeId: string, input: PlaceReviewInput): Promise<PlaceReview>;
  listReviewsByPlaceId(placeId: string): Promise<PlaceReview[]>;
  createChangeRequest(
    params: CreateChangeRequestParams,
  ): Promise<ChangeRequest>;
  createEditProposal(
    targetPlace: Place,
    input: PlaceEditProposalInput,
    diff: ChangeRequestDiffItem[],
    scan: SecurityScanResult,
  ): Promise<ChangeRequest>;
  listChangeRequests(status?: ChangeRequestStatus): Promise<ChangeRequest[]>;
  getChangeRequestById(id: string): Promise<ChangeRequest | null>;
  approveChangeRequest(
    id: string,
    actor: ChangeRequestActor,
    reviewNote?: string,
  ): Promise<ReviewDecisionResult | null>;
  rejectChangeRequest(
    id: string,
    actor: ChangeRequestActor,
    reviewNote?: string,
  ): Promise<ChangeRequest | null>;
  recordAudit(entry: {
    actor: ChangeRequestActor;
    action: string;
    targetId?: string | null;
    summary: string;
  }): Promise<AdminAuditEntry>;
  listAuditLogs(limit?: number): Promise<AdminAuditEntry[]>;
  revokeAdminSession(jti: string, expiresAtMs: number): Promise<void>;
  isAdminSessionRevoked(jti: string): Promise<boolean>;
  countRecentFailedAdminLogins(windowMs: number): Promise<number>;
}
