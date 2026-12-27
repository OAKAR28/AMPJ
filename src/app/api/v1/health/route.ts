import { MILAN_OSM_METADATA } from "@/infrastructure/data/milanSeed";
import { getPlaceRepository } from "@/infrastructure/repositories";
import { NextResponse } from "next/server";

const PROCESS_STARTED_AT = Date.now();

export async function GET(): Promise<NextResponse> {
  const repo = getPlaceRepository();
  const places = await repo.findAll();
  const paoloSarpiCount = places.filter((p) => p.zone === "paolo-sarpi").length;
  const googleVerifiedCount = places.filter(
    (p) => p.hoursSource === "google",
  ).length;
  const estimatedHoursCount = places.filter(
    (p) => p.hoursSource === "estimated",
  ).length;

  return NextResponse.json(
    {
      status: "ok",
      service: "milano-asia",
      storageMode: repo.getStorageMode(),
      googlePlacesConfigured: Boolean(
        process.env.GOOGLE_PLACES_API_KEY?.trim(),
      ),
      uptimeSeconds: Math.floor((Date.now() - PROCESS_STARTED_AT) / 1000),
      catalog: {
        totalPlaces: places.length,
        paoloSarpiPlaces: paoloSarpiCount,
        googleVerifiedPlaces: googleVerifiedCount,
        estimatedHoursPlaces: estimatedHoursCount,
        source: MILAN_OSM_METADATA.source,
        snapshotFetchedAt: MILAN_OSM_METADATA.fetchedAt,
        lastLiveRefreshAt: repo.getLastRefreshedAt(),
      },
      checkedAt: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
