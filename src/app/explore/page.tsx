import { ExplorerShell } from "@/features/directory/ExplorerShell";
import { getPlaceRepository } from "@/infrastructure/repositories";
import type { Metadata } from "next";
import { Suspense } from "react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Explore Map & Directory",
  description:
    "Interactive split-pane map and filterable directory of verified Asian restaurants and markets across Milan.",
};

export default async function ExplorePage() {
  const repo = getPlaceRepository();
  const places = await repo.findAll();
  const initialNowIso = new Date().toISOString();
  const liveMediaEnabled = Boolean(process.env.GOOGLE_PLACES_API_KEY?.trim());

  return (
    <Suspense
      fallback={
        <div className="flex h-dvh items-center justify-center bg-canvas text-[14px] font-semibold text-ink-muted">
          Loading Milano Asia map explorer...
        </div>
      }
    >
      <ExplorerShell
        initialPlaces={places}
        initialNowIso={initialNowIso}
        liveMediaEnabled={liveMediaEnabled}
      />
    </Suspense>
  );
}
