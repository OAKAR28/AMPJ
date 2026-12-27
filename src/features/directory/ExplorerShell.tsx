"use client";

import {
  CuisineSchema,
  DietaryTagSchema,
  DiningStyleSchema,
  MarketScaleSchema,
  type Place,
  type PlaceFilter,
  PlaceKindFilterSchema,
  SortModeSchema,
  StockTagSchema,
  type UserCoords,
  ZoneSchema,
} from "@/domain/entities/place.schema";
import { filterAndSortPlaces } from "@/domain/services/filter";
import {
  type OpeningStatus,
  evaluateOpeningStatus,
  formatMilanTime,
} from "@/domain/services/hours";
import { ReportIssueModal } from "@/features/feedback/ReportIssueModal";
import { SuggestEditModal } from "@/features/feedback/SuggestEditModal";
import { SuggestPlaceModal } from "@/features/feedback/SuggestPlaceModal";
import { openNativeDirections } from "@/features/map-launcher/openNativeDirections";
import { MilanMapCanvas } from "@/features/map/MilanMapCanvas";
import { PlaceDetailDrawer } from "@/features/place-detail/PlaceDetailDrawer";
import { ToastBanner } from "@/features/ui/ToastBanner";
import { ArrowUp, List, Map as MapIcon } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FilterControls } from "./FilterControls";
import { PlaceList } from "./PlaceList";
import { TopBar } from "./TopBar";
import { useSavedPlaces } from "./useSavedPlaces";

interface ExplorerShellProps {
  initialPlaces: readonly Place[];
  initialNowIso: string;
  liveMediaEnabled?: boolean;
}

function parseFilterFromSearchParams(
  params: Pick<URLSearchParams, "get">,
  userCoords: UserCoords | null,
): PlaceFilter {
  const kindParsed = PlaceKindFilterSchema.safeParse(params.get("kind"));
  const zoneParsed = ZoneSchema.safeParse(params.get("zone"));
  const cuisineParsed = CuisineSchema.safeParse(params.get("cuisine"));
  const diningStyleParsed = DiningStyleSchema.safeParse(
    params.get("diningStyle"),
  );
  const scaleParsed = MarketScaleSchema.safeParse(params.get("scale"));
  const stockTagParsed = StockTagSchema.safeParse(params.get("stockTag"));
  const dietaryTagParsed = DietaryTagSchema.safeParse(params.get("dietaryTag"));
  const sortByParsed = SortModeSchema.safeParse(params.get("sortBy"));

  const openNowParam = params.get("openNow");
  const authenticOnlyParam = params.get("authenticOnly");
  const qParam = params.get("q");

  return {
    kind: kindParsed.success ? kindParsed.data : "all",
    zone: zoneParsed.success ? zoneParsed.data : undefined,
    cuisine: cuisineParsed.success ? cuisineParsed.data : undefined,
    diningStyle: diningStyleParsed.success ? diningStyleParsed.data : undefined,
    authenticOnly:
      authenticOnlyParam === "1" || authenticOnlyParam === "true"
        ? true
        : undefined,
    scale: scaleParsed.success ? scaleParsed.data : undefined,
    stockTag: stockTagParsed.success ? stockTagParsed.data : undefined,
    dietaryTag: dietaryTagParsed.success ? dietaryTagParsed.data : undefined,
    openNow: openNowParam === "1" || openNowParam === "true" ? true : undefined,
    q: qParam !== null && qParam.length > 0 ? qParam : undefined,
    sortBy:
      sortByParsed.success && sortByParsed.data !== "default"
        ? sortByParsed.data
        : undefined,
    userCoords: userCoords ?? undefined,
  };
}

