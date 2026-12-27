import { randomUUID } from "node:crypto";
import {
  type Coordinates,
  type Cuisine,
  type NearestMetro,
  type OpeningHours,
  type Place,
  PlaceEditProposalInputSchema,
  PlaceSchema,
  PlaceSubmissionInputSchema,
  type Zone,
} from "@/domain/entities/place.schema";
import {
  classifyMilanZone,
  haversineDistanceMeters,
} from "@/domain/services/geo";
import {
  buildHumanMarketCopy,
  buildHumanRestaurantCopy,
} from "@/domain/services/placeCopy";
import type { LivePlaceMediaResult } from "@/infrastructure/providers/googlePlacesEnricher";

interface MetroDef {
  line: NearestMetro["line"];
  station: string;
  lat: number;
  lng: number;
}

const METRO_STATIONS: readonly MetroDef[] = [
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

const ZONE_DEFAULT_COORDS: Record<Zone, Coordinates> = {
  "paolo-sarpi": { lat: 45.4814, lng: 9.1758 },
  "loreto-padova": { lat: 45.4888, lng: 9.2175 },
  centrale: { lat: 45.4844, lng: 9.206 },
  "porta-venezia": { lat: 45.4748, lng: 9.2074 },
  navigli: { lat: 45.4515, lng: 9.1765 },
  isola: { lat: 45.4888, lng: 9.1886 },
  "citta-studi": { lat: 45.4792, lng: 9.2266 },
  "brera-moscova": { lat: 45.4758, lng: 9.1852 },
  other: { lat: 45.4642, lng: 9.19 },
};

export function findNearestMilanMetro(coords: Coordinates): NearestMetro {
  let best = METRO_STATIONS[0];
  let bestDist = Number.POSITIVE_INFINITY;
  for (const st of METRO_STATIONS) {
    const dist = haversineDistanceMeters(coords, { lat: st.lat, lng: st.lng });
    if (dist < bestDist) {
      bestDist = dist;
      best = st;
    }
  }
  const chosen = best ?? { line: "M5" as const, station: "Monumentale" };
  return {
    line: chosen.line,
    station: chosen.station,
    walkMinutes: Math.max(1, Math.min(30, Math.round(bestDist / 75))),
  };
}

function slugifyName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 56);
}

function defaultOpeningHours(kind: "restaurant" | "market"): OpeningHours {
  if (kind === "market") {
    return {
      mon: [{ open: "09:30", close: "20:00" }],
      tue: [{ open: "09:30", close: "20:00" }],
      wed: [{ open: "09:30", close: "20:00" }],
      thu: [{ open: "09:30", close: "20:00" }],
      fri: [{ open: "09:30", close: "20:00" }],
      sat: [{ open: "09:30", close: "20:00" }],
      sun: [{ open: "10:00", close: "19:30" }],
    };
  }
  const split = [
    { open: "12:00", close: "15:00" },
    { open: "18:30", close: "23:00" },
  ];
  return {
    mon: split,
    tue: split,
    wed: split,
    thu: split,
    fri: split,
    sat: split,
    sun: split,
  };
}

function inferCuisinesFromText(text: string): Cuisine[] {
  const lower = text.toLowerCase();
  const cuisines: Cuisine[] = [];
  if (/sichuan|chengdu|mala/.test(lower)) cuisines.push("sichuan");
  if (/cantonese|dim sum|dimsum|char siu/.test(lower))
    cuisines.push("cantonese");
  if (/ramen/.test(lower)) cuisines.push("ramen");
  if (/izakaya|yakitori/.test(lower)) cuisines.push("izakaya");
  if (/korean|kimchi|bibimbap|kbbq/.test(lower)) cuisines.push("korean");
  if (/thai|pad thai/.test(lower)) cuisines.push("thai");
  if (/vietnam|pho|banh mi/.test(lower)) cuisines.push("vietnamese");
  if (/filipino|pinoy|manila/.test(lower)) cuisines.push("filipino");
  if (/indian|pakistani|nepalese|curry/.test(lower))
    cuisines.push("south-asian");
  if (/hotpot|hot pot|bbq/.test(lower)) cuisines.push("hotpot-bbq");
  if (/japanese|sushi|udon|tempura|bento/.test(lower))
    cuisines.push("japanese");
  if (cuisines.length === 0) cuisines.push("chinese");
  return cuisines;
}

