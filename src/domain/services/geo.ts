import type { Place, UserCoords, Zone } from "../entities/place.schema";

const EARTH_RADIUS_METERS = 6_371_000;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function haversineDistanceMeters(
  origin: UserCoords,
  target: UserCoords,
): number {
  const dLat = toRadians(target.lat - origin.lat);
  const dLng = toRadians(target.lng - origin.lng);
  const originLatRad = toRadians(origin.lat);
  const targetLatRad = toRadians(target.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);

  const a =
    sinLat * sinLat +
    Math.cos(originLatRad) * Math.cos(targetLatRad) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));

  return EARTH_RADIUS_METERS * c;
}

export function formatDistance(meters: number): string {
  const safeMeters = Math.max(0, meters);
  if (safeMeters < 1000) {
    const rounded = Math.round(safeMeters / 10) * 10;
    return `${Math.max(10, rounded)}M`;
  }
  const kilometers = safeMeters / 1000;
  return `${kilometers.toFixed(1)}KM`;
}

export function formatCoordinates(coords: UserCoords): string {
  const latDir = coords.lat >= 0 ? "N" : "S";
  const lngDir = coords.lng >= 0 ? "E" : "W";
  return `${Math.abs(coords.lat).toFixed(4)}° ${latDir}, ${Math.abs(coords.lng).toFixed(4)}° ${lngDir}`;
}

export interface NearbyPlaceItem {
  place: Place;
  distanceMeters: number;
}

export function findNearbyPlaces(
  target: Place,
  allPlaces: readonly Place[],
  limit = 3,
): NearbyPlaceItem[] {
  return allPlaces
    .filter((candidate) => candidate.id !== target.id)
    .map((candidate) => ({
      place: candidate,
      distanceMeters: haversineDistanceMeters(
        target.coordinates,
        candidate.coordinates,
      ),
    }))
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, limit);
}

export function classifyMilanZone(coords: UserCoords, streetHint = ""): Zone {
  const { lat, lng } = coords;
  const lower = streetHint.toLowerCase();

  if (
    lower.includes("sarpi") ||
    lower.includes("canonica") ||
    lower.includes("bramante") ||
    lower.includes("messina") ||
    lower.includes("niccolini") ||
    lower.includes("lomazzo") ||
    lower.includes("aleardi") ||
    lower.includes("giordano bruno") ||
    lower.includes("bruno giordano") ||
    lower.includes("baiamonti") ||
    lower.includes("alfieri") ||
    lower.includes("morazzone") ||
    (lat >= 45.478 && lat <= 45.4855 && lng >= 9.169 && lng <= 9.1825)
  ) {
    return "paolo-sarpi";
  }
  if (
    lower.includes("pacini") ||
    lower.includes("porpora") ||
    lower.includes("piola") ||
    lower.includes("aspromonte") ||
    lower.includes("bottini") ||
    lower.includes("citta studi") ||
    lower.includes("città studi") ||
    lower.includes("lambrate")
  ) {
    return "citta-studi";
  }
  if (
    lower.includes("padova") ||
    lower.includes("loreto") ||
    lower.includes("brianza") ||
    lower.includes("monza") ||
    lower.includes("pasteur") ||
    lower.includes("bambaia") ||
    lower.includes("durante") ||
    (lat >= 45.484 && lat <= 45.502 && lng >= 9.211 && lng <= 9.235)
  ) {
    return "loreto-padova";
  }
  if (
    lower.includes("borsieri") ||
    lower.includes("isola") ||
    lower.includes("sebenico") ||
    lower.includes("confalonieri") ||
    lower.includes("bonnet") ||
    lower.includes("garibaldi") ||
    lower.includes("zara") ||
    (lat >= 45.4845 && lat <= 45.496 && lng >= 9.183 && lng <= 9.1965)
  ) {
    return "isola";
  }
  if (
    lower.includes("pisani") ||
    lower.includes("vitruvio") ||
    lower.includes("caiazzo") ||
    lower.includes("pergolesi") ||
    lower.includes("tunisia") ||
    lower.includes("fara") ||
    lower.includes("adda") ||
    lower.includes("duca d'aosta") ||
    lower.includes("petrella") ||
    lower.includes("centrale") ||
    (lat >= 45.4795 && lat <= 45.491 && lng >= 9.1965 && lng <= 9.212)
  ) {
    return "centrale";
  }
  if (
    lower.includes("buenos aires") ||
    lower.includes("porta venezia") ||
    lower.includes("melzo") ||
    lower.includes("piave") ||
    lower.includes("san gregorio") ||
    lower.includes("lecco") ||
    (lat >= 45.47 && lat <= 45.481 && lng >= 9.201 && lng <= 9.215)
  ) {
    return "porta-venezia";
  }
  if (
    lower.includes("naviglio") ||
    lower.includes("vigevano") ||
    lower.includes("gottardo") ||
    lower.includes("ticinese") ||
    lower.includes("darsena") ||
    lower.includes("tortona") ||
    lower.includes("savona") ||
    lower.includes("valenza") ||
    lower.includes("corsico") ||
    lower.includes("colombo") ||
    lower.includes("tibaldi") ||
    lower.includes("lombardini") ||
    lower.includes("manusardi") ||
    lower.includes("paoli") ||
    (lat >= 45.442 && lat <= 45.459 && lng >= 9.162 && lng <= 9.188)
  ) {
    return "navigli";
  }
  if (
    lower.includes("solferino") ||
    lower.includes("moscova") ||
    lower.includes("brera") ||
    lower.includes("san fermo") ||
    lower.includes("corso como") ||
    lower.includes("volta") ||
    lower.includes("la foppa") ||
    (lat >= 45.47 && lat <= 45.481 && lng >= 9.18 && lng <= 9.195)
  ) {
    return "brera-moscova";
  }
  return "other";
}