function buildSearchParams(
  filter: PlaceFilter,
  selectedSlug: string | null,
): URLSearchParams {
  const next = new URLSearchParams();
  if (filter.kind !== "all") next.set("kind", filter.kind);
  if (filter.zone) next.set("zone", filter.zone);
  if (filter.cuisine) next.set("cuisine", filter.cuisine);
  if (filter.diningStyle) next.set("diningStyle", filter.diningStyle);
  if (filter.authenticOnly) next.set("authenticOnly", "1");
  if (filter.scale) next.set("scale", filter.scale);
  if (filter.stockTag) next.set("stockTag", filter.stockTag);
  if (filter.dietaryTag) next.set("dietaryTag", filter.dietaryTag);
  if (filter.openNow) next.set("openNow", "1");
  if (filter.q) next.set("q", filter.q);
  if (filter.sortBy && filter.sortBy !== "default")
    next.set("sortBy", filter.sortBy);
  if (selectedSlug) next.set("place", selectedSlug);
  return next;
}

export function ExplorerShell({
  initialPlaces,
  initialNowIso,
  liveMediaEnabled = false,
}: ExplorerShellProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const urlSyncTimerRef = useRef<number | null>(null);

  const [nowUtc, setNowUtc] = useState<Date>(() => new Date(initialNowIso));
  const [userCoords, setUserCoords] = useState<UserCoords | null>(null);
  const [filterState, setFilterState] = useState<PlaceFilter>(() =>
    parseFilterFromSearchParams(searchParams, null),
  );
  const [selectedSlug, setSelectedSlug] = useState<string | null>(() =>
    searchParams.get("place"),
  );
  const [hoveredPlaceId, setHoveredPlaceId] = useState<string | null>(null);
  const [previewPlace, setPreviewPlace] = useState<Place | null>(null);
  const [mobileView, setMobileView] = useState<"list" | "map">("list");
  const [savedOnly, setSavedOnly] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [reportModalPlace, setReportModalPlace] = useState<Place | null>(null);
  const [editModalPlace, setEditModalPlace] = useState<Place | null>(null);
  const [suggestModalOpen, setSuggestModalOpen] = useState(false);

  const { savedIds, isSaved, toggleSaved } = useSavedPlaces();

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (urlSyncTimerRef.current !== null) {
        window.clearTimeout(urlSyncTimerRef.current);
      }
    };
  }, []);

  const handleToggleSavedPlace = useCallback(
    (place: Place) => {
      const wasSaved = isSaved(place.id);
      toggleSaved(place.id);
      showToast(wasSaved ? "Removed from saved" : `Saved ${place.name}`);
    },
    [isSaved, toggleSaved, showToast],
  );

  // Direct OS-native directions handoff (zero web modal!)
  const handleOpenDirections = useCallback((place: Place) => {
    openNativeDirections(place);
  }, []);

  useEffect(() => {
    setNowUtc(new Date());
    const timer = window.setInterval(() => {
      setNowUtc(new Date());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const milanTime = useMemo(() => formatMilanTime(nowUtc), [nowUtc]);

  const statusById = useMemo(() => {
    const map = new Map<string, OpeningStatus>();
    for (const place of initialPlaces) {
      map.set(place.id, evaluateOpeningStatus(place.openingHours, nowUtc));
    }
    return map;
  }, [initialPlaces, nowUtc]);

  const filter = useMemo<PlaceFilter>(
    () => ({
      ...filterState,
      userCoords: userCoords ?? undefined,
    }),
    [filterState, userCoords],
  );

  const selectedPlace = useMemo(
    () => initialPlaces.find((p) => p.slug === selectedSlug) ?? null,
    [initialPlaces, selectedSlug],
  );

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const handlePopState = () => {
      const nextParams = new URLSearchParams(window.location.search);
      setFilterState(parseFilterFromSearchParams(nextParams, null));
      setSelectedSlug(nextParams.get("place"));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    if (urlSyncTimerRef.current !== null) {
      window.clearTimeout(urlSyncTimerRef.current);
    }
    urlSyncTimerRef.current = window.setTimeout(() => {
      if (window.location.pathname !== pathname) {
        urlSyncTimerRef.current = null;
        return;
      }
      const nextParams = buildSearchParams(filterState, selectedSlug);
      const query = nextParams.toString();
      const nextUrl = query ? `${pathname}?${query}` : pathname;
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (nextUrl !== currentUrl) {
        window.history.replaceState(window.history.state, "", nextUrl);
      }
      urlSyncTimerRef.current = null;
    }, 180);
  }, [filterState, selectedSlug, pathname]);

  const handleUpdateFilter = useCallback((patch: Partial<PlaceFilter>) => {
    setFilterState((prev) => ({
      ...prev,
      ...patch,
    }));
  }, []);

  const handleResetFilters = useCallback(() => {
    setSavedOnly(false);
    setFilterState({ kind: "all" });
    setSelectedSlug(null);
    setPreviewPlace(null);
  }, []);

  const openPlaceDrawer = useCallback(
    (place: Place) => {
      setMobileView("list");
      setPreviewPlace(place);
      setSelectedSlug(place.slug);
      if (typeof window !== "undefined") {
        const nextParams = buildSearchParams(filterState, place.slug);
        const query = nextParams.toString();
        const nextUrl = query ? `${pathname}?${query}` : pathname;
        const currentUrl = `${window.location.pathname}${window.location.search}`;
        if (nextUrl !== currentUrl) {
          window.history.pushState({ drawerSlug: place.slug }, "", nextUrl);
        }
      }
    },
    [filterState, pathname],
  );

  const handleSelectPlaceFromList = useCallback(
    (place: Place) => {
      openPlaceDrawer(place);
    },
    [openPlaceDrawer],
  );

  const handleSelectPinOnMap = useCallback((place: Place) => {
    setPreviewPlace(place);
  }, []);

  const handleCloseDrawer = useCallback(() => {
    setSelectedSlug(null);
  }, []);

  const basePlaces = useMemo(
    () =>
      savedOnly
        ? initialPlaces.filter((place) => savedIds.includes(place.id))
        : initialPlaces,
    [initialPlaces, savedOnly, savedIds],
  );

  const { filteredPlaces, openNowCount } = useMemo(() => {
    const withoutOpenNow = filterAndSortPlaces(
      basePlaces,
      { ...filter, openNow: undefined },
      nowUtc,
      statusById,
    );
    let openCount = 0;
    const openOnly: Place[] = [];
    for (const place of withoutOpenNow) {
      if (statusById.get(place.id)?.isOpen) {
        openCount += 1;
        openOnly.push(place);
      }
    }
    return {
      filteredPlaces: filter.openNow ? openOnly : withoutOpenNow,
      openNowCount: openCount,
    };
  }, [basePlaces, filter, nowUtc, statusById]);

  const hasActiveFilters = Boolean(
    savedOnly ||
      filter.kind !== "all" ||
      filter.zone ||
      filter.cuisine ||
      filter.diningStyle ||
      filter.authenticOnly ||
      filter.scale ||
      filter.stockTag ||
      filter.dietaryTag ||
      filter.openNow ||
      filter.sortBy ||
      filter.q,
  );

  const anyModalOpen =
    reportModalPlace !== null || editModalPlace !== null || suggestModalOpen;

  return (
    <div className="theme-canvas-bg relative flex h-dvh w-full flex-col overflow-hidden lg:flex-row">
      {/* Left Rail */}
      <section
        aria-label="Milan directory explorer"
        className={`relative min-h-0 w-full flex-1 flex-col border-hairline lg:h-full lg:w-[468px] lg:flex-none lg:shrink-0 lg:border-r ${
          mobileView === "map" ? "hidden lg:flex" : "flex"
        }`}
      >
        <div className="z-10 shrink-0">
          <TopBar
            totalCount={filteredPlaces.length}
            milanTime={milanTime}
            onOpenSuggest={() => setSuggestModalOpen(true)}
          />
          <FilterControls
            filter={filter}
            openNowCount={openNowCount}
            savedCount={savedIds.length}
            savedOnly={savedOnly}
            hasActiveFilters={hasActiveFilters}
            onToggleSavedOnly={() => setSavedOnly((prev) => !prev)}
            onUpdateFilter={handleUpdateFilter}
            onResetFilters={handleResetFilters}
          />
        </div>

        <div
          ref={listScrollRef}
          onScroll={(event) => {
            setShowScrollTop(event.currentTarget.scrollTop > 420);
          }}
          className="relative flex-1 overflow-y-auto scroll-smooth"
        >
          <PlaceList
            places={filteredPlaces}
            selectedPlaceId={selectedPlace?.id ?? previewPlace?.id ?? null}
            hoveredPlaceId={hoveredPlaceId}
            userCoords={userCoords}
            nowUtc={nowUtc}
            statusById={statusById}
            isSaved={isSaved}
            onToggleSaved={handleToggleSavedPlace}
            onSelectPlace={handleSelectPlaceFromList}
            onOpenMaps={handleOpenDirections}
            onHoverPlace={setHoveredPlaceId}
            onResetFilters={handleResetFilters}
          />
        </div>

        {showScrollTop && !selectedPlace ? (
          <button
            type="button"
            onClick={() =>
              listScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" })
            }
            aria-label="Scroll back to top"
            className="btn-glass-hover absolute bottom-4 right-4 z-20 inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-[12.5px] font-semibold text-ink whitespace-nowrap"
          >
            <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.75} />
            Top
          </button>
        ) : null}

        <PlaceDetailDrawer
          place={selectedPlace}
          allPlaces={initialPlaces}
          nowUtc={nowUtc}
          saved={selectedPlace ? isSaved(selectedPlace.id) : false}
          liveMediaEnabled={liveMediaEnabled}
          suppressEscape={anyModalOpen}
          onToggleSaved={handleToggleSavedPlace}
          onSelectNearby={handleSelectPlaceFromList}
          onNotify={showToast}
          onClose={handleCloseDrawer}
          onOpenMaps={handleOpenDirections}
          onSuggestEdit={(place) => setEditModalPlace(place)}
          onReportIssue={(place) => setReportModalPlace(place)}
        />
      </section>

      {/* Right Interactive Map */}
      <section
        aria-label="Milan interactive map"
        className={`relative min-h-0 flex-1 lg:h-full ${
          mobileView === "list" ? "hidden lg:block" : "block"
        }`}
      >
        <MilanMapCanvas
          places={filteredPlaces}
          activeZone={filter.zone}
          hoveredPlaceId={hoveredPlaceId}
          selectedPlace={selectedPlace}
          previewPlace={selectedPlace ? null : previewPlace}
          userCoords={userCoords}
          nowUtc={nowUtc}
          isSaved={isSaved}
          onToggleSaved={handleToggleSavedPlace}
          onSelectZone={(zone) => handleUpdateFilter({ zone })}
          onSelectPin={handleSelectPinOnMap}
          onHoverPin={setHoveredPlaceId}
          onDismissPreview={() => setPreviewPlace(null)}
          onOpenDetails={openPlaceDrawer}
          onOpenMaps={handleOpenDirections}
          onUserCoordsChange={(coords) => {
            setUserCoords(coords);
            showToast("Sorted by nearest location");
          }}
        />
      </section>

      {/* Docked Mobile List/Map Switch Bar (Zero Overlap With Cards or Map Preview) */}
      {!selectedPlace ? (
        <div className="glass-surface z-20 flex shrink-0 items-center justify-center border-x-0 border-b-0 px-4 py-2.5 lg:hidden">
          <button
            type="button"
            onClick={() =>
              setMobileView((current) => (current === "list" ? "map" : "list"))
            }
            className="btn-accent-glow inline-flex h-10 w-full max-w-[260px] items-center justify-center gap-2 rounded-full px-5 text-[13px] font-semibold tabular-nums whitespace-nowrap"
          >
            {mobileView === "list" ? (
              <>
                <MapIcon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>Map view ({filteredPlaces.length})</span>
              </>
            ) : (
              <>
                <List className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>List view ({filteredPlaces.length})</span>
              </>
            )}
          </button>
        </div>
      ) : null}

      <SuggestPlaceModal
        open={suggestModalOpen}
        onClose={() => setSuggestModalOpen(false)}
      />
      <SuggestEditModal
        place={editModalPlace}
        onClose={() => setEditModalPlace(null)}
      />
      <ReportIssueModal
        place={reportModalPlace}
        onClose={() => setReportModalPlace(null)}
      />
      <ToastBanner message={toastMessage} />
    </div>
  );
}
