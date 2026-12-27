import { describe, expect, it } from "vitest";
import { parseOsmOpeningHours } from "../services/osmHours";

describe("parseOsmOpeningHours", () => {
  it("parses split shifts and closed days from OSM opening_hours", () => {
    const parsed = parseOsmOpeningHours(
      "Tu-Su 12:00-15:00,18:30-23:00; Mo off",
      "restaurant",
    );
    expect(parsed.parsedFromOsm).toBe(true);
    expect(parsed.openingHours.mon).toEqual([]);
    expect(parsed.openingHours.tue).toEqual([
      { open: "12:00", close: "15:00" },
      { open: "18:30", close: "23:00" },
    ]);
    expect(parsed.openingHours.sun).toEqual([
      { open: "12:00", close: "15:00" },
      { open: "18:30", close: "23:00" },
    ]);
  });

  it("parses 24/7 and overnight closing rules", () => {
    const always = parseOsmOpeningHours("24/7", "market");
    expect(always.parsedFromOsm).toBe(true);
    expect(always.openingHours.mon).toEqual([
      { open: "00:00", close: "00:00" },
    ]);

    const late = parseOsmOpeningHours("Fr-Sa 18:30-01:30", "restaurant");
    expect(late.parsedFromOsm).toBe(true);
    expect(late.openingHours.fri).toEqual([{ open: "18:30", close: "01:30" }]);
    expect(late.openingHours.sat).toEqual([{ open: "18:30", close: "01:30" }]);
  });

  it("falls back to realistic Milan schedules when OSM omits hours", () => {
    const fallbackMarket = parseOsmOpeningHours(undefined, "market");
    expect(fallbackMarket.parsedFromOsm).toBe(false);
    expect(fallbackMarket.openingHours.mon).toEqual([
      { open: "09:30", close: "20:00" },
    ]);
    expect(fallbackMarket.openingHours.sun).toEqual([
      { open: "10:00", close: "19:30" },
    ]);
  });
});
