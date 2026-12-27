import { ZONE_LABELS } from "@/domain/entities/place.schema";
import { PlaceDetailPageClient } from "@/features/place-detail/PlaceDetailPageClient";
import { getPlaceRepository } from "@/infrastructure/repositories";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

interface PlacePageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: PlacePageProps): Promise<Metadata> {
  const { slug } = await params;
  const repo = getPlaceRepository();
  const place = await repo.findBySlug(slug);
  if (!place) {
    return {
      title: "Place Not Found",
    };
  }

  return {
    title: `${place.name} · ${ZONE_LABELS[place.zone]}`,
    description: `${place.shortPreview} ${place.address}.`,
  };
}

export default async function PlaceDetailPage({ params }: PlacePageProps) {
  const { slug } = await params;
  const repo = getPlaceRepository();
  const [place, allPlaces] = await Promise.all([
    repo.findBySlug(slug),
    repo.findAll(),
  ]);

  if (!place) {
    notFound();
  }

  return (
    <PlaceDetailPageClient
      place={place}
      allPlaces={allPlaces}
      initialNowIso={new Date().toISOString()}
      liveMediaEnabled={Boolean(process.env.GOOGLE_PLACES_API_KEY?.trim())}
    />
  );
}
