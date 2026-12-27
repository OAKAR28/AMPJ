import {
  type Cuisine,
  type DietaryTag,
  type DiningStyle,
  type MarketScale,
  type NearestMetro,
  type Place,
  PlaceSchema,
  type RegionStocked,
  type StockTag,
} from "@/domain/entities/place.schema";
import {
  classifyMilanZone,
  haversineDistanceMeters,
} from "@/domain/services/geo";
import { parseOsmOpeningHours } from "@/domain/services/osmHours";
import {
  buildHumanMarketCopy,
  buildHumanRestaurantCopy,
} from "@/domain/services/placeCopy";

interface OverpassElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements?: OverpassElement[];
}

const OVERPASS_ENDPOINTS = [
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://overpass-api.de/api/interpreter",
] as const;

interface MetroStationDef {
  line: NearestMetro["line"];
  station: string;
  lat: number;
  lng: number;
}

const CORE_METRO_STATIONS: readonly MetroStationDef[] = [
  { line: "M5", station: "Monumentale", lat: 45.4853, lng: 9.1786 },
  { line: "M5", station: "Gerusalemme", lat: 45.4843, lng: 9.1669 },
  { line: "M5", station: "Cenisio", lat: 45.4876, lng: 9.1731 },
  { line: "M5", station: "Garibaldi FS", lat: 45.4834, lng: 9.1877 },
  { line: "M5", station: "Isola", lat: 45.4872, lng: 9.1912 },
  { line: "M2", station: "Moscova", lat: 45.4777, lng: 9.1844 },
  { line: "M2", station: "Lanza", lat: 45.4718, lng: 9.182 },
  { line: "M2", station: "Centrale FS", lat: 45.4844, lng: 9.2036 },
  { line: "M2", station: "Caiazzo", lat: 45.4852, lng: 9.2094 },
  { line: "M1", station: "Loreto", lat: 45.4851, lng: 9.216 },
  { line: "M1", station: "Pasteur", lat: 45.4908, lng: 9.218 },
  { line: "M1", station: "Lima", lat: 45.4806, lng: 9.2111 },
  { line: "M1", station: "Porta Venezia", lat: 45.4751, lng: 9.2056 },
  { line: "M1", station: "Duomo", lat: 45.4642, lng: 9.1897 },
  { line: "M3", station: "Repubblica", lat: 45.4785, lng: 9.197 },
  { line: "M3", station: "Porta Romana", lat: 45.4517, lng: 9.2028 },
  { line: "M2", station: "Porta Genova", lat: 45.4526, lng: 9.1695 },
  { line: "M2", station: "Piola", lat: 45.4811, lng: 9.2259 },
  { line: "M4", station: "Dateo", lat: 45.4682, lng: 9.2173 },
];

function findNearestMetro(lat: number, lng: number): NearestMetro {
  let best = CORE_METRO_STATIONS[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const station of CORE_METRO_STATIONS) {
    const distance = haversineDistanceMeters(
      { lat, lng },
      { lat: station.lat, lng: station.lng },
    );
    if (distance < bestDistance) {
      bestDistance = distance;
      best = station;
    }
  }
  const chosen = best ?? { line: "M5" as const, station: "Monumentale" };
  return {
    line: chosen.line,
    station: chosen.station,
    walkMinutes: Math.max(1, Math.min(30, Math.round(bestDistance / 75))),
  };
}

function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

const ASIAN_CUISINE_RE =
  /\b(chinese|sichuan|cantonese|hunan|dim_sum|dumpling|noodle|japanese|ramen|sushi|izakaya|korean|thai|vietnamese|pho|filipino|asian|oriental|hotpot|bubble_tea|indian|pakistani|nepalese|bengali|bangladeshi|taiwanese|gyoza|bao)\b/i;

const NON_ASIAN_RE =
  /\b(pizzeria|pizza|kebab|kebap|gelateria|gelato|trattoria milanese|osteria|carrefour|esselunga|lidl|pam |coop |conad|ortolano|banco fresco|chiosco|santo bevitore|sbunda|savana|cirispaccio|enoteca)\b/i;

