import { describe, expect, it } from "vitest";
import type { Place } from "../entities/place.schema";
import {
  buildHumanMarketCopy,
  buildHumanRestaurantCopy,
} from "../services/placeCopy";
import { getPlaceTypography } from "../services/placeTypography";

const BASE_HOURS = {
  mon: [{ open: "12:00", close: "15:00" }],
  tue: [{ open: "12:00", close: "15:00" }],
  wed: [{ open: "12:00", close: "15:00" }],
  thu: [{ open: "12:00", close: "15:00" }],
  fri: [{ open: "12:00", close: "15:00" }],
  sat: [{ open: "12:00", close: "15:00" }],
  sun: [],
};

function makeFixture(
  overrides: Partial<Place> & { kind: "restaurant" | "market" },
): Place {
  const shared = {
    id: "test-1",
    slug: "test-spot",
    name: "Test Spot",
    zone: "paolo-sarpi" as const,
    nearestMetro: {
      line: "M5" as const,
      station: "Monumentale",
      walkMinutes: 5,
    },
    address: "Via Paolo Sarpi 10, 20154 Milano",
    coordinates: { lat: 45.481, lng: 9.175 },
    priceTier: 2 as const,
    thumbnailUrl: null,
    shortPreview: "Neighborhood dining spot in Paolo Sarpi.",
    fieldBrief: {
      summary: "Neighborhood dining spot in Paolo Sarpi with regional dishes.",
      mustTry: ["Dish A", "Dish B", "Dish C"],
      practicalNotes: ["Note A", "Note B"],
    },
    externalLinks: {},
    openingHours: BASE_HOURS,
    lastVerified: "2026-12-20",
    version: 1,
  };
  if (overrides.kind === "market") {
    return {
      ...shared,
      scale: "supermarket",
      regionsStocked: ["pan-asian"],
      stockTags: ["fresh-produce"],
      ...overrides,
      kind: "market",
    };
  }
  return {
    ...shared,
    cuisines: ["chinese"],
    diningStyle: "authentic",
    dietaryTags: [],
    ...overrides,
    kind: "restaurant",
  };
}

describe("human place copy builder & authentic script typography", () => {
  it("writes natural restaurant copy with street & cuisine and zero API/OSM jargon", () => {
    const copy = buildHumanRestaurantCopy({
      name: "Old Chengdu",
      address: "Via Paolo Sarpi 54, 20154 Milano",
      zone: "paolo-sarpi",
      nearestMetro: { line: "M5", station: "Monumentale", walkMinutes: 6 },
      cuisines: ["chinese", "sichuan"],
      diningStyle: "authentic",
    });

    expect(copy.shortPreview.length).toBeLessThanOrEqual(114);
    expect(copy.shortPreview).toContain("Via Paolo Sarpi 54");
    expect(copy.fieldBrief.summary).toContain("Old Chengdu");
    expect(copy.fieldBrief.summary).toContain("M5 Monumentale");
    expect(copy.fieldBrief.summary).not.toMatch(
      /openstreetmap|building coordinates|mapped/i,
    );
  });

  it("writes natural supermarket and mini-market copy with zero API mentions", () => {
    const market = buildHumanMarketCopy({
      name: "Chineat",
      address: "Via Paolo Sarpi 15, 20154 Milano",
      zone: "paolo-sarpi",
      nearestMetro: { line: "M5", station: "Monumentale", walkMinutes: 5 },
      scale: "supermarket",
    });

    expect(market.shortPreview.length).toBeLessThanOrEqual(114);
    expect(market.fieldBrief.summary).toContain("Asian supermarket");
    expect(market.fieldBrief.summary).not.toMatch(
      /openstreetmap|doorway coordinates|mapped/i,
    );
  });

  it("pairs authentic script fonts and lang codes to each venue cuisine/origin", () => {
    const ramenSpot = makeFixture({
      kind: "restaurant",
      cuisines: ["japanese", "ramen"],
    });
    const sichuanSpot = makeFixture({
      kind: "restaurant",
      cuisines: ["chinese", "sichuan"],
    });
    const koreanSpot = makeFixture({
      kind: "restaurant",
      cuisines: ["korean"],
    });
    const thaiSpot = makeFixture({
      kind: "restaurant",
      cuisines: ["thai"],
    });
    const marketSpot = makeFixture({
      kind: "market",
      scale: "supermarket",
      regionsStocked: ["chinese", "pan-asian"],
    });

    expect(getPlaceTypography(ramenSpot).nativeLang).toBe("ja");
    expect(getPlaceTypography(ramenSpot).titleClassName).toContain(
      "font-place-jp",
    );
    expect(getPlaceTypography(sichuanSpot).nativeLang).toBe("zh-Hans");
    expect(getPlaceTypography(koreanSpot).nativeLang).toBe("ko");
    expect(getPlaceTypography(thaiSpot).nativeLang).toBe("th");
    expect(getPlaceTypography(marketSpot).titleClassName).toContain(
      "font-place-market",
    );
  });
});
