import { HomeLanding } from "@/features/home/HomeLanding";
import { getPlaceRepository } from "@/infrastructure/repositories";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

const EXPLORER_QUERY_KEYS = [
  "zone",
  "place",
  "kind",
  "q",
  "cuisine",
  "diningStyle",
  "authenticOnly",
  "scale",
  "stockTag",
  "dietaryTag",
  "openNow",
  "sortBy",
] as const;

interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const resolvedParams = await searchParams;
  const forwarded = new URLSearchParams();

  for (const key of EXPLORER_QUERY_KEYS) {
    const raw = resolvedParams[key];
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (typeof value === "string" && value.length > 0) {
      forwarded.set(key, value);
    }
  }

  if (forwarded.size > 0) {
    redirect(`/explore?${forwarded.toString()}`);
  }

  const repo = getPlaceRepository();
  const places = await repo.findAll();
  const initialNowIso = new Date().toISOString();

  return <HomeLanding places={places} initialNowIso={initialNowIso} />;
}
