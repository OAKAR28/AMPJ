import {
  type GeocodeSuggestion,
  GeocodeSuggestionSchema,
} from "@/domain/entities/place.schema";
import { classifyMilanZone } from "@/domain/services/geo";

interface PhotonFeatureProperties {
  osm_id?: number;
  osm_type?: string;
  name?: string;
  street?: string;
  housenumber?: string;
  postcode?: string;
  city?: string;
  district?: string;
}

interface PhotonFeature {
  geometry?: {
    type?: string;
    coordinates?: [number, number];
  };
  properties?: PhotonFeatureProperties;
}

interface PhotonResponse {
  features?: PhotonFeature[];
}

interface NominatimItem {
  place_id?: number;
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: {
    road?: string;
    house_number?: string;
    postcode?: string;
    suburb?: string;
    neighbourhood?: string;
  };
}

interface GeocodeCacheEntry {
  expiresAt: number;
  results: GeocodeSuggestion[];
}

const PHOTON_ENDPOINT = "https://photon.komoot.io/api/";
const NOMINATIM_ENDPOINT = "https://nominatim.openstreetmap.org/search";
const MILAN_BBOX = "9.05,45.38,9.32,45.55";
const CACHE_TTL_MS = 5 * 60_000;
const MAX_CACHE_ENTRIES = 200;

const geocodeCache = new Map<string, GeocodeCacheEntry>();

export function clearGeocodeCache(): void {
  geocodeCache.clear();
}

async function queryPhoton(
  trimmed: string,
  limit: number,
): Promise<GeocodeSuggestion[]> {
  const url = new URL(PHOTON_ENDPOINT);
  url.searchParams.set("q", trimmed);
  url.searchParams.set("lat", "45.4642");
  url.searchParams.set("lon", "9.1900");
  url.searchParams.set("bbox", MILAN_BBOX);
  url.searchParams.set("limit", String(Math.min(10, Math.max(1, limit))));

  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "MilanoAsiaDirectory/2.0",
    },
    signal: AbortSignal.timeout(5_000),
  });

  if (!response.ok) {
    throw new Error(`Photon geocoder returned HTTP ${response.status}`);
  }

  const payload = (await response.json()) as PhotonResponse;
  const features = payload.features ?? [];
  const seen = new Set<string>();
  const suggestions: GeocodeSuggestion[] = [];

  for (const feature of features) {
    const coords = feature.geometry?.coordinates;
    const props = feature.properties;
    if (!coords || !props) {
      continue;
    }

    const lng = Number(coords[0].toFixed(6));
    const lat = Number(coords[1].toFixed(6));
    if (lat < 45.35 || lat > 45.6 || lng < 9.0 || lng > 9.35) {
      continue;
    }

    const streetLine = props.street
      ? `${props.street}${props.housenumber ? ` ${props.housenumber}` : ""}`
      : (props.name ?? "");
    if (!streetLine) {
      continue;
    }

    const address = `${streetLine}, ${props.postcode ? `${props.postcode} ` : ""}Milano`;
    const label =
      props.name && props.street && props.name !== props.street
        ? `${props.name} — ${address}`
        : address;

    const dedupeKey = `${label.toLowerCase()}-${lat.toFixed(4)}-${lng.toFixed(4)}`;
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);

    const parsed = GeocodeSuggestionSchema.safeParse({
      id: `${props.osm_type ?? "p"}-${props.osm_id ?? suggestions.length}-${lat.toFixed(4)}`,
      label,
      address,
      zone: classifyMilanZone(
        { lat, lng },
        `${streetLine} ${props.district ?? ""}`,
      ),
      coordinates: { lat, lng },
    });

    if (parsed.success) {
      suggestions.push(parsed.data);
    }
  }

  return suggestions;
}

async function queryNominatimFallback(
  trimmed: string,
  limit: number,
): Promise<GeocodeSuggestion[]> {
  const url = new URL(NOMINATIM_ENDPOINT);
  url.searchParams.set("q", `${trimmed}, Milano, Italy`);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("bounded", "1");
  url.searchParams.set("viewbox", "9.05,45.55,9.32,45.38");
  url.searchParams.set("limit", String(Math.min(8, Math.max(1, limit))));

  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "MilanoAsiaDirectory/2.0 (Milan food & market guide)",
    },
    signal: AbortSignal.timeout(5_000),
  });

  if (!response.ok) {
    throw new Error(`Nominatim fallback returned HTTP ${response.status}`);
  }

  const items = (await response.json()) as NominatimItem[];
  const suggestions: GeocodeSuggestion[] = [];
  for (const item of items) {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < 45.35 ||
      lat > 45.6 ||
      lng < 9.0 ||
      lng > 9.35
    ) {
      continue;
    }
    const road = item.address?.road ?? item.display_name?.split(",")[0] ?? "";
    if (!road) continue;
    const streetLine = item.address?.house_number
      ? `${road} ${item.address.house_number}`
      : road;
    const postcode = item.address?.postcode ? `${item.address.postcode} ` : "";
    const address = `${streetLine}, ${postcode}Milano`;
    const parsed = GeocodeSuggestionSchema.safeParse({
      id: `nom-${item.place_id ?? suggestions.length}-${lat.toFixed(4)}`,
      label: address,
      address,
      zone: classifyMilanZone(
        { lat, lng },
        `${streetLine} ${item.address?.suburb ?? ""} ${item.address?.neighbourhood ?? ""}`,
      ),
      coordinates: { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) },
    });
    if (parsed.success) {
      suggestions.push(parsed.data);
    }
  }
  return suggestions;
}

export async function searchMilanAddresses(
  query: string,
  limit = 6,
): Promise<{
  results: GeocodeSuggestion[];
  cacheHit: boolean;
  provider: "photon-komoot" | "nominatim-osm";
}> {
  const trimmed = query.trim();
  if (trimmed.length < 3) {
    return { results: [], cacheHit: false, provider: "photon-komoot" };
  }

  const cacheKey = `${trimmed.toLowerCase()}|${limit}`;
  const now = Date.now();
  const cached = geocodeCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    geocodeCache.delete(cacheKey);
    geocodeCache.set(cacheKey, cached);
    return {
      results: cached.results,
      cacheHit: true,
      provider: "photon-komoot",
    };
  }

  let results: GeocodeSuggestion[] = [];
  let provider: "photon-komoot" | "nominatim-osm" = "photon-komoot";

  try {
    results = await queryPhoton(trimmed, limit);
  } catch {
    provider = "nominatim-osm";
    results = await queryNominatimFallback(trimmed, limit);
  }

  if (results.length === 0 && provider === "photon-komoot") {
    try {
      const fallback = await queryNominatimFallback(trimmed, limit);
      if (fallback.length > 0) {
        results = fallback;
        provider = "nominatim-osm";
      }
    } catch {
      // Keep empty Photon result cleanly
    }
  }

  if (geocodeCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = geocodeCache.keys().next().value;
    if (oldestKey !== undefined) {
      geocodeCache.delete(oldestKey);
    }
  }
  geocodeCache.set(cacheKey, {
    expiresAt: now + CACHE_TTL_MS,
    results,
  });

  return { results, cacheHit: false, provider };
}
