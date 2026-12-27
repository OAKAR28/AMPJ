"use client";

import type { Place, PlaceReview } from "@/domain/entities/place.schema";
import { buildReviewAndMenuLinks } from "@/domain/services/mapLinks";
import type { LivePlaceMediaResult } from "@/infrastructure/providers/googlePlacesEnricher";
import {
  ArrowUpRight,
  Camera,
  Image as ImageIcon,
  MessageSquarePlus,
  Star,
  UtensilsCrossed,
} from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";

interface ReviewsAndMenuSectionProps {
  place: Place;
  liveMediaEnabled?: boolean;
  onOpenPhoto: (url: string, caption: string) => void;
  onLiveDataResolved?: (media: LivePlaceMediaResult | null) => void;
  onNotify?: (message: string) => void;
}

interface CommunityReviewsResponse {
  reviews?: PlaceReview[];
}

export function ReviewsAndMenuSection({
  place,
  liveMediaEnabled = false,
  onOpenPhoto,
  onLiveDataResolved,
  onNotify,
}: ReviewsAndMenuSectionProps) {
  const [liveMedia, setLiveMedia] = useState<LivePlaceMediaResult | null>(null);
  const [communityReviews, setCommunityReviews] = useState<PlaceReview[]>([]);
  const [loadingCommunity, setLoadingCommunity] = useState(true);
  const [formOpen, setFormOpen] = useState(false);

  const [authorName, setAuthorName] = useState("");
  const [rating, setRating] = useState(5);
  const [dishOrdered, setDishOrdered] = useState("");
  const [comment, setComment] = useState("");
  const [menuPhotoUrl, setMenuPhotoUrl] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const externalLinks = buildReviewAndMenuLinks(place);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingCommunity(true);
    setLiveMedia(null);
    onLiveDataResolved?.(null);

    async function load() {
      try {
        const reviewsPromise = fetch(
          `/api/v1/places/${encodeURIComponent(place.slug)}/reviews`,
          { signal: controller.signal },
        );
        const livePromise = liveMediaEnabled
          ? fetch(
              `/api/v1/places/${encodeURIComponent(place.slug)}/live-media`,
              { signal: controller.signal },
            )
          : Promise.resolve(null);

        const [reviewsRes, liveRes] = await Promise.all([
          reviewsPromise,
          livePromise,
        ]);

        if (reviewsRes.ok) {
          const data = (await reviewsRes.json()) as CommunityReviewsResponse;
          setCommunityReviews(Array.isArray(data.reviews) ? data.reviews : []);
        }

        if (liveRes?.ok) {
          const media = (await liveRes.json()) as LivePlaceMediaResult;
          setLiveMedia(media);
          onLiveDataResolved?.(media);
        }
      } catch {
        // Ignore aborted requests
      } finally {
        if (!controller.signal.aborted) {
          setLoadingCommunity(false);
        }
      }
    }

    void load();
    return () => controller.abort();
  }, [place.slug, liveMediaEnabled, onLiveDataResolved]);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    setSubmitting(true);
    setFormError(null);

    try {
      const response = await fetch(
        `/api/v1/places/${encodeURIComponent(place.slug)}/reviews`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            authorName,
            rating,
            dishOrdered: dishOrdered.trim() || undefined,
            comment,
            menuPhotoUrl: menuPhotoUrl.trim(),
            companyWebsite: companyWebsite || undefined,
          }),
        },
      );

      if (!response.ok) {
        const errPayload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setFormError(errPayload?.error ?? "Could not save note.");
        return;
      }

      const payload = (await response.json()) as { review: PlaceReview };
      setCommunityReviews((prev) => [payload.review, ...prev]);
      setAuthorName("");
      setRating(5);
      setDishOrdered("");
      setComment("");
      setMenuPhotoUrl("");
      setCompanyWebsite("");
      setFormOpen(false);
      onNotify?.("Tasting note added");
    } catch {
      setFormError("Network error. Please retry.");
    } finally {
      setSubmitting(false);
    }
  }

  const sharedMenuPhotos = communityReviews.filter(
    (review): review is PlaceReview & { menuPhotoUrl: string } =>
      typeof review.menuPhotoUrl === "string" && review.menuPhotoUrl.length > 0,
  );

  return (
    <section
      aria-label="Reviews and menu photos"
      className="space-y-4 rounded-[18px] border border-hairline bg-surface p-5 shadow-[0_8px_24px_rgba(80,55,20,0.06)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 shrink-0 rounded-full bg-saffron"
          />
          <h2 className="text-[14px] font-extrabold text-ink">
            Reviews &amp; menu photos
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setFormOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-[10px] border border-hairline bg-canvas px-3 py-1.5 text-[12.5px] font-bold text-ink transition-colors hover:border-ink/40"
        >
          <MessageSquarePlus
            className="h-3.5 w-3.5 shrink-0 text-restaurant"
            strokeWidth={1.75}
          />
          {formOpen ? "Close form" : "Add note"}
        </button>
      </div>

      {/* External verification links */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <a
          href={
            liveMedia?.googleMapsUri ??
            place.googleMapsUri ??
            externalLinks.googleMapsReviewsUrl
          }
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center justify-between gap-2 rounded-[12px] border border-hairline bg-canvas/70 px-3.5 py-2.5 text-left transition-colors hover:border-ink/40 hover:bg-canvas"
        >
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
              <Star
                className="h-3.5 w-3.5 shrink-0 text-saffron"
                strokeWidth={1.75}
              />
              Google reviews &amp; photos
            </p>
            <p className="mt-0.5 truncate text-[12px] text-ink-muted">
              Storefront photos and diner reviews
            </p>
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-subtle group-hover:text-ink" />
        </a>

        <a
          href={
            place.externalLinks.menuUrl ?? externalLinks.menuPhotosSearchUrl
          }
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center justify-between gap-2 rounded-[12px] border border-hairline bg-canvas/70 px-3.5 py-2.5 text-left transition-colors hover:border-ink/40 hover:bg-canvas"
        >
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
              <UtensilsCrossed
                className="h-3.5 w-3.5 shrink-0 text-market"
                strokeWidth={1.75}
              />
              {place.externalLinks.menuUrl ? "Official menu" : "Menu & dishes"}
            </p>
            <p className="mt-0.5 truncate text-[12px] text-ink-muted">
              {place.externalLinks.menuUrl
                ? "Published venue menu page"
                : "Search recent menu and dish shots"}
            </p>
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-subtle group-hover:text-ink" />
        </a>
      </div>

      {/* Live Google Places gallery & reviews */}
      {liveMedia?.configured &&
      (liveMedia.photos.length > 0 || liveMedia.reviews.length > 0) ? (
        <div className="space-y-3 border-t border-hairline pt-3.5">
          {liveMedia.rating !== null ? (
            <div className="flex flex-wrap items-center gap-2 text-[13px] font-bold text-ink">
              <span className="inline-flex items-center gap-1 rounded-full bg-tint-honey px-2.5 py-0.5 tabular-nums">
                <Star
                  className="h-3.5 w-3.5 text-saffron"
                  fill="currentColor"
                />
                {liveMedia.rating.toFixed(1)}
              </span>
              {liveMedia.userRatingCount !== null ? (
                <span className="font-normal text-ink-muted tabular-nums">
                  {liveMedia.userRatingCount.toLocaleString("en-US")} verified
                  Google reviews
                </span>
              ) : null}
            </div>
          ) : null}

          {liveMedia.photos.length > 0 ? (
            <div className="space-y-2">
              <p className="text-[12px] font-bold text-ink-muted">
                Venue &amp; dish gallery
              </p>
              <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                {liveMedia.photos.map((photo) => (
                  <button
                    key={photo.url}
                    type="button"
                    onClick={() =>
                      onOpenPhoto(
                        photo.url,
                        photo.attribution
                          ? `${place.name} · Photo by ${photo.attribution}`
                          : `${place.name} · Verified Google venue photo`,
                      )
                    }
                    className="group relative h-[92px] w-[124px] shrink-0 overflow-hidden rounded-[12px] border border-hairline bg-brief"
                  >
                    <img
                      src={photo.url}
                      alt={`${place.name} venue`}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {liveMedia.reviews.length > 0 ? (
            <div className="space-y-2">
              {liveMedia.reviews.slice(0, 3).map((review, index) => (
                <div
                  key={`${review.authorName}-${index}`}
                  className="rounded-[12px] border border-hairline bg-canvas/50 p-3.5 text-[13px] leading-[1.5]"
                >
                  <div className="flex items-center justify-between gap-2 text-[12px] text-ink-subtle">
                    <span className="font-bold text-ink">
                      {review.authorName}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Star
                        className="h-3 w-3 text-saffron"
                        fill="currentColor"
                      />
                      {review.rating}/5 · {review.relativeTime}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-3 text-ink-muted">
                    {review.text}
                  </p>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Inline Friend Tasting Note Form */}
      {formOpen ? (
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-[14px] border border-hairline bg-canvas/60 p-4"
        >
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
            <div>
              <label
                htmlFor="review-author"
                className="mb-1 block text-[12px] font-bold text-ink-muted"
              >
                Your name *
              </label>
              <input
                id="review-author"
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={authorName}
                onChange={(event) => setAuthorName(event.target.value)}
                placeholder="e.g. Marco / Lin"
                className="w-full rounded-[10px] border border-hairline bg-surface px-3 py-2 text-[13.5px] text-ink focus:border-ink focus:outline-none"
              />
            </div>

            <div>
              <span className="mb-1 block text-[12px] font-bold text-ink-muted">
                Rating *
              </span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setRating(value)}
                    aria-label={`Rate ${value} out of 5`}
                    className={`inline-flex h-9 w-9 items-center justify-center rounded-[10px] border transition-colors ${
                      value <= rating
                        ? "border-saffron bg-tint-honey text-saffron"
                        : "border-hairline bg-surface text-ink-subtle hover:text-ink"
                    }`}
                  >
                    <Star
                      className="h-4 w-4"
                      fill={value <= rating ? "currentColor" : "none"}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="review-dish"
              className="mb-1 block text-[12px] font-bold text-ink-muted"
            >
              {place.kind === "restaurant"
                ? "What did you order? (optional)"
                : "What did you buy? (optional)"}
            </label>
            <input
              id="review-dish"
              type="text"
              maxLength={120}
              value={dishOrdered}
              onChange={(event) => setDishOrdered(event.target.value)}
              placeholder={
                place.kind === "restaurant"
                  ? "e.g. Pork jiaozi, Dan dan noodles (€11)"
                  : "e.g. Fresh bok choy, frozen sliced lamb"
              }
              className="w-full rounded-[10px] border border-hairline bg-surface px-3 py-2 text-[13.5px] text-ink focus:border-ink focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="review-comment"
              className="mb-1 block text-[12px] font-bold text-ink-muted"
            >
              Note *
            </label>
            <textarea
              id="review-comment"
              required
              rows={2}
              minLength={5}
              maxLength={600}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Portion size, spice level, queue wait, or prices..."
              className="w-full rounded-[10px] border border-hairline bg-surface px-3 py-2 text-[13.5px] text-ink focus:border-ink focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="review-menu-photo"
              className="mb-1 flex items-center gap-1 text-[12px] font-bold text-ink-muted"
            >
              <Camera className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
              Menu or dish photo URL (https, optional)
            </label>
            <input
              id="review-menu-photo"
              type="url"
              value={menuPhotoUrl}
              onChange={(event) => setMenuPhotoUrl(event.target.value)}
              placeholder="https://..."
              className="w-full rounded-[10px] border border-hairline bg-surface px-3 py-2 text-[13.5px] text-ink focus:border-ink focus:outline-none"
            />
          </div>

          {formError ? (
            <p className="rounded-[10px] border border-closed/30 bg-tint-terracotta px-3 py-2 text-[12.5px] font-semibold text-closed">
              {formError}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-[10px] border border-hairline bg-surface px-3.5 py-2 text-[12.5px] font-bold text-ink-muted hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-[10px] bg-ink px-4 py-2 text-[12.5px] font-bold text-canvas disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Post note"}
            </button>
          </div>
        </form>
      ) : null}

      {/* Shared Menu Photos */}
      {sharedMenuPhotos.length > 0 ? (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-[12px] font-bold text-ink-muted">
            <ImageIcon
              className="h-3.5 w-3.5 shrink-0 text-market"
              strokeWidth={1.5}
            />
            Friend menu &amp; dish photos ({sharedMenuPhotos.length})
          </p>
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
            {sharedMenuPhotos.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() =>
                  onOpenPhoto(
                    entry.menuPhotoUrl,
                    `${place.name} · Shared by ${entry.authorName}${entry.dishOrdered ? ` (${entry.dishOrdered})` : ""}`,
                  )
                }
                className="group relative h-[84px] w-[112px] shrink-0 overflow-hidden rounded-[12px] border border-hairline bg-brief"
              >
                <img
                  src={entry.menuPhotoUrl}
                  alt={`${place.name} shared by ${entry.authorName}`}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Friend Notes List */}
      {!loadingCommunity && communityReviews.length > 0 ? (
        <div className="space-y-2.5 border-t border-hairline pt-3">
          <p className="text-[12px] font-bold text-ink-muted">
            Friend notes ({communityReviews.length})
          </p>
          {communityReviews.map((review) => (
            <div
              key={review.id}
              className="rounded-[12px] border border-hairline bg-canvas/50 p-3.5 text-[13px] leading-[1.5]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-subtle">
                <span className="font-bold text-ink">{review.authorName}</span>
                <span className="inline-flex items-center gap-1 font-bold text-ink tabular-nums">
                  <Star
                    className="h-3.5 w-3.5 text-saffron"
                    fill="currentColor"
                  />
                  {review.rating}/5
                </span>
              </div>
              {review.dishOrdered ? (
                <p className="mt-1 text-[12px] font-bold text-open">
                  Ordered: {review.dishOrdered}
                </p>
              ) : null}
              <p className="mt-1 text-ink-muted">{review.comment}</p>
            </div>
          ))}
        </div>
      ) : !loadingCommunity &&
        (!liveMedia?.configured || liveMedia.reviews.length === 0) ? (
        <p className="text-[13px] leading-[1.5] text-ink-muted">
          No friend notes yet. Open{" "}
          <span className="font-bold text-ink">
            Google reviews &amp; photos
          </span>{" "}
          above or add your own tasting note.
        </p>
      ) : null}
    </section>
  );
}
