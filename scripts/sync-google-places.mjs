#!/usr/bin/env node
/**
 * Quota-safe Google Places API (New) batch sync for MILANO / ASIA.
 *
 * Usage:
 *   GOOGLE_PLACES_API_KEY=... node scripts/sync-google-places.mjs --limit=30
 *   GOOGLE_PLACES_API_KEY=... node scripts/sync-google-places.mjs --all
 *
 * Enriches real formatted Milan addresses, exact pins, live split-shift opening
 * hours, ratings, Google Maps links, and flags CLOSED_PERMANENTLY venues.
 */

import fs from "node:fs";
import path from "node:path";

const PROJECT_ROOT = path.resolve(import.meta.dirname, "..");
const SNAPSHOT_PATH = path.join(
  PROJECT_ROOT,
  "src/infrastructure/data/milanOsmSnapshot.json",
);

const API_KEY = process.env.GOOGLE_PLACES_API_KEY?.trim();
if (!API_KEY) {
  console.error(
    "Missing GOOGLE_PLACES_API_KEY. Set it in .env.local or pass it in the environment.",
  );
  process.exit(1);
}

const args = process.argv.slice(2);
const limitArg = args.find((a) => a.startsWith("--limit="));
const force = args.includes("--force");
const syncAll = args.includes("--all");
const dryRun = args.includes("--dry-run");
const limit = syncAll
  ? 999
  : limitArg
    ? Math.max(1, Number.parseInt(limitArg.split("=")[1] ?? "25", 10))
    : 25;

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const FIELD_MASK = [
  "places.id",
  "places.formattedAddress",
  "places.location",
  "places.businessStatus",
  "places.regularOpeningHours",
  "places.rating",
  "places.userRatingCount",
  "places.googleMapsUri",
  "places.photos",
].join(",");

function parseGooglePeriods(periods) {
  if (!Array.isArray(periods) || periods.length === 0) return null;
  const schedule = { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] };
  if (
    periods.length === 1 &&
    periods[0]?.open?.day === 0 &&
    periods[0]?.open?.hour === 0 &&
    periods[0]?.open?.minute === 0 &&
    !periods[0]?.close
  ) {
    for (const key of Object.keys(schedule)) {
      schedule[key] = [{ open: "00:00", close: "00:00" }];
    }
    return schedule;
  }

  let count = 0;
  for (const period of periods) {
    const o = period.open;
    const c = period.close;
    if (!o || typeof o.day !== "number") continue;
    const dayKey = DAY_KEYS[o.day];
    if (!dayKey) continue;
    const oh = String(o.hour === 24 ? 0 : o.hour).padStart(2, "0");
    const om = String(o.minute ?? 0).padStart(2, "0");
    const ch = c ? String(c.hour === 24 ? 0 : c.hour).padStart(2, "0") : "00";
    const cm = c ? String(c.minute ?? 0).padStart(2, "0") : "00";
    schedule[dayKey].push({ open: `${oh}:${om}`, close: `${ch}:${cm}` });
    count += 1;
  }
  return count > 0 ? schedule : null;
}

async function lookupPlace(place) {
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": API_KEY,
      "X-Goog-FieldMask": FIELD_MASK,
    },
    body: JSON.stringify({
      textQuery: `${place.name} ${place.address}`,
      maxResultCount: 1,
      locationBias: {
        circle: {
          center: {
            latitude: place.coordinates.lat,
            longitude: place.coordinates.lng,
          },
          radius: 250,
        },
      },
    }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) {
    throw new Error(`Google Places HTTP ${res.status}`);
  }
  const data = await res.json();
  return data.places?.[0] ?? null;
}

async function main() {
  const snapshot = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf8"));
  const today = new Date().toISOString().slice(0, 10);
  let checked = 0;
  let updated = 0;
  let removedClosed = 0;

  const nextPlaces = [];

  for (const place of snapshot.places) {
    const alreadyGoogle = place.hoursSource === "google" && place.googlePlaceId;
    if (checked >= limit || (alreadyGoogle && !force)) {
      nextPlaces.push(place);
      continue;
    }

    checked += 1;
    try {
      const matched = await lookupPlace(place);
      if (!matched) {
        console.log(`MISS ${place.name}`);
        nextPlaces.push(place);
        continue;
      }

      if (matched.businessStatus === "CLOSED_PERMANENTLY") {
        console.log(`CLOSED_PERMANENTLY -> removing ${place.name}`);
        removedClosed += 1;
        continue;
      }

      const lat = matched.location?.latitude;
      const lng = matched.location?.longitude;
      const validCoords =
        typeof lat === "number" &&
        typeof lng === "number" &&
        lat >= 45.35 &&
        lat <= 45.6 &&
        lng >= 9.0 &&
        lng <= 9.35;

      const parsedHours = parseGooglePeriods(matched.regularOpeningHours?.periods);
      const formattedAddress =
        typeof matched.formattedAddress === "string"
          ? matched.formattedAddress.replace(/,\s*Italy$/i, "").trim().slice(0, 180)
          : place.address;

      const hasPhotos = Array.isArray(matched.photos) && matched.photos.length > 0;
      const enriched = {
        ...place,
        address: formattedAddress || place.address,
        coordinates: validCoords
          ? { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) }
          : place.coordinates,
        openingHours: parsedHours ?? place.openingHours,
        hoursSource: parsedHours ? "google" : place.hoursSource,
        thumbnailUrl: hasPhotos
          ? `/api/v1/places/${encodeURIComponent(place.slug)}/photo?i=0`
          : place.thumbnailUrl,
        photoSource: hasPhotos ? "google" : place.photoSource,
        googlePlaceId: matched.id ?? place.googlePlaceId,
        googleMapsUri: matched.googleMapsUri ?? place.googleMapsUri,
        googleRating:
          typeof matched.rating === "number" ? matched.rating : place.googleRating,
        googleReviewCount:
          typeof matched.userRatingCount === "number"
            ? matched.userRatingCount
            : place.googleReviewCount,
        businessStatus: matched.businessStatus ?? "OPERATIONAL",
        lastVerified: today,
        version: (place.version ?? 1) + 1,
      };
      nextPlaces.push(enriched);
      updated += 1;
      console.log(
        `OK ${place.name} | hours:${parsedHours ? "google" : place.hoursSource} | photos:${matched.photos?.length ?? 0}`,
      );
    } catch (err) {
      console.error(`ERR ${place.name}: ${err.message}`);
      nextPlaces.push(place);
    }

    await new Promise((r) => setTimeout(r, 150));
  }

  const restaurants = nextPlaces.filter((p) => p.kind === "restaurant").length;
  const markets = nextPlaces.filter((p) => p.kind === "market").length;
  const sarpi = nextPlaces.filter((p) => p.zone === "paolo-sarpi");

  snapshot.places = nextPlaces;
  snapshot.fetchedAt = new Date().toISOString();
  snapshot.source = "Google Places API (New) + OpenStreetMap Milan Verified";
  snapshot.stats = {
    total: nextPlaces.length,
    restaurants,
    markets,
    paoloSarpi: sarpi.length,
    paoloSarpiRestaurants: sarpi.filter((p) => p.kind === "restaurant").length,
    paoloSarpiMarkets: sarpi.filter((p) => p.kind === "market").length,
  };

  if (!dryRun) {
    fs.writeFileSync(SNAPSHOT_PATH, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
  }

  console.log(
    JSON.stringify({ checked, updated, removedClosed, totalRemaining: nextPlaces.length, dryRun }),
  );
}

main();
