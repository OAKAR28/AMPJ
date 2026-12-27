"use client";

import {
  type Coordinates,
  type GeocodeSuggestion,
  GeocodeSuggestionSchema,
  ZONE_LABELS,
  type Zone,
  ZoneSchema,
} from "@/domain/entities/place.schema";
import { useAnimatedPresence } from "@/features/ui/useAnimatedPresence";
import { Check, MapPin, ShieldCheck, X } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";

interface SuggestPlaceModalProps {
  open: boolean;
  onClose: () => void;
}

interface SubmissionSuccess {
  id: string;
  name: string;
}

export function SuggestPlaceModal({ open, onClose }: SuggestPlaceModalProps) {
  const [kind, setKind] = useState<"restaurant" | "market">("restaurant");
  const [name, setName] = useState("");
  const [nativeName, setNativeName] = useState("");
  const [submitterName, setSubmitterName] = useState("");
  const [zone, setZone] = useState<Zone>("paolo-sarpi");
  const [address, setAddress] = useState("");
  const [pinnedCoords, setPinnedCoords] = useState<Coordinates | null>(null);
  const [suggestions, setSuggestions] = useState<GeocodeSuggestion[]>([]);
  const [searchingAddress, setSearchingAddress] = useState(false);
  const [specialty, setSpecialty] = useState("");
  const [openingHoursNote, setOpeningHoursNote] = useState("");
  const [websiteOrLink, setWebsiteOrLink] = useState("");
  const [submitterNote, setSubmitterNote] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [created, setCreated] = useState<SubmissionSuccess | null>(null);

  const { renderedValue: isMounted, isExiting } = useAnimatedPresence(
    open ? true : null,
    180,
  );

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || pinnedCoords !== null || address.trim().length < 3) {
      setSuggestions([]);
      setSearchingAddress(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchingAddress(true);
      try {
        const res = await fetch(
          `/api/v1/geocode?q=${encodeURIComponent(address.trim())}`,
          { signal: controller.signal },
        );
        if (!res.ok) {
          setSuggestions([]);
          return;
        }
        const payload: unknown = await res.json();
        if (
          typeof payload === "object" &&
          payload !== null &&
          "results" in payload &&
          Array.isArray(payload.results)
        ) {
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
      } finally {
        setSearchingAddress(false);
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [address, open, pinnedCoords]);

  if (!isMounted) {
    return null;
  }

  function resetAndClose(): void {
    setErrorMessage(null);
    setCreated(null);
    setName("");
    setNativeName("");
    setSubmitterName("");
    setAddress("");
    setPinnedCoords(null);
    setSuggestions([]);
    setSpecialty("");
    setOpeningHoursNote("");
    setWebsiteOrLink("");
    setSubmitterNote("");
    setConsentAccepted(false);
    setCompanyWebsite("");
    onClose();
  }

  function handleSelectSuggestion(item: GeocodeSuggestion): void {
    setAddress(item.address);
    setZone(item.zone);
    setPinnedCoords(item.coordinates);
    setSuggestions([]);
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/v1/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          name,
          nativeName: nativeName.trim() || undefined,
          submitterName: submitterName.trim() || undefined,
          zone,
          address,
          coordinates: pinnedCoords ?? undefined,
          specialty,
          openingHoursNote: openingHoursNote.trim() || undefined,
          websiteOrLink: websiteOrLink.trim() || undefined,
          submitterNote: submitterNote.trim() || undefined,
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
            : "Could not submit listing. Check required fields.";
        setErrorMessage(message);
        return;
      }

      if (
        typeof payload === "object" &&
        payload !== null &&
        "id" in payload &&
        typeof payload.id === "string"
      ) {
        setCreated({ id: payload.id, name: name.trim() });
      }
    } catch {
      setErrorMessage("Network error while sending submission.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog
      open
      aria-modal="true"
      aria-labelledby="suggest-place-title"
      className={`fixed inset-0 z-50 m-0 flex h-full w-full max-w-none max-h-none items-end justify-center border-0 bg-[var(--theme-backdrop)] p-0 sm:items-center sm:p-4 ${
        isExiting ? "animate-fade-out" : "animate-fade-in"
      }`}
    >
      <button
        type="button"
        aria-label="Dismiss suggestion form"
        onClick={resetAndClose}
        className="fixed inset-0 cursor-default bg-transparent"
      />
      <div
        className={`glass-elevated relative z-10 max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[18px] sm:rounded-[18px] ${
          isExiting ? "animate-zoom-out" : "animate-zoom-in"
        }`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-hairline bg-canvas px-5 py-4">
          <div>
            <p className="text-[12.5px] font-semibold text-restaurant">
              Friend submission
            </p>
            <h2
              id="suggest-place-title"
              className="text-[18px] font-bold text-ink"
            >
              Add an Asian spot in Milan
            </h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close suggestion form"
            className="rounded-[10px] border border-hairline bg-surface p-2 text-ink hover:border-ink/40"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        {created ? (
          <div className="space-y-4 p-6">
            <div className="flex items-start gap-3 rounded-[14px] border border-open/30 bg-tint-sage p-4 text-open">
              <Check className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2} />
              <div className="space-y-1 text-[14px] text-ink">
                <p className="font-bold">Sent for approval: {created.name}</p>
                <p className="text-[13px] text-ink-muted">
                  It will appear on the map once verified in the moderation
                  queue. Ref: <span className="font-mono">{created.id}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={resetAndClose}
              className="w-full rounded-[12px] bg-ink px-4 py-3 text-[14px] font-bold text-canvas"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
            {/* Hidden honeypot against automated spam bots */}
            <div className="hidden" aria-hidden="true">
              <label>
                Company website
                <input
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={companyWebsite}
                  onChange={(e) => setCompanyWebsite(e.target.value)}
                />
              </label>
            </div>

            <div>
              <span className="mb-1.5 block text-[12.5px] font-bold text-ink-muted">
                Category
              </span>
              <div className="grid grid-cols-2 gap-2 rounded-[12px] bg-brief p-1">
                <button
                  type="button"
                  onClick={() => setKind("restaurant")}
                  className={`rounded-[9px] py-2 text-[13.5px] font-bold transition-colors ${
                    kind === "restaurant"
                      ? "bg-restaurant text-on-restaurant"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  Asian restaurant
                </button>
                <button
                  type="button"
                  onClick={() => setKind("market")}
                  className={`rounded-[9px] py-2 text-[13.5px] font-semibold transition-colors ${
                    kind === "market"
                      ? "bg-market text-on-market"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  Asian market
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-bold text-ink-muted">
                  Place name *
                </span>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Trattoria Hua Cheng"
                  className="w-full rounded-[10px] border border-hairline bg-canvas/50 px-3.5 py-2.5 text-[14px] text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-surface focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[12.5px] font-bold text-ink-muted">
                  Your name (optional)
                </span>
                <input
                  type="text"
                  value={submitterName}
                  onChange={(event) => setSubmitterName(event.target.value)}
                  placeholder="e.g. Oakar / Marco"
                  className="w-full rounded-[10px] border border-hairline bg-canvas/50 px-3.5 py-2.5 text-[14px] text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-surface focus:outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-bold text-ink-muted">
                  Native script (optional)
                </span>
                <input
                  type="text"
                  value={nativeName}
                  onChange={(event) => setNativeName(event.target.value)}
                  placeholder="e.g. 华城饭店"
                  className="w-full rounded-[10px] border border-hairline bg-canvas/50 px-3.5 py-2.5 text-[14px] text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-surface focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[12.5px] font-bold text-ink-muted">
                  Milan district *
                </span>
                <select
                  value={zone}
                  onChange={(event) => {
                    const parsed = ZoneSchema.safeParse(event.target.value);
                    if (parsed.success) {
                      setZone(parsed.data);
                    }
                  }}
                  className="w-full rounded-[10px] border border-hairline bg-canvas/50 px-3.5 py-2.5 text-[14px] text-ink focus:border-ink focus:bg-surface focus:outline-none"
                >
                  {ZoneSchema.options.map((zoneKey) => (
                    <option key={zoneKey} value={zoneKey}>
                      {ZONE_LABELS[zoneKey]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Address field with live Photon + Nominatim Milan autocomplete */}
            <div className="relative">
              <label className="block">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[12.5px] font-bold text-ink-muted">
                    Milan street address *
                  </span>
                  {searchingAddress ? (
                    <span className="text-[11.5px] text-ink-subtle">
                      Searching Milan...
                    </span>
                  ) : pinnedCoords ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-open tabular-nums">
                      <MapPin className="h-3 w-3" />
                      {pinnedCoords.lat.toFixed(5)},{" "}
                      {pinnedCoords.lng.toFixed(5)}
                    </span>
                  ) : null}
                </div>
                <input
                  type="text"
                  required
                  minLength={5}
                  value={address}
                  onChange={(event) => {
                    setAddress(event.target.value);
                    setPinnedCoords(null);
                  }}
                  placeholder="Start typing e.g. Via Paolo Sarpi 15"
                  className="w-full rounded-[10px] border border-hairline bg-canvas/50 px-3.5 py-2.5 text-[14px] text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-surface focus:outline-none"
                />
              </label>

              {suggestions.length > 0 ? (
                <ul className="absolute left-0 right-0 top-full z-20 mt-1.5 max-h-48 overflow-y-auto divide-y divide-hairline rounded-[12px] border border-hairline bg-surface shadow-[var(--theme-shadow-floating)]">
                  {suggestions.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectSuggestion(item)}
                        className="flex w-full items-start justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-canvas"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-semibold text-ink">
                            {item.label}
                          </p>
                          <p className="text-[11.5px] text-ink-subtle">
                            {ZONE_LABELS[item.zone]}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-[10.5px] text-ink-subtle tabular-nums">
                          {item.coordinates.lat.toFixed(4)},
                          {item.coordinates.lng.toFixed(4)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            <label className="block">
              <span className="mb-1 block text-[12.5px] font-bold text-ink-muted">
                What is it known for? *
              </span>
              <input
                type="text"
                required
                minLength={5}
                value={specialty}
                onChange={(event) => setSpecialty(event.target.value)}
                placeholder={
                  kind === "restaurant"
                    ? "e.g. Hand-pulled beef noodles, dry-pot Sichuan dishes"
                    : "e.g. Fresh Thai herbs, Filipino groceries, frozen hotpot cuts"
                }
                className="w-full rounded-[10px] border border-hairline bg-canvas/50 px-3.5 py-2.5 text-[14px] text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-surface focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-bold text-ink-muted">
                  Opening hours (optional)
                </span>
                <input
                  type="text"
                  value={openingHoursNote}
                  onChange={(event) => setOpeningHoursNote(event.target.value)}
                  placeholder="e.g. Tue–Sun 12:00–15:00, 18:30–23:00"
                  className="w-full rounded-[10px] border border-hairline bg-canvas/50 px-3.5 py-2.5 text-[13.5px] text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-surface focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[12.5px] font-bold text-ink-muted">
                  HTTPS link (optional)
                </span>
                <input
                  type="url"
                  value={websiteOrLink}
                  onChange={(event) => setWebsiteOrLink(event.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-[10px] border border-hairline bg-canvas/50 px-3.5 py-2.5 text-[13.5px] text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-surface focus:outline-none"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-[12.5px] font-bold text-ink-muted">
                Practical tip (optional)
              </span>
              <textarea
                rows={2}
                value={submitterNote}
                onChange={(event) => setSubmitterNote(event.target.value)}
                placeholder="Closed days, cash tips, or favorite dish"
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
              Every submission is security-checked and verified before
              publishing.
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
                onClick={resetAndClose}
                className="btn-glass-hover inline-flex h-10 items-center rounded-[10px] px-4 text-[13.5px] font-semibold text-ink-muted hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-accent-glow inline-flex h-10 items-center rounded-[10px] px-5 text-[13.5px] font-semibold disabled:opacity-50 whitespace-nowrap"
              >
                {submitting ? "Sending..." : "Submit for review"}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