export function buildPlaceFromApprovedSubmission(
  rawPayload: Record<string, unknown>,
  existingSlugs: ReadonlySet<string>,
): Place | null {
  const parsedInput = PlaceSubmissionInputSchema.safeParse(rawPayload);
  if (!parsedInput.success) {
    return null;
  }
  const input = parsedInput.data;
  const coords = input.coordinates ?? ZONE_DEFAULT_COORDS[input.zone];
  const nearestMetro = findNearestMilanMetro(coords);
  const today = new Date().toISOString().slice(0, 10);

  let slug = slugifyName(input.name) || `spot-${randomUUID().slice(0, 6)}`;
  if (existingSlugs.has(slug)) {
    slug = `${slug}-${randomUUID().slice(0, 4)}`;
  }

  const baseId = `community-${randomUUID().slice(0, 8)}`;
  const externalLinks = input.websiteOrLink
    ? { website: input.websiteOrLink }
    : {};

  if (input.kind === "market") {
    const copy = buildHumanMarketCopy({
      name: input.name,
      address: input.address,
      zone: input.zone,
      nearestMetro,
      scale: /supermarket|supermercato/i.test(
        `${input.name} ${input.specialty}`,
      )
        ? "supermarket"
        : "mini-market",
    });
    const scale = /supermarket|supermercato/i.test(
      `${input.name} ${input.specialty}`,
    )
      ? ("supermarket" as const)
      : ("mini-market" as const);
    const noteList = [
      input.submitterNote?.trim() ||
        copy.fieldBrief.practicalNotes[0] ||
        "Community-suggested Milan Asian market.",
      input.openingHoursNote?.trim() ||
        copy.fieldBrief.practicalNotes[1] ||
        "Check live hours before visiting.",
    ].slice(0, 3);

    const safeShortPreview =
      input.specialty.length >= 10
        ? input.specialty.slice(0, 114)
        : copy.shortPreview;
    const rawSummary = `${input.name} at ${input.address}. ${input.specialty}`;
    const safeSummary =
      rawSummary.length >= 20
        ? rawSummary.slice(0, 500)
        : copy.fieldBrief.summary;

    const candidate = PlaceSchema.safeParse({
      id: baseId,
      slug,
      kind: "market",
      name: input.name,
      nativeName: input.nativeName?.trim() || undefined,
      zone: input.zone,
      nearestMetro,
      address: input.address,
      coordinates: coords,
      priceTier: 1,
      thumbnailUrl:
        scale === "supermarket"
          ? "/images/places/market-supermarket.jpg"
          : "/images/places/market-pantry.jpg",
      shortPreview: safeShortPreview,
      fieldBrief: {
        summary: safeSummary,
        mustTry: [
          input.specialty.slice(0, 115),
          ...copy.fieldBrief.mustTry.slice(0, 2),
        ],
        practicalNotes: noteList,
      },
      externalLinks,
      openingHours: defaultOpeningHours("market"),
      hoursSource: "estimated",
      photoSource: "representative",
      businessStatus: "OPERATIONAL",
      lastVerified: today,
      version: 1,
      scale,
      regionsStocked: ["pan-asian"],
      stockTags: ["snacks-drinks", "fresh-produce"],
    });
    return candidate.success ? candidate.data : null;
  }

  const cuisines = inferCuisinesFromText(`${input.name} ${input.specialty}`);
  const copy = buildHumanRestaurantCopy({
    name: input.name,
    address: input.address,
    zone: input.zone,
    nearestMetro,
    cuisines,
    diningStyle: "authentic",
  });
  const noteList = [
    input.submitterNote?.trim() ||
      copy.fieldBrief.practicalNotes[0] ||
      "Community-suggested Milan Asian kitchen.",
    input.openingHoursNote?.trim() ||
      copy.fieldBrief.practicalNotes[1] ||
      "Verify opening hours before visiting.",
  ].slice(0, 3);

  const safeShortPreview =
    input.specialty.length >= 10
      ? input.specialty.slice(0, 114)
      : copy.shortPreview;
  const rawSummary = `${input.name} at ${input.address}. ${input.specialty}`;
  const safeSummary =
    rawSummary.length >= 20
      ? rawSummary.slice(0, 500)
      : copy.fieldBrief.summary;

  const candidate = PlaceSchema.safeParse({
    id: baseId,
    slug,
    kind: "restaurant",
    name: input.name,
    nativeName: input.nativeName?.trim() || undefined,
    zone: input.zone,
    nearestMetro,
    address: input.address,
    coordinates: coords,
    priceTier: 2,
    thumbnailUrl: cuisines.includes("ramen")
      ? "/images/places/food-ramen.jpg"
      : cuisines.includes("sichuan")
        ? "/images/places/food-sichuan.jpg"
        : cuisines.includes("japanese")
          ? "/images/places/food-sushi.jpg"
          : "/images/places/food-noodles.jpg",
    shortPreview: safeShortPreview,
    fieldBrief: {
      summary: safeSummary,
      mustTry: [
        input.specialty.slice(0, 115),
        ...copy.fieldBrief.mustTry.slice(0, 2),
      ],
      practicalNotes: noteList,
    },
    externalLinks,
    openingHours: defaultOpeningHours("restaurant"),
    hoursSource: "estimated",
    photoSource: "representative",
    businessStatus: "OPERATIONAL",
    lastVerified: today,
    version: 1,
    cuisines,
    diningStyle: "authentic",
    dietaryTags: [],
  });
  return candidate.success ? candidate.data : null;
}

