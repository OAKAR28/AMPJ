"use client";

import type { Place } from "@/domain/entities/place.schema";
import { useState } from "react";
import { PlacePlateIllustration } from "./PlacePlateIllustration";

interface PlaceThumbnailProps {
  place: Place;
}

export function PlaceThumbnail({ place }: PlaceThumbnailProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage =
    place.thumbnailUrl !== null && failedSrc !== place.thumbnailUrl;

  return (
    <div className="relative h-[84px] w-[84px] shrink-0 overflow-hidden rounded-[10px] border border-hairline bg-brief">
      {showImage ? (
        <img
          src={place.thumbnailUrl ?? undefined}
          alt={place.name}
          loading="lazy"
          onError={() => setFailedSrc(place.thumbnailUrl)}
          className="h-full w-full object-cover"
        />
      ) : (
        <PlacePlateIllustration place={place} className="h-full w-full" />
      )}
    </div>
  );
}
