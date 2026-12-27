"use client";

import { type Place, ZONE_CODES } from "@/domain/entities/place.schema";
import { useState } from "react";
import { PlacePlateIllustration } from "./PlacePlateIllustration";

interface PlaceThumbnailProps {
  place: Place;
}

export function PlaceThumbnail({ place }: PlaceThumbnailProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage =
    place.thumbnailUrl !== null && failedSrc !== place.thumbnailUrl;
  const accentDot = place.kind === "restaurant" ? "bg-restaurant" : "bg-market";
  const zoneCode = ZONE_CODES[place.zone];

  return (
    <div className="relative h-[84px] w-[84px] shrink-0 overflow-hidden rounded-[12px] border border-hairline bg-brief">
      {showImage ? (
        <>
          <img
            src={place.thumbnailUrl ?? undefined}
            alt={place.name}
            loading="lazy"
            onError={() => setFailedSrc(place.thumbnailUrl)}
            className="h-full w-full object-cover"
          />
          <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-ink/85 px-1.5 py-0.5 font-mono text-[9px] font-medium text-canvas">
            <span className={`h-1.5 w-1.5 rounded-full ${accentDot}`} />
            {zoneCode}
          </span>
        </>
      ) : (
        <div className="flex h-full w-full flex-col justify-between">
          <div className="flex-1 overflow-hidden">
            <PlacePlateIllustration place={place} className="h-full w-full" />
          </div>
          <div className="flex items-center justify-between border-t border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[9px] font-medium text-ink-muted">
            <span>{zoneCode}</span>
            <span>{place.kind === "restaurant" ? "Rest" : "Mkt"}</span>
          </div>
        </div>
      )}
    </div>
  );
}
