import type { Place } from "../entities/place.schema";

export type MapLinkTargetPlace = Pick<
  Place,
  "name" | "address" | "coordinates"
>;

export type DeviceMapPlatform = "android" | "ios" | "desktop";

export type MapProviderId = "google" | "apple" | "waze" | "geo" | "osm";

export const MAP_PROVIDER_IDS: readonly MapProviderId[] = [
  "google",
  "apple",
  "waze",
  "geo",
  "osm",
] as const;

export const MAP_PROVIDER_LABELS: Record<MapProviderId, string> = {
  google: "Google Maps",
  apple: "Apple Maps",
  waze: "Waze",
  geo: "Device Maps",
  osm: "OpenStreetMap",
};

export interface ExternalMapTargets {
  googleMaps: string;
  googleMapsPlaceCard: string;
  googleMapsCoordinates: string;
  appleMaps: string;
  waze: string;
  openStreetMap: string;
  geoUri: string;
}

export interface NativeDirectionsTarget {
  platform: DeviceMapPlatform;
  providerId: MapProviderId;
  label: string;
  href: string;
  external: boolean;
}

export function detectDeviceMapPlatform(
  userAgent: string,
  maxTouchPoints = 0,
): DeviceMapPlatform {
  const ua = userAgent.toLowerCase();
  if (/android/.test(ua)) {
    return "android";
  }
  if (/iphone|ipad|ipod/.test(ua)) {
    return "ios";
  }
  if (/macintosh/.test(ua) && maxTouchPoints > 1) {
    return "ios";
  }
  return "desktop";
}

function buildPlaceQuery(place: MapLinkTargetPlace): string {
  return `${place.name}, ${place.address}`.trim();
}

export function buildExternalMapTargets(
  place: MapLinkTargetPlace,
): ExternalMapTargets {
  const { lat, lng } = place.coordinates;
  const encodedName = encodeURIComponent(place.name);
  const encodedPlaceQuery = encodeURIComponent(buildPlaceQuery(place));

  return {
    googleMaps: `https://www.google.com/maps/dir/?api=1&destination=${encodedPlaceQuery}&travelmode=walking`,
    googleMapsPlaceCard: `https://www.google.com/maps/search/?api=1&query=${encodedPlaceQuery}`,
    googleMapsCoordinates: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
    appleMaps: `https://maps.apple.com/?ll=${lat},${lng}&daddr=${encodedPlaceQuery}&q=${encodedName}&dirflg=w`,
    waze: `https://waze.com/ul?ll=${lat},${lng}&q=${encodedName}&navigate=yes`,
    openStreetMap: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`,
    // RFC 5870 geo: URI triggers Android's native OS "Open with..." app chooser popup directly
    geoUri: `geo:${lat},${lng}?q=${lat},${lng}(${encodedName})`,
  };
}

/**
 * Returns the single direct OS-native directions handoff for the user's device
 * with zero in-app modal picker:
 * - Android: `geo:` URI triggers the OS native "Open with..." popup every time.
 * - iOS: Universal Apple Maps link hands off directly to iOS Maps.
 * - Desktop: Opens Google Maps walking route directly in a new tab.
 */
export function getNativeDirectionsTarget(
  place: MapLinkTargetPlace,
  userAgent: string,
  maxTouchPoints = 0,
): NativeDirectionsTarget {
  const platform = detectDeviceMapPlatform(userAgent, maxTouchPoints);
  const targets = buildExternalMapTargets(place);

  if (platform === "android") {
    return {
      platform,
      providerId: "geo",
      label: "Open in device maps",
      href: targets.geoUri,
      external: false,
    };
  }

  if (platform === "ios") {
    return {
      platform,
      providerId: "apple",
      label: "Open in Apple Maps",
      href: targets.appleMaps,
      external: false,
    };
  }

  return {
    platform,
    providerId: "google",
    label: "Open in Google Maps",
    href: targets.googleMaps,
    external: true,
  };
}

export interface PlaceReviewAndMenuLinks {
  googleMapsReviewsUrl: string;
  menuPhotosSearchUrl: string;
  venuePhotosSearchUrl: string;
}

export function buildReviewAndMenuLinks(
  place: MapLinkTargetPlace,
): PlaceReviewAndMenuLinks {
  const exactQuery = buildPlaceQuery(place);
  const menuQuery = `${place.name} Milano menu`;

  return {
    googleMapsReviewsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(exactQuery)}`,
    menuPhotosSearchUrl: `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(menuQuery)}`,
    venuePhotosSearchUrl: `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(exactQuery)}`,
  };
}
