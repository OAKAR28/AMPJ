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
import { ThemeSwitcher } from "@/features/theme/ThemeSwitcher";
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
    label: "Ramen",
    href: "/explore?kind=restaurant&cuisine=ramen",
    icon: UtensilsCrossed,
  },
  {
    label: "Open now",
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
      if (status.isOpen) {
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
  const maxBoardCount = Math.max(
    1,
    ...heroBoardZones.map((item) => item.count),
  );
  const spotlightStatus = spotlightPlace
    ? statusById.get(spotlightPlace.id)
    : null;

  return (
    <div className="min-h-dvh overflow-x-clip text-ink">
      {/* Glass-Gradient Hero Surface with Subtle Drifting Ambient Orbs */}
      <div className="relative overflow-hidden border-b border-hairline">
        <div
          aria-hidden="true"
          className="ambient-orb-1 pointer-events-none absolute -right-24 -top-24 h-[340px] w-[340px] rounded-full blur-2xl sm:-right-28 sm:-top-28 sm:h-[460px] sm:w-[460px] lg:-right-28 lg:-top-32 lg:h-[520px] lg:w-[520px]"
        />
        <div
          aria-hidden="true"
          className="ambient-orb-2 pointer-events-none absolute -left-24 bottom-0 h-[280px] w-[280px] rounded-full blur-2xl sm:h-[360px] sm:w-[360px]"
        />

        {/* Quiet Single-Row Navigation Header */}
        <header className="relative z-30 mx-auto flex max-w-6xl items-center justify-between gap-2.5 px-4 py-4 sm:gap-4 sm:px-8 sm:py-5">
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-2 text-[18px] font-bold tracking-[-0.02em] text-ink whitespace-nowrap sm:text-[19px]"
          >
            <span
              aria-hidden="true"
              className="h-3 w-3 shrink-0 rounded-full bg-restaurant shadow-[var(--theme-accent-glow)]"
            />
            milano asia
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-7 text-[14px] font-medium text-ink-muted lg:flex"
          >
            <Link
              href="/explore"
              className="transition-colors hover:text-ink whitespace-nowrap"
            >
              Explore map
            </Link>
            <Link
              href="/explore?zone=paolo-sarpi"
              className="transition-colors hover:text-ink whitespace-nowrap"
            >
              Paolo Sarpi
            </Link>
            <Link
              href="/explore?kind=market"
              className="transition-colors hover:text-ink whitespace-nowrap tabular-nums"
            >
              Markets ({marketCount})
            </Link>
            <Link
              href="/explore?openNow=1"
              className="transition-colors hover:text-ink whitespace-nowrap tabular-nums"
            >
              Open now ({openNowCount})
            </Link>
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <ThemeSwitcher compact />
            <button
              type="button"
              onClick={() => setSuggestOpen(true)}
              className="hidden h-9 items-center px-2.5 text-[14px] font-medium text-ink-muted transition-colors hover:text-ink whitespace-nowrap sm:inline-flex"
            >
              Add a spot
            </button>
            <Link
              href="/explore"
              className="btn-accent-glow inline-flex h-9 items-center rounded-[10px] px-3.5 text-[13px] font-semibold whitespace-nowrap sm:px-4 sm:text-[13.5px]"
            >
              Open map
            </Link>
          </div>
        </header>

        {/* Balanced Asymmetric Split Hero */}
        <section className="relative z-10 mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-5 pb-16 pt-6 sm:px-8 lg:grid-cols-[1.08fr_1fr] lg:gap-12 lg:pb-20 lg:pt-8">
          {/* Left Column */}
          <div className="animate-fade-in-up space-y-6">
            <p className="text-[13.5px] font-semibold text-restaurant">
              Asian kitchens &amp; markets in Milan
            </p>

            <h1 className="text-[42px] font-bold leading-[1.08] tracking-[-0.03em] text-ink sm:text-[54px] lg:text-[62px]">
              The{" "}
              <span className="relative inline-block pb-1">
                Asian guide
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-1 left-0 right-0"
                >
                  <svg
                    aria-hidden="true"
                    width="100%"
                    height="10"
                    viewBox="0 0 200 10"
                    preserveAspectRatio="none"
                  >
                    <path
                      d="M2 7 C 44 2, 92 9, 136 5 S 182 3, 198 6"
                      fill="none"
                      stroke="var(--theme-restaurant)"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </span>{" "}
              Milan deserved
            </h1>

            <p className="max-w-[460px] text-[16px] leading-[1.6] text-ink-muted">
              {restaurantCount} Asian restaurants and {marketCount} dedicated
              Asian supermarkets across Milan — zero non-Asian clutter, verified
              hours, and one-tap device directions.
            </p>

            {/* Quick Shortcut Pills (Frosted Glass Hover Pills) */}
            <div className="flex flex-wrap gap-2">
              {QUICK_PILLS.map((pill) => {
                const Icon = pill.icon;
                return (
                  <Link
                    key={pill.label}
                    href={pill.href}
                    className="btn-glass-hover inline-flex h-9 items-center gap-2 rounded-[10px] px-3.5 text-[13px] font-medium text-ink-muted hover:text-ink whitespace-nowrap"
                  >
                    <Icon
                      className="h-4 w-4 shrink-0 text-ink-muted"
                      strokeWidth={1.5}
                    />
                    {pill.label}
                  </Link>
                );
              })}
            </div>

            {/* Matched-Height Gradient Shimmer & Frosted Glass Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/explore"
                className="btn-accent-glow inline-flex h-11 items-center justify-center gap-2 rounded-[11px] px-5 text-[14.5px] font-semibold whitespace-nowrap"
              >
                <Compass className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                Explore live map
              </Link>
              <button
                type="button"
                onClick={() => setSuggestOpen(true)}
                className="btn-glass-hover inline-flex h-11 items-center justify-center gap-2 rounded-[11px] px-5 text-[14.5px] font-semibold text-ink whitespace-nowrap"
              >
                <Plus className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                Suggest a spot
              </button>
            </div>

            {/* Instant Search Bar */}
            <div ref={searchBoxRef} className="relative z-30 max-w-lg pt-1">
              <form
                onSubmit={handleHeroSearch}
                className="glass-surface flex items-center gap-2 rounded-[13px] p-1.5 focus-within:border-ink"
              >
                <Search
                  aria-hidden="true"
                  className="ml-2.5 h-4 w-4 shrink-0 text-ink-muted"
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
                  className="w-full min-w-0 bg-transparent px-1 py-2 text-[14px] text-ink placeholder:text-ink-subtle focus:outline-none"
                />
                {searchQuery.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="rounded-[8px] p-1.5 text-ink-muted hover:bg-brief hover:text-ink"
                  >
                    <X className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                ) : null}
                <button
                  type="submit"
                  className="inline-flex h-9 shrink-0 items-center rounded-[8px] bg-ink px-4 text-[13px] font-semibold text-canvas transition-opacity hover:opacity-90 whitespace-nowrap"
                >
                  Search
                </button>
              </form>

              {searchFocused && searchQuery.trim().length >= 2 ? (
                <div className="animate-fade-in-up absolute left-0 right-0 top-[calc(100%+8px)] overflow-hidden rounded-[14px] border border-hairline bg-surface shadow-[var(--theme-shadow-floating)]">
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
                                    <p className="truncate text-[14px] font-semibold text-ink">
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
                                    className={`shrink-0 text-[12px] font-semibold whitespace-nowrap ${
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
                        className="flex items-center justify-between border-t border-hairline bg-brief px-4 py-3 text-[13px] font-semibold text-ink transition-colors hover:bg-sand"
                      >
                        <span>
                          See all {instantMatches.total}{" "}
                          {instantMatches.total === 1 ? "match" : "matches"} on
                          map
                        </span>
                        <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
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

          {/* Right Column: Unified Frosted-Glass District Board */}
          <div className="glass-elevated relative z-10 overflow-hidden rounded-[20px]">
            {/* Header Strip */}
            <div className="flex items-center justify-between gap-3 border-b border-hairline px-5 py-4 sm:px-6">
              <div>
                <h2 className="text-[16px] font-semibold text-ink">
                  Milan by district
                </h2>
                <p className="mt-0.5 text-[12.5px] text-ink-subtle tabular-nums">
                  Milan {milanTime} · {places.length} verified spots
                </p>
              </div>
              <Link
                href="/explore?openNow=1"
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] bg-tint-sage px-3 text-[12.5px] font-semibold text-open transition-opacity hover:opacity-85 tabular-nums whitespace-nowrap"
              >
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full bg-open"
                />
                {openNowCount} open now
              </Link>
            </div>

            {/* Proportional 6-District Bar Chart Aligned on One Baseline */}
            <div className="px-5 py-5 sm:px-6">
              <div className="grid grid-cols-6 gap-2 sm:gap-3">
                {heroBoardZones.map((item) => {
                  const totalPx = Math.max(
                    24,
                    Math.round(Math.sqrt(item.count / maxBoardCount) * 108),
                  );
                  const marketPx =
                    item.marketCount > 0
                      ? Math.max(
                          8,
                          Math.round((item.marketCount / item.count) * totalPx),
                        )
                      : 0;
                  const restaurantPx = Math.max(10, totalPx - marketPx);

                  return (
                    <Link
                      key={item.zone}
                      href={`/explore?zone=${item.zone}`}
                      title={`${ZONE_LABELS[item.zone]}: ${item.restaurantCount} restaurants, ${item.marketCount} markets`}
                      className="group flex flex-col items-center rounded-[10px] p-1.5 transition-colors hover:bg-canvas"
                    >
                      <div className="flex h-[116px] w-full flex-col justify-end gap-1">
                        {marketPx > 0 ? (
                          <div
                            className="w-full rounded-[6px] bg-market shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]"
                            style={{ height: `${marketPx}px` }}
                          />
                        ) : null}
                        <div
                          className="w-full rounded-[6px] shadow-[inset_0_1px_0_rgba(255,255,255,0.24)]"
                          style={{
                            height: `${restaurantPx}px`,
                            backgroundColor: "var(--theme-restaurant)",
                            backgroundImage: "var(--theme-accent-gradient)",
                          }}
                        />
                      </div>

                      <span className="mt-2.5 text-[13px] font-semibold text-ink tabular-nums">
                        {item.count}
                      </span>
                      <span className="mt-0.5 text-[11.5px] font-medium text-ink-muted group-hover:text-ink">
                        {item.shortLabel}
                      </span>
                    </Link>
                  );
                })}
              </div>

              {/* Clean Legend */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3.5 text-[12px] font-medium text-ink-muted tabular-nums">
                <div className="flex items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-restaurant" />
                    Restaurants ({restaurantCount})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-market" />
                    Markets ({marketCount})
                  </span>
                </div>
                <span className="text-ink-subtle">Asian-only catalog</span>
              </div>
            </div>

            {/* Integrated Tonight Spotlight Footer */}
            {spotlightPlace ? (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline bg-brief px-5 py-4 sm:px-6">
                <Link
                  href={`/place/${spotlightPlace.slug}`}
                  className="group min-w-0 flex-1"
                >
                  <p className="text-[12px] font-medium text-ink-subtle">
                    Tonight in {ZONE_LABELS[spotlightPlace.zone]}
                    {spotlightStatus?.isOpen ? " · Open now" : ""}
                  </p>
                  <p className="mt-0.5 truncate text-[14.5px] font-semibold text-ink transition-colors group-hover:text-restaurant">
                    {spotlightPlace.name}
                    <span className="font-normal text-ink-muted">
                      {" "}
                      — {spotlightPlace.address.split(",")[0]}
                    </span>
                  </p>
                </Link>

                <Link
                  href="/explore?openNow=1"
                  className="btn-accent-glow inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] px-3.5 text-[13px] font-semibold whitespace-nowrap"
                >
                  See open
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </Link>
              </div>
            ) : null}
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
                <p className="text-[13px] font-semibold text-restaurant">
                  Milan by district
                </p>
                <h2 className="mt-1 text-[28px] font-bold tracking-[-0.025em] text-ink sm:text-[32px]">
                  Jump straight into a neighborhood
                </h2>
              </div>

              <Link
                href="/explore"
                className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-ink transition-colors hover:text-restaurant whitespace-nowrap"
              >
                View all {places.length} spots
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {zoneSummaries.map((item) => (
                <Link
                  key={item.zone}
                  href={`/explore?zone=${item.zone}`}
                  className="glass-surface glass-card-hover group flex flex-col justify-between rounded-[16px] p-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <MetroBadge line={item.metroLine} size="md" />
                      <span className="text-[12.5px] font-medium text-ink-subtle tabular-nums">
                        {item.count} spots
                      </span>
                    </div>

                    <h3 className="mt-3.5 text-[18px] font-semibold tracking-[-0.015em] text-ink transition-colors group-hover:text-restaurant">
                      {ZONE_LABELS[item.zone]}
                    </h3>
                    <p className="mt-1.5 text-[13.5px] leading-[1.55] text-ink-muted">
                      {item.blurb}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-hairline pt-3 text-[12.5px] font-medium text-ink-subtle tabular-nums">
                    <span>
                      {item.restaurantCount} kitchens · {item.marketCount}{" "}
                      markets
                    </span>
                    <ArrowRight
                      className="h-4 w-4 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                      strokeWidth={1.5}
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
                <p className="text-[13px] font-semibold text-market">
                  Paolo Sarpi staples
                </p>
                <h2 className="mt-1 text-[28px] font-bold tracking-[-0.025em] text-ink sm:text-[32px]">
                  Six reliable stops to start with
                </h2>
              </div>

              <Link
                href="/explore?zone=paolo-sarpi"
                className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-ink transition-colors hover:text-restaurant whitespace-nowrap"
              >
                All Chinatown spots
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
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
                    className="glass-surface glass-card-hover flex flex-col overflow-hidden rounded-[16px]"
                  >
                    <Link
                      href={`/place/${place.slug}`}
                      className="relative block h-[180px] overflow-hidden bg-brief"
                    >
                      {place.thumbnailUrl ? (
                        <img
                          src={place.thumbnailUrl}
                          alt={place.name}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : null}
                      <span
                        className={`absolute left-3 top-3 inline-flex items-center rounded-[8px] px-2.5 py-1 text-[11.5px] font-semibold ${
                          isRestaurant
                            ? "bg-restaurant text-on-restaurant"
                            : "bg-market text-on-market"
                        }`}
                      >
                        {categoryLabel}
                      </span>

                      {status ? (
                        <span
                          className={`absolute bottom-3 right-3 rounded-[8px] px-2.5 py-1 text-[11.5px] font-semibold ${
                            isEstimated
                              ? "bg-[var(--theme-overlay-light)] text-ink-muted"
                              : status.isOpen
                                ? "bg-open text-on-open"
                                : "bg-[var(--theme-overlay-dark)] text-[var(--theme-on-overlay-dark)]"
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
                              className={`${placeTypography.titleClassName} truncate text-[18px] font-semibold leading-snug text-ink transition-colors hover:text-restaurant`}
                            >
                              {place.name}
                            </h3>
                          </Link>
                          <span className="shrink-0 text-[13px] font-medium text-ink-subtle tabular-nums">
                            {formatPriceTier(place.priceTier)}
                          </span>
                        </div>

                        <div className="mt-1 flex items-center gap-2 text-[13px] text-ink-subtle">
                          {place.nativeName ? (
                            <span
                              lang={placeTypography.nativeLang}
                              className={`${placeTypography.nativeClassName} truncate`}
                            >
                              {place.nativeName}
                            </span>
                          ) : null}
                          {place.googleRating ? (
                            <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-ink tabular-nums">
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

                      <div className="mt-4 flex items-center justify-between gap-3 border-t border-hairline pt-3.5">
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-[12.5px] font-medium text-ink-muted tabular-nums">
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
                          className="btn-glass-hover inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] px-3 text-[12.5px] font-semibold text-ink whitespace-nowrap"
                        >
                          <Navigation
                            className="h-3.5 w-3.5 shrink-0"
                            strokeWidth={1.5}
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

      {/* Clean Quiet Footer with EU/IT Legal & Data Attribution */}
      <footer className="py-10">
        <div className="mx-auto max-w-6xl space-y-6 px-5 sm:px-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-lg space-y-2">
              <div className="inline-flex items-center gap-2 text-[16px] font-bold tracking-[-0.02em] text-ink">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full bg-restaurant"
                />
                milano asia
              </div>
              <p className="text-[13.5px] leading-[1.6] text-ink-muted">
                A strictly Asian Milan dining and supermarket guide. Friend
                additions and edits are security-scanned and reviewed before
                going live.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[13.5px] font-semibold">
              <Link
                href="/explore"
                className="btn-glass-hover inline-flex h-9 items-center rounded-[10px] px-3.5 text-ink whitespace-nowrap"
              >
                Explore map
              </Link>
              <Link
                href="/explore?kind=restaurant"
                className="btn-glass-hover inline-flex h-9 items-center rounded-[10px] px-3.5 text-ink whitespace-nowrap"
              >
                Restaurants
              </Link>
              <Link
                href="/explore?kind=market"
                className="btn-glass-hover inline-flex h-9 items-center rounded-[10px] px-3.5 text-ink whitespace-nowrap"
              >
                Markets
              </Link>
              <button
                type="button"
                onClick={() => setSuggestOpen(true)}
                className="btn-accent-glow inline-flex h-9 items-center rounded-[10px] px-4 whitespace-nowrap"
              >
                Suggest a spot
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-5 text-[12px] text-ink-subtle">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <Link
                href="/legal"
                className="font-medium text-ink-muted underline underline-offset-4 transition-colors hover:text-ink"
              >
                Privacy, Cookies &amp; Legal (GDPR / IT)
              </Link>
              <span>Zero tracking cookies</span>
              <span>14+ Italy / 16+ EU submissions</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>Live hours &amp; photos Powered by Google</span>
              <span>·</span>
              <span>Map data © OpenStreetMap contributors</span>
            </div>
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
