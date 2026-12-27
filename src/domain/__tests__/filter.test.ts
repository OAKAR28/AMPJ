import { describe, expect, it } from "vitest";
import type { OpeningHours, Place } from "../entities/place.schema";
import { filterAndSortPlaces } from "../services/filter";

const ALWAYS_DAYTIME: OpeningHours = {
  mon: [{ open: "10:00", close: "20:00" }],
  tue: [{ open: "10:00", close: "20:00" }],
  wed: [{ open: "10:00", close: "20:00" }],
  thu: [{ open: "10:00", close: "20:00" }],
  fri: [{ open: "10:00", close: "20:00" }],
  sat: [{ open: "10:00", close: "20:00" }],
  sun: [{ open: "10:00", close: "20:00" }],
};

const EVENING_ONLY: OpeningHours = {
  mon: [],
  tue: [{ open: "18:30", close: "23:00" }],
  wed: [{ open: "18:30", close: "23:00" }],
  thu: [{ open: "18:30", close: "23:00" }],
  fri: [{ open: "18:30", close: "23:00" }],
  sat: [{ open: "18:30", close: "23:00" }],
  sun: [{ open: "18:30", close: "23:00" }],
};

const SAMPLE_PLACES: Place[] = [
  {
    id: "r-sichuan",
    slug: "sichuan-house",
    name: "Sichuan House",
    nativeName: "川味小馆",
    kind: "restaurant",
    zone: "paolo-sarpi",
    nearestMetro: { line: "M5", station: "Monumentale", walkMinutes: 4 },
    address: "Via Paolo Sarpi 12, 20154 Milano",
    coordinates: { lat: 45.4812, lng: 9.1765 },
    priceTier: 2,
    thumbnailUrl: null,
    shortPreview:
      "Dry-pot numbing Sichuan dishes and hand-cut dan dan noodles.",
    fieldBrief: {
      summary:
        "Focused Sichuan kitchen with house chili oil and dry-pot specialties.",
      mustTry: ["Dan dan noodles", "Mapo tofu", "Dry-pot beef"],
      practicalNotes: ["Expect queue after 19:30", "Closed Mondays"],
    },
    externalLinks: {},
    openingHours: EVENING_ONLY,
    lastVerified: "2026-12-20",
    version: 1,
    cuisines: ["chinese", "sichuan"],
    diningStyle: "authentic",
    dietaryTags: ["solo-friendly"],
  },
  {
    id: "r-ayce",
    slug: "sakura-ayce",
    name: "Sakura AYCE",
    nativeName: "桜食べ放題",
    kind: "restaurant",
    zone: "porta-venezia",
    nearestMetro: { line: "M1", station: "Porta Venezia", walkMinutes: 3 },
    address: "Corso Buenos Aires 18, 20124 Milano",
    coordinates: { lat: 45.4765, lng: 9.2065 },
    priceTier: 2,
    thumbnailUrl: null,
    shortPreview: "Tablet-ordered all-you-can-eat sushi and hot rolls.",
    fieldBrief: {
      summary:
        "High-volume AYCE formula built for group lunches and quick dinners.",
      mustTry: ["Salmon sashimi", "Spicy tuna uramaki", "Gyoza"],
      practicalNotes: ["Fixed price dinner formula", "Water excluded"],
    },
    externalLinks: {},
    openingHours: ALWAYS_DAYTIME,
    lastVerified: "2026-12-20",
    version: 1,
    cuisines: ["japanese"],
    diningStyle: "ayce",
    dietaryTags: ["veg-friendly"],
  },
  {
    id: "m-super",
    slug: "sarpi-supermarket",
    name: "Sarpi Pan-Asian Market",
    nativeName: "大中华超市",
    kind: "market",
    zone: "paolo-sarpi",
    nearestMetro: { line: "M5", station: "Monumentale", walkMinutes: 5 },
    address: "Via Canonica 55, 20154 Milano",
    coordinates: { lat: 45.4801, lng: 9.1742 },
    priceTier: 1,
    thumbnailUrl: null,
    shortPreview: "Full-aisle pan-Asian supermarket with hotpot freezer wall.",
    fieldBrief: {
      summary:
        "Large self-service supermarket carrying Chinese, Japanese, and Korean staples.",
      mustTry: ["Sliced hotpot lamb", "Fresh bok choy", "10kg jasmine rice"],
      practicalNotes: ["Busiest Saturday afternoon", "Cards accepted"],
    },
    externalLinks: {},
    openingHours: ALWAYS_DAYTIME,
    lastVerified: "2026-12-20",
    version: 1,
    scale: "supermarket",
    regionsStocked: ["pan-asian", "chinese", "japanese", "korean"],
    stockTags: ["fresh-produce", "frozen-hotpot", "bulk-rice", "kitchenware"],
  },
  {
    id: "m-mini",
    slug: "tofu-corner",
    name: "Tofu Corner Shop",
    nativeName: "手工豆腐坊",
    kind: "market",
    zone: "loreto-padova",
    nearestMetro: { line: "M1", station: "Loreto", walkMinutes: 4 },
    address: "Via Padova 22, 20131 Milano",
    coordinates: { lat: 45.4875, lng: 9.2185 },
    priceTier: 1,
    thumbnailUrl: null,
    shortPreview: "Neighborhood shop making fresh firm tofu and wheat noodles.",
    fieldBrief: {
      summary:
        "Small counter shop supplying fresh morning tofu and house soy milk.",
      mustTry: ["Fresh firm tofu", "Unsweetened soy milk", "Alkaline noodles"],
      practicalNotes: [
        "Fresh tofu sells out by 16:00",
        "Cash preferred under €10",
      ],
    },
    externalLinks: {},
    openingHours: ALWAYS_DAYTIME,
    lastVerified: "2026-12-20",
    version: 1,
    scale: "mini-market",
    regionsStocked: ["chinese"],
    stockTags: ["fresh-tofu", "snacks-drinks"],
  },
];

