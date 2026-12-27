import { PlaceQueryParamsSchema } from "@/domain/entities/place.schema";
import { filterAndSortPlaces } from "@/domain/services/filter";
import { getPlaceRepository } from "@/infrastructure/repositories";
import { type NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const rawParams: Record<string, string> = {};
  request.nextUrl.searchParams.forEach((value, key) => {
    if (value !== "") {
      rawParams[key] = value;
    }
  });

  const parsed = PlaceQueryParamsSchema.safeParse(rawParams);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid query parameters",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const now = new Date();
  const repo = getPlaceRepository();
  const allPlaces = await repo.findAll();
  const places = filterAndSortPlaces(allPlaces, parsed.data, now);

  return NextResponse.json(
    {
      total: places.length,
      places,
      generatedAt: now.toISOString(),
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=30, stale-while-revalidate=120",
      },
    },
  );
}
