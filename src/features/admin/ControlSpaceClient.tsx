"use client";

import type {
  AdminAuditEntry,
  ChangeRequestDiffItem,
  ChangeRequestStatus,
  ChangeRequestType,
  IssueReport,
  SecurityScanResult,
} from "@/domain/entities/place.schema";
import { ThemeSwitcher } from "@/features/theme/ThemeSwitcher";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Database,
  Lock,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  X,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { type FormEvent, useCallback, useEffect, useState } from "react";

interface ControlSpaceClientProps {
  accessKey: string;
  initiallyAuthenticated: boolean;
}

interface AdminQueueItem {
  id: string;
  requestType: ChangeRequestType;
  status: ChangeRequestStatus;
  targetPlaceId: string | null;
  targetPlaceSlug: string | null;
  targetPlaceName: string;
  securityScan: SecurityScanResult;
  diff: ChangeRequestDiffItem[];
  untrustedSubmission: {
    submittedBy: string;
    payload: Record<string, unknown>;
  };
  reviewedBy: string | null;
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

interface AdminQueuePayload {
  summary: {
    pending: number;
    quarantined: number;
    approved: number;
    rejected: number;
    openReports: number;
    totalPlaces: number;
    googleVerifiedPlaces: number;
    estimatedHoursPlaces: number;
    googlePlacesConfigured: boolean;
    storageMode: "postgres" | "local";
  };
  changeRequests: AdminQueueItem[];
  reports: IssueReport[];
  auditLogs: AdminAuditEntry[];
}

type AdminTab = "pending" | "quarantined" | "reports" | "sync" | "audit";

export function ControlSpaceClient({
  accessKey,
  initiallyAuthenticated,
}: ControlSpaceClientProps) {
  const [authenticated, setAuthenticated] = useState(initiallyAuthenticated);
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>("pending");
  const [data, setData] = useState<AdminQueuePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [overrideBlocked, setOverrideBlocked] = useState<
    Record<string, boolean>
  >({});
  const [syncingGoogle, setSyncingGoogle] = useState(false);
  const [syncResult, setSyncResult] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/admin/queue", { cache: "no-store" });
      if (res.status === 404 || res.status === 401) {
        setAuthenticated(false);
        setData(null);
        return;
      }
      if (res.ok) {
        const payload = (await res.json()) as AdminQueuePayload;
        setData(payload);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authenticated) {
      void loadQueue();
    }
  }, [authenticated, loadQueue]);

  async function handleLogin(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/v1/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessKey, password }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setAuthError(err?.error ?? "Access denied.");
        return;
      }
      setPassword("");
      setAuthenticated(true);
    } catch {
      setAuthError("Network error while verifying session.");
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLogout(): Promise<void> {
    await fetch("/api/v1/admin/auth", { method: "DELETE" });
    setAuthenticated(false);
    setData(null);
  }

  async function handleDecision(
    id: string,
    action: "approve" | "reject",
    isBlocked: boolean,
  ): Promise<void> {
    setBanner(null);
    const res = await fetch(
      `/api/v1/admin/queue/${encodeURIComponent(id)}/${action}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reviewNote: reviewNotes[id]?.trim() || undefined,
          forceOverrideBlocked: isBlocked
            ? Boolean(overrideBlocked[id])
            : false,
        }),
      },
    );
    const payload = (await res.json().catch(() => null)) as {
      error?: string;
    } | null;
    if (!res.ok) {
      setBanner(payload?.error ?? "Action failed.");
      return;
    }
    setBanner(
      action === "approve"
        ? "Approved and applied to live catalog."
        : "Submission rejected and logged.",
    );
    await loadQueue();
  }

  async function handleResolveReport(id: string): Promise<void> {
    const res = await fetch(
      `/api/v1/admin/reports/${encodeURIComponent(id)}/resolve`,
      { method: "POST" },
    );
    if (res.ok) {
      setBanner("Report marked resolved.");
      await loadQueue();
    }
  }

  async function handleRunGoogleSync(limit: number): Promise<void> {
    setSyncingGoogle(true);
    setSyncResult(null);
    try {
      const res = await fetch("/api/v1/admin/sync-google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ limit }),
      });
      const payload = (await res.json().catch(() => null)) as {
        error?: string;
        checked?: number;
        updated?: number;
        removedClosed?: number;
      } | null;
      if (!res.ok) {
        setSyncResult(payload?.error ?? "Google sync failed.");
        return;
      }
      setSyncResult(
        `Checked ${payload?.checked ?? 0} places: ${payload?.updated ?? 0} updated, ${payload?.removedClosed ?? 0} permanently closed removed.`,
      );
      await loadQueue();
    } finally {
      setSyncingGoogle(false);
    }
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-12 text-ink">
        <div className="w-full max-w-md rounded-[16px] border border-hairline bg-surface p-8 shadow-[var(--theme-shadow-elevated)]">
          <div className="mb-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-ink text-canvas">
                <Lock className="h-4 w-4" strokeWidth={1.5} />
              </span>
              <div>
                <p className="text-[12.5px] font-semibold text-restaurant">
                  Private Control Space
                </p>
                <h1 className="text-[20px] font-bold tracking-[-0.02em] text-ink">
                  Milano Asia Moderation
                </h1>
              </div>
            </div>
            <ThemeSwitcher compact />
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-semibold text-ink-muted">
                Admin password
              </span>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter admin password"
                className="w-full rounded-[12px] border border-hairline bg-canvas/60 px-3.5 py-2.5 text-[14px] text-ink focus:border-ink focus:bg-surface focus:outline-none"
              />
            </label>

            {authError ? (
              <p
                role="alert"
                className="rounded-[10px] border border-closed/30 bg-tint-terracotta px-3 py-2 text-[13px] font-medium text-closed"
              >
                {authError}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full rounded-[12px] bg-ink px-4 py-3 text-[14px] font-bold text-canvas transition-colors hover:bg-ink/90 disabled:opacity-50"
            >
              {authLoading ? "Verifying..." : "Unlock Control Space"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const pendingItems = (data?.changeRequests ?? []).filter(
    (item) => item.status === "pending",
  );
  const quarantinedItems = (data?.changeRequests ?? []).filter(
    (item) => item.status === "quarantined",
  );
  const openReports = (data?.reports ?? []).filter(
    (rep) => rep.status === "open",
  );

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <header className="border-b border-hairline bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="h-3.5 w-3.5 rounded-full bg-restaurant" />
            <div>
              <h1 className="text-[18px] font-extrabold tracking-[-0.02em] text-ink">
                Control Space
              </h1>
              <p className="text-[12px] text-ink-muted">
                Hidden moderation, security gate, and Google Places sync
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeSwitcher compact />
            <button
              type="button"
              onClick={() => void loadQueue()}
              disabled={loading}
              className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-hairline bg-canvas px-3 text-[12.5px] font-semibold text-ink hover:border-ink/40 whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                strokeWidth={1.5}
              />
              Refresh
            </button>
            <Link
              href="/explore"
              rel="noreferrer"
              className="inline-flex h-8 items-center rounded-[9px] border border-hairline bg-surface px-3 text-[12.5px] font-semibold text-ink-muted hover:text-ink whitespace-nowrap"
            >
              Open map
            </Link>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex h-8 items-center gap-1.5 rounded-[9px] bg-ink px-3 text-[12.5px] font-semibold text-canvas hover:opacity-90 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />
              Lock
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-5 py-7">
        {/* Top Metrics */}
        {data ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-[16px] border border-hairline bg-surface p-4">
              <p className="text-[12px] font-semibold text-ink-subtle">
                Pending review
              </p>
              <p className="mt-1 text-[28px] font-extrabold tabular-nums text-ink">
                {data.summary.pending}
              </p>
            </div>
            <div className="rounded-[16px] border border-hairline bg-surface p-4">
              <p className="text-[12px] font-semibold text-closed">
                Quarantined
              </p>
              <p className="mt-1 text-[28px] font-extrabold tabular-nums text-closed">
                {data.summary.quarantined}
              </p>
            </div>
            <div className="rounded-[16px] border border-hairline bg-surface p-4">
              <p className="text-[12px] font-semibold text-ink-subtle">
                Open reports
              </p>
              <p className="mt-1 text-[28px] font-extrabold tabular-nums text-ink">
                {data.summary.openReports}
              </p>
            </div>
            <div className="rounded-[16px] border border-hairline bg-surface p-4">
              <p className="text-[12px] font-semibold text-ink-subtle">
                Google verified
              </p>
              <p className="mt-1 text-[28px] font-extrabold tabular-nums text-open">
                {data.summary.googleVerifiedPlaces}/{data.summary.totalPlaces}
              </p>
            </div>
            <div className="rounded-[16px] border border-hairline bg-surface p-4">
              <p className="text-[12px] font-semibold text-ink-subtle">
                Storage mode
              </p>
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-[15px] font-bold text-ink">
                <Database className="h-4 w-4 text-market" strokeWidth={1.5} />
                {data.summary.storageMode === "postgres"
                  ? "Cloud Postgres"
                  : "Local fallback"}
              </p>
            </div>
          </div>
        ) : null}

        {banner ? (
          <div className="flex items-center justify-between rounded-[12px] border border-open/30 bg-tint-sage px-4 py-3 text-[13.5px] font-medium text-ink">
            <span>{banner}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="Dismiss message"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "pending", label: `Pending (${pendingItems.length})` },
              {
                id: "quarantined",
                label: `Quarantined (${quarantinedItems.length})`,
              },
              { id: "reports", label: `Reports (${openReports.length})` },
              { id: "sync", label: "Google Places & Agent API" },
              {
                id: "audit",
                label: `Audit log (${data?.auditLogs.length ?? 0})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-full px-4 py-2 text-[13px] font-bold transition-colors ${
                activeTab === tab.id
                  ? "bg-ink text-canvas"
                  : "border border-hairline bg-surface text-ink-muted hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Pending & Quarantined Queue */}
        {activeTab === "pending" || activeTab === "quarantined" ? (
          <div className="space-y-4">
            {(activeTab === "pending" ? pendingItems : quarantinedItems)
              .length === 0 ? (
              <div className="rounded-[18px] border border-hairline bg-surface p-8 text-center">
                <CheckCircle2
                  className="mx-auto h-7 w-7 text-open"
                  strokeWidth={1.5}
                />
                <p className="mt-2 text-[15px] font-bold text-ink">
                  Queue is clear
                </p>
                <p className="mt-1 text-[13.5px] text-ink-muted">
                  No {activeTab} friend submissions or edits right now.
                </p>
              </div>
            ) : (
              (activeTab === "pending" ? pendingItems : quarantinedItems).map(
                (item) => {
                  const isBlocked =
                    item.status === "quarantined" ||
                    item.securityScan.verdict === "blocked";
                  const isWarning = item.securityScan.verdict === "warning";

                  return (
                    <article
                      key={item.id}
                      className="space-y-4 rounded-[16px] border border-hairline bg-surface p-5 shadow-[var(--theme-shadow-card)]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-brief px-2.5 py-0.5 text-[11.5px] font-bold text-ink">
                              {item.requestType === "add"
                                ? "New spot"
                                : "Edit proposal"}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-bold ${
                                isBlocked
                                  ? "bg-tint-terracotta text-closed"
                                  : isWarning
                                    ? "bg-tint-honey text-ink"
                                    : "bg-tint-sage text-open"
                              }`}
                            >
                              {isBlocked ? (
                                <ShieldAlert className="h-3.5 w-3.5" />
                              ) : isWarning ? (
                                <AlertTriangle className="h-3.5 w-3.5" />
                              ) : (
                                <ShieldCheck className="h-3.5 w-3.5" />
                              )}
                              {item.securityScan.verdict} (risk{" "}
                              {item.securityScan.riskScore}/100)
                            </span>
                            <span className="text-[12px] text-ink-subtle tabular-nums">
                              {new Date(item.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <h2 className="mt-2 text-[20px] font-extrabold text-ink">
                            {item.targetPlaceName}
                          </h2>
                          <p className="text-[13px] text-ink-muted">
                            Submitted by{" "}
                            <strong className="text-ink">
                              {item.untrustedSubmission.submittedBy}
                            </strong>{" "}
                            · ID <span className="font-mono">{item.id}</span>
                          </p>
                        </div>
                      </div>

                      {/* Security Scanner Flags */}
                      {item.securityScan.flags.length > 0 ? (
                        <div className="rounded-[12px] border border-closed/25 bg-tint-terracotta/70 p-3.5 space-y-1.5">
                          <p className="text-[12px] font-bold text-closed">
                            Security & sanity flags
                          </p>
                          <ul className="space-y-1 text-[13px] text-ink">
                            {item.securityScan.flags.map((flag, idx) => (
                              <li key={`${flag.code}-${idx}`}>
                                <span className="font-mono text-[11.5px] font-semibold uppercase text-closed">
                                  [{flag.severity}] {flag.code}
                                </span>{" "}
                                on{" "}
                                <span className="font-mono text-[12px]">
                                  {flag.field}
                                </span>
                                : {flag.message}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}

                      {/* Field-level Diff */}
                      {item.diff.length > 0 ? (
                        <div className="overflow-hidden rounded-[12px] border border-hairline">
                          <div className="bg-brief px-3.5 py-2 text-[12px] font-bold text-ink-muted">
                            Proposed changes
                          </div>
                          <div className="divide-y divide-hairline bg-surface">
                            {item.diff.map((change) => (
                              <div
                                key={change.field}
                                className="grid grid-cols-1 gap-2 px-3.5 py-2.5 text-[13px] sm:grid-cols-3"
                              >
                                <span className="font-mono text-[12px] font-semibold text-ink-muted">
                                  {change.field}
                                </span>
                                <span className="text-ink-subtle line-through">
                                  {change.before ?? "—"}
                                </span>
                                <span className="font-semibold text-ink">
                                  {change.after ?? "—"}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      {/* Raw untrusted payload (escaped text only) */}
                      <details className="rounded-[12px] border border-hairline bg-canvas/60 px-3.5 py-2.5">
                        <summary className="cursor-pointer text-[12.5px] font-semibold text-ink-muted">
                          Inspect raw untrusted payload
                        </summary>
                        <pre className="mt-2 overflow-x-auto font-mono text-[11.5px] text-ink">
                          {JSON.stringify(
                            item.untrustedSubmission.payload,
                            null,
                            2,
                          )}
                        </pre>
                      </details>

                      {/* Review Controls */}
                      <div className="flex flex-col gap-3 border-t border-hairline pt-3.5 sm:flex-row sm:items-center sm:justify-between">
                        <input
                          type="text"
                          value={reviewNotes[item.id] ?? ""}
                          onChange={(e) =>
                            setReviewNotes((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          placeholder="Optional review note"
                          className="flex-1 rounded-[10px] border border-hairline bg-canvas/50 px-3 py-2 text-[13px] text-ink focus:border-ink focus:bg-surface focus:outline-none"
                        />

                        <div className="flex flex-wrap items-center gap-2">
                          {isBlocked ? (
                            <label className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-closed">
                              <input
                                type="checkbox"
                                checked={Boolean(overrideBlocked[item.id])}
                                onChange={(e) =>
                                  setOverrideBlocked((prev) => ({
                                    ...prev,
                                    [item.id]: e.target.checked,
                                  }))
                                }
                              />
                              Override block
                            </label>
                          ) : null}

                          <button
                            type="button"
                            onClick={() =>
                              void handleDecision(item.id, "reject", isBlocked)
                            }
                            className="inline-flex items-center gap-1.5 rounded-[10px] border border-hairline bg-surface px-3.5 py-2 text-[13px] font-bold text-closed hover:border-closed"
                          >
                            <XCircle className="h-4 w-4" strokeWidth={1.5} />
                            Reject
                          </button>

                          <button
                            type="button"
                            disabled={isBlocked && !overrideBlocked[item.id]}
                            onClick={() =>
                              void handleDecision(item.id, "approve", isBlocked)
                            }
                            className="inline-flex h-9 items-center gap-1.5 rounded-[9px] bg-restaurant px-4 text-[13px] font-semibold text-on-restaurant transition-opacity hover:opacity-90 disabled:opacity-40 whitespace-nowrap"
                          >
                            <Check className="h-4 w-4" strokeWidth={1.75} />
                            Approve & publish
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                },
              )
            )}
          </div>
        ) : null}

        {/* Issue Reports */}
        {activeTab === "reports" ? (
          <div className="space-y-3">
            {(data?.reports ?? []).length === 0 ? (
              <div className="rounded-[18px] border border-hairline bg-surface p-8 text-center text-[14px] text-ink-muted">
                No issue reports filed yet.
              </div>
            ) : (
              (data?.reports ?? []).map((rep) => (
                <div
                  key={rep.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-hairline bg-surface p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-brief px-2.5 py-0.5 text-[11.5px] font-bold text-ink">
                        {rep.reason}
                      </span>
                      <span className="font-mono text-[11.5px] text-ink-subtle">
                        {rep.placeId}
                      </span>
                      <span
                        className={`text-[12px] font-bold ${
                          rep.status === "open"
                            ? "text-restaurant"
                            : "text-open"
                        }`}
                      >
                        {rep.status}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[14px] text-ink">{rep.note}</p>
                  </div>
                  {rep.status === "open" ? (
                    <button
                      type="button"
                      onClick={() => void handleResolveReport(rep.id)}
                      className="rounded-[10px] bg-ink px-3.5 py-2 text-[12.5px] font-bold text-canvas"
                    >
                      Mark resolved
                    </button>
                  ) : null}
                </div>
              ))
            )}
          </div>
        ) : null}

        {/* Google Places Quota-Safe Sync + AI Agent API */}
        {activeTab === "sync" ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <section className="rounded-[18px] border border-hairline bg-surface p-6 space-y-4">
              <h2 className="text-[18px] font-extrabold text-ink">
                Google Places API (New) Sync
              </h2>
              <p className="text-[14px] leading-relaxed text-ink-muted">
                Pulls real storefront photos, live Milan opening hours, exact
                street numbers, and automatically removes permanently closed
                venues. Cached in Postgres + 30-day CDN proxy to stay inside
                Google&apos;s free 1,000/month tier.
              </p>

              <div className="rounded-[12px] bg-brief p-3.5 text-[13px] text-ink space-y-1">
                <p>
                  API key status:{" "}
                  <strong
                    className={
                      data?.summary.googlePlacesConfigured
                        ? "text-open"
                        : "text-closed"
                    }
                  >
                    {data?.summary.googlePlacesConfigured
                      ? "Configured"
                      : "Missing GOOGLE_PLACES_API_KEY"}
                  </strong>
                </p>
                <p>
                  Estimated hours still needing verification:{" "}
                  <strong>{data?.summary.estimatedHoursPlaces ?? 0}</strong>
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={
                    syncingGoogle || !data?.summary.googlePlacesConfigured
                  }
                  onClick={() => void handleRunGoogleSync(10)}
                  className="inline-flex h-10 items-center rounded-[10px] bg-restaurant px-4 text-[13.5px] font-semibold text-on-restaurant transition-opacity hover:opacity-90 disabled:opacity-45 whitespace-nowrap"
                >
                  {syncingGoogle ? "Syncing..." : "Sync next 10 places"}
                </button>
                <button
                  type="button"
                  disabled={
                    syncingGoogle || !data?.summary.googlePlacesConfigured
                  }
                  onClick={() => void handleRunGoogleSync(20)}
                  className="rounded-[12px] border border-ink px-4 py-2.5 text-[13.5px] font-bold text-ink hover:bg-brief disabled:opacity-45"
                >
                  Sync next 20 places
                </button>
              </div>

              {syncResult ? (
                <p className="rounded-[10px] border border-hairline bg-canvas px-3.5 py-2.5 text-[13px] font-medium text-ink">
                  {syncResult}
                </p>
              ) : null}
            </section>

            <section className="rounded-[18px] border border-hairline bg-surface p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Terminal
                  className="h-5 w-5 text-restaurant"
                  strokeWidth={1.5}
                />
                <h2 className="text-[18px] font-extrabold text-ink">
                  AI Agent Moderation API
                </h2>
              </div>
              <p className="text-[14px] leading-relaxed text-ink-muted">
                Protected by timing-safe Bearer token (`ADMIN_API_TOKEN`).
                Unauthenticated requests return HTTP 404. AI agents can audit
                clean/warning submissions and approve or reject them, but cannot
                override critical blocked items.
              </p>

              <pre className="overflow-x-auto rounded-[12px] bg-ink p-4 font-mono text-[11.5px] leading-relaxed text-canvas">
                {`# Inspect pending queue + security flags
curl -H "Authorization: Bearer $ADMIN_API_TOKEN" \\
  https://<your-domain>/api/v1/admin/queue?status=pending

# Approve verified request
curl -X POST \\
  -H "Authorization: Bearer $ADMIN_API_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"reviewNote":"Verified on Google Maps"}' \\
  https://<your-domain>/api/v1/admin/queue/<id>/approve`}
              </pre>
            </section>
          </div>
        ) : null}

        {/* Audit Log */}
        {activeTab === "audit" ? (
          <div className="overflow-hidden rounded-[18px] border border-hairline bg-surface divide-y divide-hairline">
            {(data?.auditLogs ?? []).length === 0 ? (
              <p className="p-8 text-center text-[14px] text-ink-muted">
                No audit events recorded yet.
              </p>
            ) : (
              (data?.auditLogs ?? []).map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-full bg-brief px-2.5 py-0.5 font-mono text-[11px] font-semibold text-ink">
                      {entry.actor}
                    </span>
                    <span className="font-semibold text-ink">
                      {entry.summary}
                    </span>
                  </div>
                  <span className="font-mono text-[11.5px] text-ink-subtle tabular-nums">
                    {new Date(entry.createdAt).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        ) : null}
      </main>
    </div>
  );
}