export function applyApprovedEditToPlace(
  existing: Place,
  rawPayload: Record<string, unknown>,
): { updated: Place | null; shouldRemove: boolean } {
  const parsed = PlaceEditProposalInputSchema.safeParse(rawPayload);
  if (!parsed.success) {
    return { updated: null, shouldRemove: false };
  }
  const edit = parsed.data;
  if (edit.markPermanentlyClosed || edit.markNonAsian) {
    return { updated: null, shouldRemove: true };
  }

  const nextCoords = edit.proposedCoordinates ?? existing.coordinates;
  const nextAddress = edit.proposedAddress ?? existing.address;
  const nextZone =
    edit.proposedZone ??
    (edit.proposedCoordinates || edit.proposedAddress
      ? classifyMilanZone(nextCoords, nextAddress)
      : existing.zone);
  const nextMetro = edit.proposedCoordinates
    ? findNearestMilanMetro(nextCoords)
    : existing.nearestMetro;
  const today = new Date().toISOString().slice(0, 10);

  const nextExternalLinks = {
    ...existing.externalLinks,
    ...(edit.proposedWebsite ? { website: edit.proposedWebsite } : {}),
    ...(edit.proposedMenuUrl ? { menuUrl: edit.proposedMenuUrl } : {}),
  };

  const nextPracticalNotes = edit.proposedHoursNote?.trim()
    ? [
        `Hours update: ${edit.proposedHoursNote.trim()}`.slice(0, 155),
        ...existing.fieldBrief.practicalNotes,
      ].slice(0, 3)
    : existing.fieldBrief.practicalNotes;

  const nextNativeName =
    edit.proposedNativeName && edit.proposedNativeName.trim().length > 0
      ? edit.proposedNativeName.trim()
      : existing.nativeName;

  const mergedCandidate = {
    ...existing,
    name: edit.proposedName ?? existing.name,
    nativeName: nextNativeName,
    zone: nextZone,
    nearestMetro: nextMetro,
    address: nextAddress,
    coordinates: nextCoords,
    priceTier: edit.proposedPriceTier ?? existing.priceTier,
    shortPreview: edit.proposedShortPreview ?? existing.shortPreview,
    fieldBrief: {
      ...existing.fieldBrief,
      practicalNotes: nextPracticalNotes,
    },
    externalLinks: nextExternalLinks,
    openingHours: edit.proposedOpeningHours ?? existing.openingHours,
    hoursSource: edit.proposedOpeningHours
      ? ("community" as const)
      : existing.hoursSource,
    thumbnailUrl: edit.proposedPhotoUrl ?? existing.thumbnailUrl,
    photoSource: edit.proposedPhotoUrl
      ? ("community" as const)
      : existing.photoSource,
    lastVerified: today,
    version: existing.version + 1,
  };

  const validated = PlaceSchema.safeParse(mergedCandidate);
  return {
    updated: validated.success ? validated.data : null,
    shouldRemove: false,
  };
}

export function applyGoogleEnrichmentToPlace(
  existing: Place,
  enrichment: LivePlaceMediaResult,
): { updated: Place; isPermanentlyClosed: boolean } {
  const today = new Date().toISOString().slice(0, 10);
  const nextCoords = enrichment.coordinates ?? existing.coordinates;
  const nextAddress = enrichment.formattedAddress ?? existing.address;
  const nextMetro = enrichment.coordinates
    ? findNearestMilanMetro(nextCoords)
    : existing.nearestMetro;

  const hasGooglePhoto = enrichment.photoRefs.length > 0;
  const proxiedHero = hasGooglePhoto
    ? `/api/v1/places/${encodeURIComponent(existing.slug)}/photo?i=0`
    : existing.thumbnailUrl;

  const candidate = PlaceSchema.safeParse({
    ...existing,
    address: nextAddress,
    coordinates: nextCoords,
    nearestMetro: nextMetro,
    openingHours: enrichment.openingHours ?? existing.openingHours,
    hoursSource: enrichment.openingHours ? "google" : existing.hoursSource,
    thumbnailUrl: proxiedHero,
    photoSource: hasGooglePhoto ? "google" : existing.photoSource,
    googlePlaceId: enrichment.googlePlaceId ?? existing.googlePlaceId,
    googleMapsUri: enrichment.googleMapsUri ?? existing.googleMapsUri,
    googleRating: enrichment.rating ?? existing.googleRating,
    googleReviewCount: enrichment.userRatingCount ?? existing.googleReviewCount,
    businessStatus: enrichment.businessStatus ?? existing.businessStatus,
    lastVerified: today,
    version: existing.version + 1,
  });

  return {
    updated: candidate.success ? candidate.data : existing,
    isPermanentlyClosed: enrichment.businessStatus === "CLOSED_PERMANENTLY",
  };
}
