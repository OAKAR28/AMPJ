import { getPlaceRepository } from "@/infrastructure/repositories";
import { type NextRequest, NextResponse } from "next/server";

interface RouteContext {
  params: Promise<{ slug: string }>;
}

export async function GET(
  _request: NextRequest,
  context: RouteContext,
): Promise<NextResponse> {
  const { slug } = await context.params;
  const repo = getPlaceRepository();
  const place = await repo.findBySlug(slug);

  if (!place) {
    return NextResponse.json(
      {
        error: "Place not found",
        slug,
      },
      { status: 404 },
    );
  }

  return NextResponse.json(place, {
    status: 200,
    headers: {
      "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
    },
  });
}
