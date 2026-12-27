"use client";

import {
  type MapLinkTargetPlace,
  type NativeDirectionsTarget,
  getNativeDirectionsTarget,
} from "@/domain/services/mapLinks";

/**
 * Hands off directly to the user's device OS with zero custom app-chooser modal:
 * - Android: fires `geo:` URI -> native Android "Open with..." popup every time.
 * - iOS: hands off directly to Apple Maps universal link.
 * - Desktop: opens Google Maps walking directions cleanly in a new tab without
 *   navigating away from the current tab.
 */
export function openNativeDirections(
  place: MapLinkTargetPlace,
): NativeDirectionsTarget | null {
  if (typeof window === "undefined") {
    return null;
  }

  const target = getNativeDirectionsTarget(
    place,
    window.navigator.userAgent,
    window.navigator.maxTouchPoints ?? 0,
  );

  if (!target.external) {
    window.location.href = target.href;
    return target;
  }

  // Synthetic <a rel="noopener noreferrer" target="_blank"> opens a new tab
  // reliably without the HTML-spec `window.open(..., "noopener") === null` trap.
  const anchor = document.createElement("a");
  anchor.href = target.href;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  return target;
}
