import {
  CUISINE_LABELS,
  DIETARY_TAG_LABELS,
  DINING_STYLE_LABELS,
  MARKET_SCALE_LABELS,
  type Place,
  type PlaceFilter,
  REGION_STOCKED_LABELS,
  STOCK_TAG_LABELS,
  ZONE_LABELS,
} from "../entities/place.schema";
import { haversineDistanceMeters } from "./geo";
import { type OpeningStatus, evaluateOpeningStatus } from "./hours";

const searchHaystackCache = new WeakMap<Place, string>();

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

function getSearchHaystack(place: Place): string {
  const cached = searchHaystackCache.get(place);
  if (cached !== undefined) {
    return cached;
  }

  const tokens: string[] = [
    place.name,
    place.nativeName ?? "",
    place.address,
    place.zone,
    ZONE_LABELS[place.zone],
    place.nearestMetro.line,
    place.nearestMetro.station,
    place.shortPreview,
    place.fieldBrief.summary,
    ...place.fieldBrief.mustTry,
    ...place.fieldBrief.practicalNotes,
  ];

  if (place.kind === "restaurant") {
    tokens.push(
      "restaurant",
      place.diningStyle,
      DINING_STYLE_LABELS[place.diningStyle],
      ...place.cuisines,
      ...place.cuisines.map((cuisine) => CUISINE_LABELS[cuisine]),
      ...place.dietaryTags,
      ...place.dietaryTags.map((tag) => DIETARY_TAG_LABELS[tag]),
    );
  } else {
    tokens.push(
      "market",
      "grocery",
      "supermarket",
      place.scale,
      MARKET_SCALE_LABELS[place.scale],
      ...place.regionsStocked,
      ...place.regionsStocked.map((region) => REGION_STOCKED_LABELS[region]),
      ...place.stockTags,
      ...place.stockTags.map((tag) => STOCK_TAG_LABELS[tag]),
    );
  }

  const normalized = normalizeSearchText(tokens.join(" "));
  searchHaystackCache.set(place, normalized);
  return normalized;
}

function tokenizeQuery(rawQuery: string | undefined): string[] {
  if (!rawQuery) {
    return [];
  }
  return normalizeSearchText(rawQuery)
    .split(/\s+/)
    .filter((token) => token.length > 0);
}

export function filterAndSortPlaces(
  places: readonly Place[],
  filter: PlaceFilter,
  nowUtc: Date,
  precomputedStatusById?: ReadonlyMap<string, OpeningStatus>,
): Place[] {
  const openStatusCache = new Map<string, boolean>();
  const getIsOpen = (place: Place): boolean => {
    const precomputed = precomputedStatusById?.get(place.id);
    if (precomputed !== undefined) {
      return precomputed.isOpen;
    }
    const cached = openStatusCache.get(place.id);
    if (cached !== undefined) {
      return cached;
    }
    const open = evaluateOpeningStatus(place.openingHours, nowUtc).isOpen;
    openStatusCache.set(place.id, open);
    return open;
  };

  const hasRestaurantSubfilter =
    filter.cuisine !== undefined ||
    filter.diningStyle !== undefined ||
    filter.dietaryTag !== undefined ||
    filter.authenticOnly === true;

  const hasMarketSubfilter =
    filter.scale !== undefined || filter.stockTag !== undefined;

  const queryTokens = tokenizeQuery(filter.q);

  const filtered = places.filter((place) => {
    if (filter.kind !== "all" && place.kind !== filter.kind) {
      return false;
    }

    if (filter.zone !== undefined && place.zone !== filter.zone) {
      return false;
    }

    if (hasRestaurantSubfilter) {
      if (place.kind !== "restaurant") {
        return false;
      }
      if (
        filter.cuisine !== undefined &&
        !place.cuisines.includes(filter.cuisine)
      ) {
        return false;
      }
      if (
        filter.diningStyle !== undefined &&
        place.diningStyle !== filter.diningStyle
      ) {
        return false;
      }
      if (filter.authenticOnly === true && place.diningStyle === "ayce") {
        return false;
      }
      if (
        filter.dietaryTag !== undefined &&
        !place.dietaryTags.includes(filter.dietaryTag)
      ) {
        return false;
      }
    }

    if (hasMarketSubfilter) {
      if (place.kind !== "market") {
        return false;
      }
      if (filter.scale !== undefined && place.scale !== filter.scale) {
        return false;
      }
      if (
        filter.stockTag !== undefined &&
        !place.stockTags.includes(filter.stockTag)
      ) {
        return false;
      }
    }

    if (filter.openNow === true && !getIsOpen(place)) {
      return false;
    }

    if (queryTokens.length > 0) {
      const haystack = getSearchHaystack(place);
      if (!queryTokens.every((token) => haystack.includes(token))) {
        return false;
      }
    }

    return true;
  });

  if (filter.sortBy === "price-asc" || filter.sortBy === "price-desc") {
    const direction = filter.sortBy === "price-asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (a.priceTier !== b.priceTier) {
        return (a.priceTier - b.priceTier) * direction;
      }
      const openA = getIsOpen(a) ? 1 : 0;
      const openB = getIsOpen(b) ? 1 : 0;
      if (openA !== openB) {
        return openB - openA;
      }
      return a.name.localeCompare(b.name, "en");
    });
  }

  if (filter.userCoords !== undefined) {
    const origin = filter.userCoords;
    const distanceCache = new Map<string, number>();
    for (const place of filtered) {
      distanceCache.set(
        place.id,
        haversineDistanceMeters(origin, place.coordinates),
      );
    }

    return [...filtered].sort((a, b) => {
      const distA = distanceCache.get(a.id) ?? Number.POSITIVE_INFINITY;
      const distB = distanceCache.get(b.id) ?? Number.POSITIVE_INFINITY;
      if (distA !== distB) {
        return distA - distB;
      }
      return a.name.localeCompare(b.name, "en");
    });
  }

  return [...filtered].sort((a, b) => {
    const openA = getIsOpen(a) ? 1 : 0;
    const openB = getIsOpen(b) ? 1 : 0;
    if (openA !== openB) {
      return openB - openA;
    }
    return a.name.localeCompare(b.name, "en");
  });
}