function mapOverpassElement(
  el: OverpassElement,
  today: string,
  usedSlugs: Set<string>,
): Place | null {
  const tags = el.tags;
  const name = tags?.name?.trim();
  if (!tags || !name || name.length < 2) {
    return null;
  }

  const lat = typeof el.lat === "number" ? el.lat : el.center?.lat;
  const lng = typeof el.lon === "number" ? el.lon : el.center?.lon;
  if (typeof lat !== "number" || typeof lng !== "number") {
    return null;
  }
  if (lat < 45.35 || lat > 45.6 || lng < 9.0 || lng > 9.35) {
    return null;
  }

  const cuisineRaw = tags.cuisine ?? "";
  if (NON_ASIAN_RE.test(`${name} ${cuisineRaw}`)) {
    return null;
  }

  const shop = (tags.shop ?? "").toLowerCase();
  const isMarket =
    shop === "asian" ||
    shop === "ethnic" ||
    ((shop === "supermarket" || shop === "convenience" || shop === "grocery") &&
      /asia|oriental|kathay|china|cinese|japan|korea|mood|tang|dou fu|huaren|sari|bangla|halal/i.test(
        `${name} ${tags.origin ?? ""}`,
      ));

  const isRestaurant =
    !isMarket &&
    (tags.amenity === "restaurant" || tags.amenity === "fast_food") &&
    ASIAN_CUISINE_RE.test(`${cuisineRaw} ${name}`);

  if (!isMarket && !isRestaurant) {
    return null;
  }

  const roundedLat = Number(lat.toFixed(6));
  const roundedLng = Number(lng.toFixed(6));
  const street = tags["addr:street"] ?? "";
  const houseNumber = tags["addr:housenumber"];
  const postcode = tags["addr:postcode"];
  const zone = classifyMilanZone({ lat: roundedLat, lng: roundedLng }, street);
  const nearestMetro = findNearestMetro(roundedLat, roundedLng);
  const address = street
    ? `${street}${houseNumber ? ` ${houseNumber}` : ""}, ${postcode ? `${postcode} ` : ""}Milano`
    : "Milano, Italy";

  let baseSlug = slugify(name) || `osm-${el.id}`;
  if (usedSlugs.has(baseSlug)) {
    baseSlug = `${baseSlug}-${el.id.toString().slice(-4)}`;
  }
  usedSlugs.add(baseSlug);

  const { openingHours } = parseOsmOpeningHours(
    tags.opening_hours,
    isMarket ? "market" : "restaurant",
  );

  if (isMarket) {
    const scale: MarketScale =
      shop === "supermarket" || /supermarket|kathay|tang|orient/i.test(name)
        ? "supermarket"
        : "mini-market";
    const regionsStocked: RegionStocked[] = ["pan-asian"];
    const stockTags: StockTag[] =
      scale === "supermarket"
        ? ["fresh-produce", "frozen-hotpot", "bulk-rice", "snacks-drinks"]
        : ["snacks-drinks", "fresh-tofu"];

    const copy = buildHumanMarketCopy({
      name: name.slice(0, 120),
      address: address.slice(0, 180),
      zone,
      nearestMetro,
      scale,
    });

    const parsed = PlaceSchema.safeParse({
      id: `osm-${el.type}-${el.id}`,
      slug: baseSlug,
      kind: "market",
      name: name.slice(0, 120),
      nativeName: tags["name:zh"] ?? tags["name:ja"] ?? tags["name:ko"],
      zone,
      nearestMetro,
      address: address.slice(0, 180),
      coordinates: { lat: roundedLat, lng: roundedLng },
      priceTier: 1,
      thumbnailUrl:
        scale === "supermarket"
          ? "/images/places/market-supermarket.jpg"
          : "/images/places/market-pantry.jpg",
      ...copy,
      externalLinks: {},
      openingHours,
      lastVerified: today,
      version: 13,
      scale,
      regionsStocked,
      stockTags,
    });
    return parsed.success ? parsed.data : null;
  }

  const lower = `${cuisineRaw} ${name}`.toLowerCase();
  const cuisines: Cuisine[] = [];
  if (/sichuan|chengdu|mala/.test(lower)) cuisines.push("sichuan");
  if (/ramen/.test(lower)) cuisines.push("ramen");
  if (/izakaya|yakitori/.test(lower)) cuisines.push("izakaya");
  if (/korean|kimchi|seoul/.test(lower)) cuisines.push("korean");
  if (/thai/.test(lower)) cuisines.push("thai");
  if (/vietnam|pho|saigon|hanoi/.test(lower)) cuisines.push("vietnamese");
  if (/filipino|manila|mabuhay/.test(lower)) cuisines.push("filipino");
  if (/indian|pakistani|nepalese|curry/.test(lower))
    cuisines.push("south-asian");
  if (/hotpot|hot pot|bbq/.test(lower)) cuisines.push("hotpot-bbq");
  if (/japanese|sushi|udon/.test(lower)) cuisines.push("japanese");
  if (cuisines.length === 0) cuisines.push("chinese");

  const diningStyle: DiningStyle = /ayce|all you can eat|buffet/.test(lower)
    ? "ayce"
    : tags.amenity === "fast_food"
      ? "street-food"
      : "authentic";
  const dietaryTags: DietaryTag[] =
    diningStyle === "street-food" ? ["solo-friendly"] : [];

  const copy = buildHumanRestaurantCopy({
    name: name.slice(0, 120),
    address: address.slice(0, 180),
    zone,
    nearestMetro,
    cuisines,
    diningStyle,
  });

  const parsed = PlaceSchema.safeParse({
    id: `osm-${el.type}-${el.id}`,
    slug: baseSlug,
    kind: "restaurant",
    name: name.slice(0, 120),
    nativeName: tags["name:zh"] ?? tags["name:ja"] ?? tags["name:ko"],
    zone,
    nearestMetro,
    address: address.slice(0, 180),
    coordinates: { lat: roundedLat, lng: roundedLng },
    priceTier: tags.amenity === "fast_food" ? 1 : 2,
    thumbnailUrl: cuisines.includes("ramen")
      ? "/images/places/food-ramen.jpg"
      : cuisines.includes("sichuan")
        ? "/images/places/food-sichuan.jpg"
        : cuisines.includes("japanese")
          ? "/images/places/food-sushi.jpg"
          : "/images/places/food-noodles.jpg",
    ...copy,
    externalLinks: {},
    openingHours,
    lastVerified: today,
    version: 13,
    cuisines,
    diningStyle,
    dietaryTags,
  });

  return parsed.success ? parsed.data : null;
}

