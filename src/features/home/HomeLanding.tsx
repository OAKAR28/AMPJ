"use client";

import {
  CUISINE_LABELS,
  MARKET_SCALE_LABELS,
  type MetroLine,
  type Place,
  ZONE_LABELS,
  type Zone,
  formatPriceTier,
} from "@/domain/entities/place.schema";
import { filterAndSortPlaces } from "@/domain/services/filter";
import {
  evaluateOpeningStatus,
  formatMilanTime,
} from "@/domain/services/hours";
import { getPlaceTypography } from "@/domain/services/placeTypography";
import { MetroBadge } from "@/features/directory/MetroBadge";
import { SuggestPlaceModal } from "@/features/feedback/SuggestPlaceModal";
import { openNativeDirections } from "@/features/map-launcher/openNativeDirections";
import {
  ArrowRight,
  Clock,
  Compass,
  MapPin,
  Navigation,
  Plus,
  Search,
  ShoppingBasket,
  Star,
  UtensilsCrossed,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";

interface HomeZoneSummary {
  zone: Exclude<Zone, "other">;
  shortLabel: string;
  count: number;
  restaurantCount: number;
  marketCount: number;
  openCount: number;
  metroLine: MetroLine;
  blurb: string;
}

interface HomeLandingProps {
  places: readonly Place[];
  initialNowIso: string;
}

const FLAGSHIP_SLUGS: readonly string[] = [
  "la-ravioleria-sarpi",
  "kathay",
  "ristorante-old-chengdu",
  "tang-gourmet",
  "da-zhong-dou-fu",
  "house-of-ronin",
];

const ZONE_META: Record<
  Exclude<Zone, "other">,
  {
    shortLabel: string;
    metroLine: MetroLine;
    blurb: string;
  }
> = {
  "paolo-sarpi": {
    shortLabel: "Sarpi",
    metroLine: "M5",
    blurb:
      "Pedestrian Chinatown spine for jiaozi counters, Sichuan kitchens, Cantonese roasts, fresh tofu, and pan-Asian supermarkets.",
  },
  navigli: {
    shortLabel: "Navigli",
    metroLine: "M2",
    blurb:
      "Via Vigevano and canalside pockets for Korean delis, Japanese izakaya, ramen counters, Thai kitchens, and Vietnamese pho.",
  },
  "loreto-padova": {
    shortLabel: "Loreto",
    metroLine: "M1",
    blurb:
      "Neighborhood Asian groceries, bao counters, and everyday Chinese family kitchens around Piazzale Loreto and Via Padova.",
  },
  "brera-moscova": {
    shortLabel: "Brera",
    metroLine: "M2",
    blurb:
      "Japanese dining rooms, hand-pulled ramen bars, matcha counters, and yakitori grills near Solferino and Corso Como.",
  },
  isola: {
    shortLabel: "Isola",
    metroLine: "M5",
    blurb:
      "Chongqing Sichuan kitchens, tabletop hotpot halls, and compact Asian groceries steps from Garibaldi and Zara.",
  },
  centrale: {
    shortLabel: "Centrale",
    metroLine: "M2",
    blurb:
      "Transit-friendly stops around Piazza Duca d'Aosta, Via Fara, and Via Pergolesi for regional Chinese and Japanese meals.",
  },
  "citta-studi": {
    shortLabel: "Piola",
    metroLine: "M2",
    blurb:
      "Student-favorite Hunan street food, noodle bowls, and casual dining rooms around Piola and Piazza Aspromonte.",
  },
  "porta-venezia": {
    shortLabel: "Venezia",
    metroLine: "M1",
    blurb:
      "Refined Japanese counters and neighborhood kitchens between Via San Gregorio, Viale Piave, and Corso Buenos Aires.",
  },
};

const QUICK_PILLS = [
  {
    label: "Paolo Sarpi",
    href: "/explore?zone=paolo-sarpi",
    icon: MapPin,
  },
  {
    label: "Asian markets",
    href: "/explore?kind=market",
    icon: ShoppingBasket,
  },
  {
    label: "Ramen & noodles",
    href: "/explore?kind=restaurant&cuisine=ramen",
    icon: UtensilsCrossed,
  },
  {
    label: "Open right now",
    href: "/explore?openNow=1",
    icon: Clock,
  },
] as const;

export function HomeLanding({ places, initialNowIso }: HomeLandingProps) {
  const router = useRouter();
  const [nowUtc, setNowUtc] = useState<Date>(() => new Date(initialNowIso));
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        searchBoxRef.current &&
        event.target instanceof Node &&
        !searchBoxRef.current.contains(event.target)
      ) {
        setSearchFocused(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    setNowUtc(new Date());
    const interval = window.setInterval(() => setNowUtc(new Date()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const milanTime = useMemo(() => formatMilanTime(nowUtc), [nowUtc]);

  const {
    restaurantCount,
    marketCount,
    openNowCount,
    zoneSummaries,
    flagshipPlaces,
    spotlightPlace,
    statusById,
  } = useMemo(() => {
    let restaurants = 0;
    let markets = 0;
    let openNow = 0;
    const statusMap = new Map<
      string,
      ReturnType<typeof evaluateOpeningStatus>
    >();
    const countsByZone = new Map<
      Zone,
      { total: number; restaurants: number; markets: number; open: number }
    >();
    const bySlug = new Map<string, Place>();

    for (const place of places) {
      bySlug.set(place.slug, place);
      if (place.kind === "restaurant") {
        restaurants += 1;
      } else {
        markets += 1;
      }

      const status = evaluateOpeningStatus(place.openingHours, nowUtc);
      statusMap.set(place.id, status);
      const isVerifiedOpen = status.isOpen && place.hoursSource !== "estimated";
      if (status.isOpen) {
        openNow += 1;
      }

      const current = countsByZone.get(place.zone) ?? {
        total: 0,
        restaurants: 0,
        markets: 0,
        open: 0,
      };
      current.total += 1;
      if (place.kind === "restaurant") {
        current.restaurants += 1;
      } else {
        current.markets += 1;
      }
      if (isVerifiedOpen || status.isOpen) {
        current.open += 1;
      }
      countsByZone.set(place.zone, current);
    }

    const orderedZones: Array<Exclude<Zone, "other">> = [
      "paolo-sarpi",
      "navigli",
      "loreto-padova",
      "brera-moscova",
      "isola",
      "centrale",
      "citta-studi",
      "porta-venezia",
    ];

    const summaries: HomeZoneSummary[] = orderedZones
      .map((zone) => {
        const entry = countsByZone.get(zone) ?? {
          total: 0,
          restaurants: 0,
          markets: 0,
          open: 0,
        };
        const meta = ZONE_META[zone];
        return {
          zone,
          count: entry.total,
          restaurantCount: entry.restaurants,
          marketCount: entry.markets,
          openCount: entry.open,
          ...meta,
        };
      })
      .filter((item) => item.count > 0);

    const pickedFlagships: Place[] = [];
    for (const slug of FLAGSHIP_SLUGS) {
      const match = bySlug.get(slug);
      if (match) {
        pickedFlagships.push(match);
      }
    }
    const flagships =
      pickedFlagships.length > 0 ? pickedFlagships : places.slice(0, 6);

    const openFlagship =
      flagships.find((p) => statusMap.get(p.id)?.isOpen) ?? flagships[0];

    return {
      restaurantCount: restaurants,
      marketCount: markets,
      openNowCount: openNow,
      zoneSummaries: summaries,
      flagshipPlaces: flagships,
      spotlightPlace: openFlagship ?? null,
      statusById: statusMap,
    };
  }, [places, nowUtc]);

  const instantMatches = useMemo(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      return { total: 0, top: [] as Place[] };
    }
    const matches = filterAndSortPlaces(
      places,
      { kind: "all", q: trimmed },
      nowUtc,
      statusById,
    );
    return {
      total: matches.length,
      top: matches.slice(0, 5),
    };
  }, [places, searchQuery, nowUtc, statusById]);

  function handleHeroSearch(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    setSearchFocused(false);
    router.push(
      trimmed ? `/explore?q=${encodeURIComponent(trimmed)}` : "/explore",
    );
  }

  const heroBoardZones = zoneSummaries.slice(0, 6);
  const spotlightStatus = spotlightPlace
    ? statusById.get(spotlightPlace.id)
    : null;

  return (
    <div className="min-h-dvh overflow-x-clip bg-canvas text-ink">
      {/* Vertical Suite Hero Surface with Soft Organic Sand Circle */}
      <div className="relative overflow-hidden border-b border-hairline">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-28 -top-28 h-[300px] w-[300px] rounded-full bg-sand sm:-right-32 sm:-top-32 sm:h-[420px] sm:w-[420px] lg:-right-36 lg:-top-40 lg:h-[480px] lg:w-[480px]"
        />

        {/* Airy Flat Navigation Header */}
        <header className="relative z-20 mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-6 sm:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-[21px] font-extrabold tracking-[-0.02em] text-ink"
          >
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 rounded-full bg-restaurant"
            />
            milano asia
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-7 text-[14.5px] font-semibold text-ink-muted md:flex"
          >
            <Link href="/explore" className="transition-colors hover:text-ink">
              Explore map
            </Link>
            <Link
              href="/explore?zone=paolo-sarpi"
              className="transition-colors hover:text-ink"
            >
              Paolo Sarpi
            </Link>
            <Link
              href="/explore?kind=market"
              className="transition-colors hover:text-ink"
            >
              Markets ({marketCount})
            </Link>
            <Link
              href="/explore?openNow=1"
              className="transition-colors hover:text-ink"
            >
              Open now ({openNowCount})
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSuggestOpen(true)}
              className="hidden text-[14px] font-semibold text-ink-muted transition-colors hover:text-ink sm:inline-flex"
            >
              Add a spot
            </button>
            <Link
              href="/explore"
              className="rounded-[12px] bg-ink px-5 py-2.5 text-[14px] font-bold text-canvas transition-colors hover:bg-ink/90"
            >
              Open map
            </Link>
          </div>
        </header>

        {/* Asymmetric Vertical Suite Hero */}
        <section className="relative z-10 mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-5 pb-16 pt-4 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:pb-20 lg:pt-6">
          {/* Left Column: Bold Geometric Display + Curved Underline + Pills + Search */}
          <div className="animate-fade-in-up space-y-6">
            <p className="text-[12px] font-extrabold uppercase tracking-[0.2em] text-restaurant">
              Asian kitchens &amp; markets in Milan
            </p>

            <h1 className="text-[46px] font-extrabold leading-[1.02] tracking-[-0.03em] text-ink sm:text-[62px] lg:text-[68px]">
              The{" "}
              <span className="relative inline-block">
                Asian guide
                <span
                  aria-hidden="true"
                  className="absolute -bottom-2 left-0 right-0"
                >
                  <svg
                    aria-hidden="true"
                    width="100%"
                    height="12"
                    viewBox="0 0 200 12"
                    preserveAspectRatio="none"
                  >
                    <path
                      d="M2 8 C 40 2, 80 11, 120 6 S 180 3, 198 7"
                      fill="none"
                      stroke="#C4552D"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </span>{" "}
              Milan deserved
            </h1>

            <p className="max-w-[460px] text-[16.5px] leading-[1.6] text-ink-muted">
              {restaurantCount} Asian restaurants and {marketCount} dedicated
              Asian supermarkets across Milan — zero non-Asian clutter, verified
              hours, and one-tap device directions.
            </p>

            {/* Clean White Rounded Pill Shortcuts */}
            <div className="flex flex-wrap gap-2.5">
              {QUICK_PILLS.map((pill) => {
                const Icon = pill.icon;
                return (
                  <Link
                    key={pill.label}
                    href={pill.href}
                    className="inline-flex items-center gap-2 rounded-full border border-hairline bg-surface px-4 py-2 text-[13px] font-bold text-ink-muted transition-colors hover:border-ink/40 hover:text-ink"
                  >
                    <Icon
                      className="h-4 w-4 text-ink-subtle"
                      strokeWidth={1.5}
                    />
                    {pill.label}
                  </Link>
                );
              })}
            </div>

            {/* Dual Vertical Suite CTA Row */}
            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link
                href="/explore"
                className="inline-flex items-center gap-2 rounded-[12px] bg-restaurant px-6 py-3.5 text-[15px] font-extrabold text-surface transition-colors hover:bg-restaurant/90"
              >
                <Compass className="h-4 w-4" strokeWidth={1.75} />
                Explore live map
              </Link>
              <button
                type="button"
                onClick={() => setSuggestOpen(true)}
                className="inline-flex items-center gap-2 rounded-[12px] border-[1.5px] border-ink bg-transparent px-5 py-3.5 text-[14px] font-bold text-ink transition-colors hover:bg-sand/60"
              >
                <Plus className="h-4 w-4" strokeWidth={1.75} />
                Suggest a spot
              </button>
            </div>

            {/* Instant Search Input */}
            <div ref={searchBoxRef} className="relative z-30 max-w-lg pt-1">
              <form
                onSubmit={handleHeroSearch}
                className="flex items-center gap-2 rounded-[14px] border border-hairline bg-surface p-1.5 shadow-[0_12px_30px_rgba(80,55,20,0.08)] focus-within:border-ink"
              >
                <Search
                  aria-hidden="true"
                  className="ml-3 h-4 w-4 shrink-0 text-ink-subtle"
                  strokeWidth={1.5}
                />
                <input
                  type="search"
                  enterKeyHint="search"
                  autoComplete="off"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(event) => {
                    setSearchQuery(event.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder="Search ramen, Sichuan, Kathay, or Via Paolo Sarpi"
                  aria-label="Search Milan Asian restaurants and markets"
                  className="w-full min-w-0 bg-transparent px-1 py-2 text-[14.5px] text-ink placeholder:text-ink-subtle focus:outline-none"
                />
                {searchQuery.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="rounded-full p-1.5 text-ink-subtle hover:bg-brief hover:text-ink"
                  >
                    <X className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                ) : null}
                <button
                  type="submit"
                  className="shrink-0 rounded-[10px] bg-ink px-4 py-2.5 text-[13px] font-bold text-canvas transition-colors hover:bg-ink/90"
                >
                  Search
                </button>
              </form>

              {searchFocused && searchQuery.trim().length >= 2 ? (
                <div className="animate-fade-in-up absolute left-0 right-0 top-[calc(100%+8px)] overflow-hidden rounded-[16px] border border-hairline bg-surface shadow-[0_20px_44px_rgba(80,55,20,0.16)]">
                  {instantMatches.top.length > 0 ? (
                    <>
                      <ul className="divide-y divide-hairline">
                        {instantMatches.top.map((match) => {
                          const status = statusById.get(match.id);
                          const estimated = match.hoursSource === "estimated";
                          return (
                            <li key={match.id}>
                              <Link
                                href={`/place/${match.slug}`}
                                onClick={() => setSearchFocused(false)}
                                className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-canvas"
                              >
                                <div className="flex min-w-0 items-center gap-3">
                                  <span
                                    aria-hidden="true"
                                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                                      match.kind === "restaurant"
                                        ? "bg-restaurant"
                                        : "bg-market"
                                    }`}
                                  />
                                  <div className="min-w-0">
                                    <p className="truncate text-[14px] font-bold text-ink">
                                      {match.name}
                                    </p>
                                    <p className="truncate text-[12.5px] text-ink-muted">
                                      {ZONE_LABELS[match.zone]} ·{" "}
                                      {match.nearestMetro.line}{" "}
                                      {match.nearestMetro.station}
                                    </p>
                                  </div>
                                </div>
                                {status ? (
                                  <span
                                    className={`shrink-0 text-[12px] font-bold ${
                                      estimated
                                        ? "text-ink-subtle"
                                        : status.isOpen
                                          ? "text-open"
                                          : "text-closed"
                                    }`}
                                  >
                                    {estimated
                                      ? "Est. hours"
                                      : status.isOpen
                                        ? "Open"
                                        : "Closed"}
                                  </span>
                                ) : null}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                      <Link
                        href={`/explore?q=${encodeURIComponent(searchQuery.trim())}`}
                        onClick={() => setSearchFocused(false)}
                        className="flex items-center justify-between border-t border-hairline bg-brief px-4 py-3 text-[13px] font-bold text-ink transition-colors hover:bg-sand/70"
                      >
                        <span>
                          See all {instantMatches.total}{" "}
                          {instantMatches.total === 1 ? "match" : "matches"} on
                          map
                        </span>
                        <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                      </Link>
                    </>
                  ) : (
                    <p className="px-4 py-3.5 text-[13.5px] text-ink-muted">
                      No exact matches for &ldquo;{searchQuery.trim()}&rdquo;.
                      Try a district, dish, or metro stop.
                    </p>
                  )}
                </div>
              ) : null}
            </div>
          </div>

          {/* Right Column: Vertical Suite Layered Product Card Stack */}
          <div className="relative pt-2 pb-4 lg:pt-24 lg:pb-16">
            {/* Top-right floating speech bubble with live Milan spot */}
            {spotlightPlace ? (
              <Link
                href={`/place/${spotlightPlace.slug}`}
                className="relative z-20 mb-4 ml-auto block max-w-[300px] rounded-[16px_16px_4px_16px] border border-hairline/80 bg-surface px-4 py-3 text-[13px] leading-snug text-ink shadow-[0_12px_30px_rgba(80,55,20,0.16)] transition-transform hover:-translate-y-0.5 lg:absolute lg:right-0 lg:top-0 lg:mb-0"
              >
                <p className="text-ink">
                  Tonight:{" "}
                  <strong className="font-bold">{spotlightPlace.name}</strong> —{" "}
                  {spotlightPlace.address.split(",")[0]}
                  {spotlightStatus?.isOpen ? " · Open now" : ""}
                </p>
                <p className="mt-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-subtle">
                  {ZONE_LABELS[spotlightPlace.zone]} · Asian-only verified
                </p>
              </Link>
            ) : null}

            {/* Main Elevated White District Schedule Card */}
            <div className="relative z-10 rounded-[18px] bg-surface p-5 shadow-[0_24px_54px_rgba(80,55,20,0.14)] sm:p-6">
              <div className="mb-4 flex items-baseline justify-between gap-2">
                <span className="text-[17px] font-extrabold text-ink">
                  Milan today · By district
                </span>
                <span className="text-[12px] font-medium text-ink-subtle tabular-nums">
                  {places.length} spots · {openNowCount} open
                </span>
              </div>

              {/* 6-column Vertical Suite color-block neighborhood board */}
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                {heroBoardZones.map((item) => {
                  const restBlocks = Math.max(
                    1,
                    Math.min(2, Math.ceil(item.restaurantCount / 14)),
                  );
                  const hasMarkets = item.marketCount > 0;
                  const hasManyOpen = item.openCount >= 5;
                  return (
                    <Link
                      key={item.zone}
                      href={`/explore?zone=${item.zone}`}
                      title={`${ZONE_LABELS[item.zone]}: ${item.restaurantCount} restaurants, ${item.marketCount} markets`}
                      className="group flex flex-col gap-1.5 rounded-[10px] p-1 transition-colors hover:bg-canvas"
                    >
                      <div className="text-center text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-ink-subtle group-hover:text-ink">
                        {item.shortLabel}
                      </div>
                      <div className="h-[26px] rounded-[7px] bg-restaurant opacity-92" />
                      {hasMarkets ? (
                        <div className="h-[16px] rounded-[7px] bg-market opacity-92" />
                      ) : null}
                      {hasManyOpen ? (
                        <div className="h-[16px] rounded-[7px] bg-saffron opacity-92" />
                      ) : null}
                      {restBlocks > 1 ? (
                        <div className="h-[22px] rounded-[7px] bg-restaurant/85" />
                      ) : null}
                      <div className="flex h-[18px] items-center justify-center rounded-[7px] border-[1.5px] border-dashed border-hairline-dashed text-[10px] font-bold text-ink-subtle tabular-nums">
                        {item.count}
                      </div>
                    </Link>
                  );
                })}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-end gap-4 border-t border-hairline pt-3 text-[12px] font-semibold text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-restaurant" />
                  Restaurants ({restaurantCount})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-market" />
                  Markets ({marketCount})
                </span>
              </div>
            </div>

            {/* Bottom-left Dark Espresso Floating Callout */}
            <div className="relative z-20 mt-4 flex items-center justify-between gap-4 rounded-[14px] bg-ink px-4 py-3.5 text-canvas shadow-[0_16px_40px_rgba(51,38,26,0.32)] sm:inline-flex lg:absolute lg:-bottom-2 lg:-left-6 lg:mt-0">
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-canvas/70 tabular-nums">
                  Milan time · {milanTime}
                </p>
                <p className="text-[18px] font-extrabold tabular-nums">
                  {openNowCount} spots open
                </p>
              </div>
              <Link
                href="/explore?openNow=1"
                className="rounded-[9px] bg-restaurant px-3.5 py-2 text-[12.5px] font-extrabold text-surface transition-colors hover:bg-restaurant/90 whitespace-nowrap"
              >
                See open →
              </Link>
            </div>
          </div>
        </section>
      </div>

      <main>
        {/* Neighborhoods Grid */}
        <section
          aria-label="Explore Milan districts"
          className="border-b border-hairline py-14"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[12px] font-extrabold uppercase tracking-[0.18em] text-restaurant">
                  Milan by district
                </p>
                <h2 className="mt-1 text-[30px] font-extrabold tracking-[-0.025em] text-ink sm:text-[36px]">
                  Jump straight into a neighborhood
                </h2>
              </div>

              <Link
                href="/explore"
                className="inline-flex items-center gap-1.5 text-[14px] font-bold text-ink transition-colors hover:text-restaurant"
              >
                View all {places.length} spots
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {zoneSummaries.map((item) => (
                <Link
                  key={item.zone}
                  href={`/explore?zone=${item.zone}`}
                  className="group flex flex-col justify-between rounded-[18px] border border-hairline bg-surface p-5 transition-colors hover:border-ink/40"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <MetroBadge line={item.metroLine} size="md" />
                      <span className="rounded-full bg-canvas px-2.5 py-0.5 text-[12px] font-bold text-ink-muted tabular-nums">
                        {item.count} spots
                      </span>
                    </div>

                    <h3 className="mt-3.5 text-[20px] font-extrabold tracking-[-0.02em] text-ink transition-colors group-hover:text-restaurant">
                      {ZONE_LABELS[item.zone]}
                    </h3>
                    <p className="mt-1.5 text-[13.5px] leading-[1.55] text-ink-muted">
                      {item.blurb}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-hairline pt-3 text-[12.5px] font-semibold text-ink-subtle tabular-nums">
                    <span>
                      {item.restaurantCount} kitchens · {item.marketCount}{" "}
                      markets
                    </span>
                    <ArrowRight
                      className="h-4 w-4 text-ink transition-transform group-hover:translate-x-0.5"
                      strokeWidth={1.75}
                    />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Flagship Paolo Sarpi Staples */}
        <section
          aria-label="Paolo Sarpi essentials"
          className="border-b border-hairline py-14"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[12px] font-extrabold uppercase tracking-[0.18em] text-market">
                  Paolo Sarpi staples
                </p>
                <h2 className="mt-1 text-[30px] font-extrabold tracking-[-0.025em] text-ink sm:text-[36px]">
                  Six reliable stops to start with
                </h2>
              </div>

              <Link
                href="/explore?zone=paolo-sarpi"
                className="inline-flex items-center gap-1.5 text-[14px] font-bold text-ink transition-colors hover:text-restaurant"
              >
                All Chinatown spots
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {flagshipPlaces.map((place) => {
                const status = statusById.get(place.id);
                const isRestaurant = place.kind === "restaurant";
                const isEstimated = place.hoursSource === "estimated";
                const placeTypography = getPlaceTypography(place);
                const categoryLabel = isRestaurant
                  ? CUISINE_LABELS[
                      place.cuisines.find(
                        (c) => c !== "chinese" && c !== "japanese",
                      ) ??
                        place.cuisines[0] ??
                        "chinese"
                    ]
                  : MARKET_SCALE_LABELS[place.scale];

                return (
                  <article
                    key={place.id}
                    className="flex flex-col overflow-hidden rounded-[18px] border border-hairline bg-surface shadow-[0_8px_24px_rgba(80,55,20,0.06)]"
                  >
                    <Link
                      href={`/place/${place.slug}`}
                      className="relative block h-[176px] overflow-hidden bg-brief"
                    >
                      {place.thumbnailUrl ? (
                        <img
                          src={place.thumbnailUrl}
                          alt={place.name}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                        />
                      ) : null}
                      <span
                        className={`absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-bold text-surface ${
                          isRestaurant ? "bg-restaurant" : "bg-market"
                        }`}
                      >
                        {categoryLabel}
                      </span>

                      {status ? (
                        <span
                          className={`absolute bottom-3 right-3 rounded-full px-2.5 py-0.5 text-[11.5px] font-bold ${
                            isEstimated
                              ? "bg-surface/95 text-ink-muted"
                              : status.isOpen
                                ? "bg-open text-surface"
                                : "bg-ink/90 text-canvas"
                          }`}
                        >
                          {isEstimated
                            ? "Est. hours"
                            : status.isOpen
                              ? "Open now"
                              : "Closed"}
                        </span>
                      ) : null}
                    </Link>

                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <div className="flex items-baseline justify-between gap-2">
                          <Link
                            href={`/place/${place.slug}`}
                            className="min-w-0"
                          >
                            <h3
                              className={`${placeTypography.titleClassName} truncate text-[20px] font-extrabold leading-tight text-ink transition-colors hover:text-restaurant`}
                            >
                              {place.name}
                            </h3>
                          </Link>
                          <span className="shrink-0 text-[13px] font-bold text-ink-subtle">
                            {formatPriceTier(place.priceTier)}
                          </span>
                        </div>

                        <div className="mt-1 flex items-center gap-2 text-[13px] text-ink-subtle">
                          {place.nativeName ? (
                            <span
                              lang={placeTypography.nativeLang}
                              className={placeTypography.nativeClassName}
                            >
                              {place.nativeName}
                            </span>
                          ) : null}
                          {place.googleRating ? (
                            <span className="inline-flex items-center gap-1 font-bold text-ink tabular-nums">
                              <Star
                                className="h-3.5 w-3.5 text-saffron"
                                fill="currentColor"
                              />
                              {place.googleRating.toFixed(1)}
                            </span>
                          ) : null}
                        </div>

                        <p className="mt-2.5 line-clamp-2 text-[13.5px] leading-[1.55] text-ink-muted">
                          {place.shortPreview}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-hairline pt-3.5">
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-[12.5px] font-semibold text-ink-muted">
                          <MetroBadge line={place.nearestMetro.line} />
                          <span className="truncate">
                            {place.nearestMetro.station} (
                            {place.nearestMetro.walkMinutes}m)
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => openNativeDirections(place)}
                          aria-label={`Directions to ${place.name}`}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-[10px] border border-hairline bg-canvas px-3 py-1.5 text-[12.5px] font-bold text-ink transition-colors hover:border-ink"
                        >
                          <Navigation
                            className="h-3.5 w-3.5"
                            strokeWidth={1.75}
                          />
                          Directions
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Clean Quiet Footer */}
      <footer className="py-10">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-6 px-5 sm:px-8 md:flex-row md:items-center">
          <div className="max-w-lg space-y-2">
            <div className="inline-flex items-center gap-2 text-[17px] font-extrabold tracking-[-0.02em] text-ink">
              <span
                aria-hidden="true"
                className="h-3 w-3 rounded-full bg-restaurant"
              />
              milano asia
            </div>
            <p className="text-[13.5px] leading-[1.6] text-ink-muted">
              A strictly Asian Milan dining and supermarket guide. Friend
              additions and edits are reviewed before going live to keep hours,
              pins, and listings clean.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-[13.5px] font-bold">
            <Link
              href="/explore"
              className="rounded-[12px] border border-hairline bg-surface px-4 py-2 text-ink transition-colors hover:border-ink/40"
            >
              Explore map
            </Link>
            <Link
              href="/explore?kind=restaurant"
              className="rounded-[12px] border border-hairline bg-surface px-4 py-2 text-ink transition-colors hover:border-ink/40"
            >
              Restaurants
            </Link>
            <Link
              href="/explore?kind=market"
              className="rounded-[12px] border border-hairline bg-surface px-4 py-2 text-ink transition-colors hover:border-ink/40"
            >
              Markets
            </Link>
            <button
              type="button"
              onClick={() => setSuggestOpen(true)}
              className="rounded-[12px] bg-ink px-4 py-2 text-canvas transition-colors hover:bg-ink/90"
            >
              Suggest a spot
            </button>
          </div>
        </div>
      </footer>

      <SuggestPlaceModal
        open={suggestOpen}
        onClose={() => setSuggestOpen(false)}
      />
    </div>
  );
}
