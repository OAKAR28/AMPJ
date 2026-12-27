"use client";

import {
  ISSUE_REASON_LABELS,
  type IssueReason,
  IssueReasonSchema,
  type Place,
} from "@/domain/entities/place.schema";
import { useAnimatedPresence } from "@/features/ui/useAnimatedPresence";
import { Check, X } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";

interface ReportIssueModalProps {
  place: Place | null;
  onClose: () => void;
}

export function ReportIssueModal({ place, onClose }: ReportIssueModalProps) {
  const [reason, setReason] = useState<IssueReason>("wrong-hours");
  const [note, setNote] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reportId, setReportId] = useState<string | null>(null);

  const { renderedValue: renderedPlace, isExiting } = useAnimatedPresence(
    place,
    180,
  );

  const placeId = place?.id ?? null;

  useEffect(() => {
    if (!placeId) {
      return;
    }
    setReason("wrong-hours");
    setNote("");
    setCompanyWebsite("");
    setErrorMessage(null);
    setReportId(null);
  }, [placeId]);

  useEffect(() => {
    if (!placeId) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [placeId, onClose]);

  if (!renderedPlace) {
    return null;
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    if (!place) {
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/v1/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          placeId: place.id,
          reason,
          note,
          companyWebsite: companyWebsite || undefined,
        }),
      });

      const payload: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Could not file report. Add at least 5 characters.";
        setErrorMessage(message);
        return;
      }

      if (
        typeof payload === "object" &&
        payload !== null &&
        "id" in payload &&
        typeof payload.id === "string"
      ) {
        setReportId(payload.id);
      }
    } catch {
      setErrorMessage("Network error while sending report.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog
      open
      aria-modal="true"
      aria-labelledby="report-issue-title"
      className={`fixed inset-0 z-50 m-0 flex h-full w-full max-w-none max-h-none items-end justify-center border-0 bg-ink/45 p-0 sm:items-center sm:p-4 ${
        isExiting ? "animate-fade-out" : "animate-fade-in"
      }`}
    >
      <button
        type="button"
        aria-label="Dismiss report form"
        onClick={onClose}
        className="fixed inset-0 cursor-default bg-transparent"
      />
      <div
        className={`relative z-10 w-full max-w-md overflow-hidden rounded-t-[20px] border border-hairline bg-surface shadow-[0_24px_54px_rgba(51,38,26,0.24)] sm:rounded-[20px] ${
          isExiting ? "animate-zoom-out" : "animate-zoom-in"
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-hairline bg-canvas px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11.5px] font-extrabold uppercase tracking-[0.14em] text-restaurant">
              Quick report
            </p>
            <h2
              id="report-issue-title"
              className="truncate text-[18px] font-extrabold text-ink"
            >
              {renderedPlace.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report form"
            className="rounded-[10px] border border-hairline bg-surface p-2 text-ink hover:border-ink/40"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        {reportId ? (
          <div className="space-y-4 p-6">
            <div className="flex items-start gap-3 rounded-[14px] border border-open/30 bg-tint-sage p-4 text-open">
              <Check className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2} />
              <div className="space-y-1 text-[14px] text-ink">
                <p className="font-bold">
                  Report sent for {renderedPlace.name}
                </p>
                <p className="font-mono text-[12px] text-ink-muted">
                  Ref: {reportId}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-[12px] bg-ink px-4 py-3 text-[14px] font-bold text-canvas"
            >
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
            <div className="hidden" aria-hidden="true">
              <input
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={companyWebsite}
                onChange={(e) => setCompanyWebsite(e.target.value)}
              />
            </div>

            <label className="block">
              <span className="mb-1 block text-[12.5px] font-bold text-ink-muted">
                What changed?
              </span>
              <select
                value={reason}
                onChange={(event) => {
                  const parsed = IssueReasonSchema.safeParse(
                    event.target.value,
                  );
                  if (parsed.success) {
                    setReason(parsed.data);
                  }
                }}
                className="w-full rounded-[10px] border border-hairline bg-canvas/50 px-3.5 py-2.5 text-[14px] text-ink focus:border-ink focus:bg-surface focus:outline-none"
              >
                {IssueReasonSchema.options.map((reasonKey) => (
                  <option key={reasonKey} value={reasonKey}>
                    {ISSUE_REASON_LABELS[reasonKey]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[12.5px] font-bold text-ink-muted">
                Details *
              </span>
              <textarea
                rows={3}
                required
                minLength={5}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="e.g. Closed on Tuesdays; dinner starts at 19:00."
                className="w-full rounded-[10px] border border-hairline bg-canvas/50 px-3.5 py-2.5 text-[14px] text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-surface focus:outline-none"
              />
            </label>

            {errorMessage ? (
              <p
                role="alert"
                className="rounded-[10px] border border-closed/30 bg-tint-terracotta px-3.5 py-2.5 text-[13px] font-semibold text-closed"
              >
                {errorMessage}
              </p>
            ) : null}

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-[12px] border border-hairline bg-surface px-4 py-2.5 text-[13.5px] font-bold text-ink-muted hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-[12px] bg-ink px-5 py-2.5 text-[13.5px] font-bold text-canvas hover:bg-ink/90 disabled:opacity-50"
              >
                {submitting ? "Sending..." : "Send report"}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
