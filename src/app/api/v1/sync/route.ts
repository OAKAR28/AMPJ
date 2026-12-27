import { getPlaceRepository } from "@/infrastructure/repositories";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const SinceVersionSchema = z
  .string()
  .regex(/^\d+$/, "sinceVersion must be a non-negative integer")
  .transform((value) => Number.parseInt(value, 10));

export async function GET(request: NextRequest): Promise<NextResponse> {
  const rawSince = request.nextUrl.searchParams.get("sinceVersion");
  let sinceVersion = 0;

  if (rawSince !== null && rawSince !== "") {
    const parsed = SinceVersionSchema.safeParse(rawSince);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid sinceVersion parameter",
          details: parsed.error.flatten().formErrors,
        },
        { status: 400 },
      );
    }
    sinceVersion = parsed.data;
  }

  const repo = getPlaceRepository();
  const delta = await repo.getDeltaSince(sinceVersion);
  const etag = `W/"milano-asia-v${delta.version}-since-${sinceVersion}-u${delta.updated.length}-d${delta.deletedIds.length}"`;

  const ifNoneMatch = request.headers.get("if-none-match");
  if (ifNoneMatch === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
      },
    });
  }

  return NextResponse.json(delta, {
    status: 200,
    headers: {
      ETag: etag,
      "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
    },
  });
}