let inFlightOverpassFetch: Promise<Place[]> | null = null;

async function executeLiveMilanOsmFetch(): Promise<Place[]> {
  const query = `[out:json][timeout:25];
(
  node["amenity"~"^(restaurant|fast_food)$"](45.4775,9.1700,45.4855,9.1830);
  way["amenity"~"^(restaurant|fast_food)$"](45.4775,9.1700,45.4855,9.1830);
  node["amenity"~"^(restaurant|fast_food)$"]["cuisine"~"chinese|sichuan|japanese|ramen|sushi|korean|thai|vietnamese|asian|indian|filipino",i](45.440,9.145,45.506,9.240);
  node["shop"~"^(asian|ethnic)$"](45.440,9.145,45.506,9.240);
);
out center tags;`;

  let lastError: Error | null = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "MilanoAsiaDirectory/1.0",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(25_000),
      });
      if (!response.ok) {
        lastError = new Error(`Overpass HTTP ${response.status}`);
        continue;
      }
      const data = (await response.json()) as OverpassResponse;
      const elements = data.elements ?? [];
      const today = new Date().toISOString().slice(0, 10);
      const usedSlugs = new Set<string>();
      const places: Place[] = [];
      for (const el of elements) {
        const mapped = mapOverpassElement(el, today, usedSlugs);
        if (mapped) {
          places.push(mapped);
        }
      }
      if (places.length > 0) {
        return places;
      }
    } catch (error) {
      lastError =
        error instanceof Error ? error : new Error("Overpass request failed");
    }
  }

  throw lastError ?? new Error("All Overpass endpoints failed");
}

/**
 * Single-flight Overpass fetch: concurrent callers share the active request so
 * Overpass is never stampeded by parallel refresh triggers.
 */
export function fetchLiveMilanOsmPlaces(): Promise<Place[]> {
  if (!inFlightOverpassFetch) {
    inFlightOverpassFetch = executeLiveMilanOsmFetch().finally(() => {
      inFlightOverpassFetch = null;
    });
  }
  return inFlightOverpassFetch;
}
