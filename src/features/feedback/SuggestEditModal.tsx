"use client";

import {
  type Coordinates,
  type GeocodeSuggestion,
  GeocodeSuggestionSchema,
  type Place,
  type PriceTier,
  ZONE_LABELS,
  type Zone,
  ZoneSchema,
} from "@/domain/entities/place.schema";
import { useAnimatedPresence } from "@/features/ui/useAnimatedPresence";
import { Check, MapPin, ShieldCheck, X } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";

interface SuggestEditModalProps {
  place: Place | null;
  onClose: () => void;
}

export function SuggestEditModal({ place, onClose }: SuggestEditModalProps) {
  const [submittedBy, setSubmittedBy] = useState("");
  const [proposedName, setProposedName] = useState("");
  const [proposedAddress, setProposedAddress] = useState("");
  const [proposedZone, setProposedZone] = useState<Zone>("paolo-sarpi");
  const [proposedCoords, setProposedCoords] = useState<Coordinates | null>(
    null,
  );
  const [suggestions, setSuggestions] = useState<GeocodeSuggestion[]>([]);
  const [proposedHoursNote, setProposedHoursNote] = useState("");
  const [proposedPriceTier, setProposedPriceTier] = useState<PriceTier>(2);
  const [proposedPhotoUrl, setProposedPhotoUrl] = useState("");
  const [proposedMenuUrl, setProposedMenuUrl] = useState("");
  const [markPermanentlyClosed, setMarkPermanentlyClosed] = useState(false);
  const [markNonAsian, setMarkNonAsian] = useState(false);
  const [reason, setReason] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);

  const { renderedValue: renderedPlace, isExiting } = useAnimatedPresence(
    place,
    180,
  );

  const placeId = place?.id ?? null;
  const placeRef = useRef<Place | null>(place);
  placeRef.current = place;

  // Reset form fields ONLY when opening a different place (never on parent clock re-renders)
  useEffect(() => {
    const target = placeRef.current;
    if (!target || !placeId) {
      return;
    }
    setSubmittedBy("");
    setProposedName(target.name);
    setProposedAddress(target.address);
    setProposedZone(target.zone);
    setProposedCoords(null);
    setSuggestions([]);
    setProposedHoursNote("");
    setProposedPriceTier(target.priceTier);
    setProposedPhotoUrl("");
    setProposedMenuUrl(target.externalLinks.menuUrl ?? "");
    setMarkPermanentlyClosed(false);
    setMarkNonAsian(false);
    setReason("");
    setConsentAccepted(false);
    setCompanyWebsite("");
    setErrorMessage(null);
    setCreatedId(null);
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

  useEffect(() => {
    if (
      !place ||
      proposedCoords !== null ||
      proposedAddress.trim() === place.address ||
      proposedAddress.trim().length < 3
    ) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/v1/geocode?q=${encodeURIComponent(proposedAddress.trim())}`,
          { signal: controller.signal },
        );
        if (!res.ok) return;
        const payload = (await res.json()) as { results?: unknown[] };
        if (Array.isArray(payload.results)) {
          const valid = payload.results
            .map((item) => GeocodeSuggestionSchema.safeParse(item))
            .filter(
              (r): r is { success: true; data: GeocodeSuggestion } => r.success,
            )
            .map((r) => r.data);
          setSuggestions(valid);
        }
      } catch {
        // Ignore aborted lookups
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [place, proposedAddress, proposedCoords]);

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
      const response = await fetch(
        `/api/v1/places/${encodeURIComponent(place.slug)}/edits`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            submittedBy: submittedBy.trim() || undefined,
            proposedName:
              proposedName.trim() !== place.name
                ? proposedName.trim()
                : undefined,
            proposedAddress:
              proposedAddress.trim() !== place.address
                ? proposedAddress.trim()
                : undefined,
            proposedZone:
              proposedZone !== place.zone ? proposedZone : undefined,
            proposedCoordinates: proposedCoords ?? undefined,
            proposedHoursNote: proposedHoursNote.trim() || undefined,
            proposedPriceTier:
              proposedPriceTier !== place.priceTier
                ? proposedPriceTier
                : undefined,
            proposedPhotoUrl: proposedPhotoUrl.trim() || undefined,
            proposedMenuUrl:
              proposedMenuUrl.trim() &&
              proposedMenuUrl.trim() !== (place.externalLinks.menuUrl ?? "")
                ? proposedMenuUrl.trim()
                : undefined,
            markPermanentlyClosed: markPermanentlyClosed || undefined,
            markNonAsian: markNonAsian || undefined,
            reason,
            companyWebsite: companyWebsite || undefined,
          }),
        },
      );

      const payload = (await response.json().catch(() => null)) as {
        id?: string;
        error?: string;
      } | null;

      if (!response.ok) {
        setErrorMessage(
          payload?.error ?? "Could not send edit proposal. Check your fields.",
        );
        return;
      }
      setCreatedId(payload?.id ?? "queued");
    } catch {
      setErrorMessage("Network error while sending edit proposal.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog
      open
      aria-modal="true"
      aria-labelledby="suggest-edit-title"
      className={`fixed inset-0 z-50 m-0 flex h-full w-full max-w-none max-h-none items-end justify-center border-0 bg-[var(--theme-backdrop)] p-0 sm:items-center sm:p-4 ${
        isExiting ? "animate-fade-out" : "animate-fade-in"
      }`}
    >
      <button
        type="button"
        aria-label="Dismiss edit form"
        onClick={onClose}
        className="fixed inset-0 cursor-default bg-transparent"
      />
      <div
        className={`glass-elevated relative z-10 max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[18px] sm:rounded-[18px] ${
          isExiting ? "animate-zoom-out" : "animate-zoom-in"
        }`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-hairline bg-canvas px-5 py-4">
          <div className="min-w-0">
            <p className="text-[12.5px] font-semibold text-restaurant">
              Suggest an edit
            </p>
            <h2
              id="suggest-edit-title"
              className="truncate text-[18px] font-bold text-ink"
            >
              {renderedPlace.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit form"
            className="rounded-[10px] border border-hairline bg-surface p-2 text-ink hover:border-ink/40"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        {createdId ? (
          <div className="space-y-4 p-6">
            <div className="flex items-start gap-3 rounded-[14px] border border-open/30 bg-tint-sage p-4 text-open">
              <Check className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2} />
              <div className="space-y-1 text-[14px] text-ink">
                <p className="font-bold">Edit queued for approval</p>
                <p className="text-[13px] text-ink-muted">
                  Your proposed update for {renderedPlace.name} will go live
                  once checked in the Control Space. Ref:{" "}
                  <span className="font-mono">{createdId}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-[12px] bg-ink px-4 py-3 text-[14px] font-bold text-canvas"
            >
              Done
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-bold text-ink-muted">
                  Updated name
                </span>
                <input
                  type="text"
                  value={proposedName}
                  onChange={(e) => setProposedName(e.target.value)}
                  className="w-full rounded-[10px] border border-hairline bg-canvas/50 px-3.5 py-2.5 text-[14px] text-ink focus:border-ink focus:bg-surface focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[12.5px] font-bold text-ink-muted">
                  Your name (optional)
                </span>
                <input
                  type="text"
                  value={submittedBy}
                  onChange={(e) => setSubmittedBy(e.target.value)}
                  placeholder="e.g. Oakar / Lin"
                  className="w-full rounded-[10px] border border-hairline bg-canvas/50 px-3.5 py-2.5 text-[14px] text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-surface focus:outline-none"
                />
              </label>
            </div>

            <div className="relative">
              <label className="block">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[12.5px] font-bold text-ink-muted">
                    Street address
                  </span>
                  {proposedCoords ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-open tabular-nums">
                      <MapPin className="h-3 w-3" />
                      {proposedCoords.lat.toFixed(5)},{" "}
                      {proposedCoords.lng.toFixed(5)}
                    </span>
                  ) : null}
                </div>
                <input
                  type="text"
                  value={proposedAddress}
                  onChange={(e) => {
                    setProposedAddress(e.target.value);
                    setProposedCoords(null);
                  }}
                  className="w-full rounded-[10px] border border-hairline bg-canvas/50 px-3.5 py-2.5 text-[14px] text-ink focus:border-ink focus:bg-surface focus:outline-none"
                />
              </label>

              {suggestions.length > 0 ? (
                <ul className="absolute left-0 right-0 top-full z-20 mt-1.5 max-h-44 overflow-y-auto divide-y divide-hairline rounded-[12px] border border-hairline bg-surface shadow-[var(--theme-shadow-floating)]">
                  {suggestions.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setProposedAddress(item.address);
                          setProposedZone(item.zone);
                          setProposedCoords(item.coordinates);
                          setSuggestions([]);
                        }}
                        className="block w-full px-3.5 py-2 text-left text-[13px] font-medium text-ink hover:bg-canvas"
                      >
                        {item.label}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-bold text-ink-muted">
                  District
                </span>
                <select
                  value={proposedZone}
                  onChange={(e) => {
                    const parsed = ZoneSchema.safeParse(e.target.value);
                    if (parsed.success) setProposedZone(parsed.data);
                  }}
                  className="w-full rounded-[10px] border border-hairline bg-canvas/50 px-3.5 py-2.5 text-[14px] text-ink focus:border-ink focus:bg-surface focus:outline-none"
                >
                  {ZoneSchema.options.map((zKey) => (
                    <option key={zKey} value={zKey}>
                      {ZONE_LABELS[zKey]}
                    </option>
                  ))}
                </select>
              </label>

              <div>
                <span className="mb-1 block text-[12.5px] font-bold text-ink-muted">
                  Price tier
                </span>
                <div className="grid grid-cols-3 gap-1.5 rounded-[10px] bg-brief p-1">
                  {([1, 2, 3] as const).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setProposedPriceTier(tier)}
                      className={`rounded-[7px] py-1.5 text-[13px] font-bold ${
                        proposedPriceTier === tier
                          ? "bg-ink text-canvas"
                          : "text-ink-muted hover:text-ink"
                      }`}
                    >
                      {"€".repeat(tier)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <label className="block">
              <span className="mb-1 block text-[12.5px] font-bold text-ink-muted">
                Correct opening hours (optional)
              </span>
              <input
                type="text"
                value={proposedHoursNote}
                onChange={(e) => setProposedHoursNote(e.target.value)}
                placeholder="e.g. Closed Mondays; Tue–Sun 12:00–15:00, 18:30–22:30"
                className="w-full rounded-[10px] border border-hairline bg-canvas/50 px-3.5 py-2.5 text-[13.5px] text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-surface focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-bold text-ink-muted">
                  Venue photo URL (https)
                </span>
                <input
                  type="url"
                  value={proposedPhotoUrl}
                  onChange={(e) => setProposedPhotoUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-[10px] border border-hairline bg-canvas/50 px-3.5 py-2 text-[13px] text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-surface focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[12.5px] font-bold text-ink-muted">
                  Menu URL (https)
                </span>
                <input
                  type="url"
                  value={proposedMenuUrl}
                  onChange={(e) => setProposedMenuUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-[10px] border border-hairline bg-canvas/50 px-3.5 py-2 text-[13px] text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-surface focus:outline-none"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-4 rounded-[12px] border border-hairline bg-canvas/60 px-3.5 py-3 text-[13px] font-semibold text-ink">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={markPermanentlyClosed}
                  onChange={(e) => setMarkPermanentlyClosed(e.target.checked)}
                />
                Permanently closed
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={markNonAsian}
                  onChange={(e) => setMarkNonAsian(e.target.checked)}
                />
                Not an Asian spot (remove)
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-[12.5px] font-bold text-ink-muted">
                Why is this edit needed? *
              </span>
              <textarea
                rows={2}
                required
                minLength={5}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Walked past yesterday — new door hours posted on window."
                className="w-full rounded-[10px] border border-hairline bg-canvas/50 px-3.5 py-2.5 text-[14px] text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-surface focus:outline-none"
              />
            </label>

            <label className="flex items-start gap-2.5 rounded-[10px] border border-hairline bg-canvas/50 px-3.5 py-2.5 text-[12px] leading-snug text-ink-muted">
              <input
                type="checkbox"
                required
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-0.5 shrink-0"
              />
              <span>
                I confirm I am at least 14 years old in Italy (or 16 in the EU /
                have guardian consent) and agree to the{" "}
                <Link
                  href="/legal"
                  className="font-semibold text-ink underline underline-offset-4"
                >
                  Privacy &amp; Legal Notice
                </Link>
                .
              </span>
            </label>

            <p className="flex items-center gap-2 text-[12px] text-ink-subtle">
              <ShieldCheck
                className="h-4 w-4 shrink-0 text-market"
                strokeWidth={1.5}
              />
              Reviewed in the Control Space before updating the live listing.
            </p>

            {errorMessage ? (
              <p
                role="alert"
                className="rounded-[10px] border border-closed/30 bg-tint-terracotta px-3.5 py-2.5 text-[13px] font-semibold text-closed"
              >
                {errorMessage}
              </p>
            ) : null}

            <div className="flex justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="btn-glass-hover inline-flex h-10 items-center rounded-[10px] px-4 text-[13.5px] font-semibold text-ink-muted hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-accent-glow inline-flex h-10 items-center rounded-[10px] px-5 text-[13.5px] font-semibold disabled:opacity-50 whitespace-nowrap"
              >
                {submitting ? "Sending..." : "Send edit for review"}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