// Tuesday 2026-12-15 14:00 Europe/Rome = 13:00Z (ALWAYS_DAYTIME open, EVENING_ONLY closed)
const TUESDAY_1400_ROME = new Date("2026-12-15T13:00:00Z");

describe("filterAndSortPlaces", () => {
  it("excludes AYCE spots when authenticOnly is enabled", () => {
    const results = filterAndSortPlaces(
      SAMPLE_PLACES,
      { kind: "restaurant", authenticOnly: true },
      TUESDAY_1400_ROME,
    );
    expect(results.map((p) => p.id)).toEqual(["r-sichuan"]);
  });

  it("intersects market scale and stockTag filters accurately", () => {
    const miniTofu = filterAndSortPlaces(
      SAMPLE_PLACES,
      { kind: "market", scale: "mini-market", stockTag: "fresh-tofu" },
      TUESDAY_1400_ROME,
    );
    expect(miniTofu.map((p) => p.id)).toEqual(["m-mini"]);

    const impossibleCombo = filterAndSortPlaces(
      SAMPLE_PLACES,
      { kind: "market", scale: "mini-market", stockTag: "frozen-hotpot" },
      TUESDAY_1400_ROME,
    );
    expect(impossibleCombo).toEqual([]);
  });

  it("supports CJK native script and multi-token search across metro/dishes", () => {
    const cjkMatch = filterAndSortPlaces(
      SAMPLE_PLACES,
      { kind: "all", q: "川味" },
      TUESDAY_1400_ROME,
    );
    expect(cjkMatch.map((p) => p.id)).toEqual(["r-sichuan"]);

    const multiTokenMatch = filterAndSortPlaces(
      SAMPLE_PLACES,
      { kind: "all", q: "monumentale hotpot" },
      TUESDAY_1400_ROME,
    );
    expect(multiTokenMatch.map((p) => p.id)).toEqual(["m-super"]);
  });

  it("sorts open places before closed places alphabetically by default", () => {
    const results = filterAndSortPlaces(
      SAMPLE_PLACES,
      { kind: "all" },
      TUESDAY_1400_ROME,
    );
    // Open at 14:00: Sakura AYCE, Sarpi Pan-Asian Market, Tofu Corner Shop
    // Closed at 14:00: Sichuan House
    expect(results.map((p) => p.id)).toEqual([
      "r-ayce",
      "m-super",
      "m-mini",
      "r-sichuan",
    ]);
  });

  it("filters by openNow and sorts by Haversine distance when userCoords provided", () => {
    const openOnly = filterAndSortPlaces(
      SAMPLE_PLACES,
      { kind: "all", openNow: true },
      TUESDAY_1400_ROME,
    );
    expect(openOnly.map((p) => p.id)).not.toContain("r-sichuan");

    // Near Loreto (closest to m-mini, then r-ayce, then r-sichuan, then m-super)
    const byDistance = filterAndSortPlaces(
      SAMPLE_PLACES,
      { kind: "all", userCoords: { lat: 45.4876, lng: 9.218 } },
      TUESDAY_1400_ROME,
    );
    expect(byDistance[0]?.id).toBe("m-mini");
    expect(byDistance[1]?.id).toBe("r-ayce");
  });

  it("sorts by priceTier ascending and descending when sortBy is specified", () => {
    const cheapFirst = filterAndSortPlaces(
      SAMPLE_PLACES,
      { kind: "all", sortBy: "price-asc" },
      TUESDAY_1400_ROME,
    );
    expect(cheapFirst[0]?.priceTier).toBe(1);
    expect(cheapFirst[cheapFirst.length - 1]?.priceTier).toBe(2);

    const expensiveFirst = filterAndSortPlaces(
      SAMPLE_PLACES,
      { kind: "all", sortBy: "price-desc" },
      TUESDAY_1400_ROME,
    );
    expect(expensiveFirst[0]?.priceTier).toBe(2);
    expect(expensiveFirst[expensiveFirst.length - 1]?.priceTier).toBe(1);
  });
});
