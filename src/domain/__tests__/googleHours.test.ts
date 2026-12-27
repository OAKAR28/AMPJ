import { describe, expect, it } from "vitest";
import { parseGoogleOpeningPeriods } from "../services/googleHours";

describe("parseGoogleOpeningPeriods", () => {
  it("parses Italian split lunch/dinner shifts and overnight closing", () => {
    const parsed = parseGoogleOpeningPeriods([
      // Monday lunch + dinner
      {
        open: { day: 1, hour: 12, minute: 0 },
        close: { day: 1, hour: 15, minute: 0 },
      },
      {
        open: { day: 1, hour: 18, minute: 30 },
        close: { day: 1, hour: 23, minute: 0 },
      },
      // Saturday overnight past midnight
      {
        open: { day: 6, hour: 18, minute: 0 },
        close: { day: 0, hour: 1, minute: 30 },
      },
      // Sunday daytime
      {
        open: { day: 0, hour: 10, minute: 0 },
        close: { day: 0, hour: 19, minute: 30 },
      },
    ]);

    expect(parsed).not.toBeNull();
    expect(parsed?.mon).toEqual([
      { open: "12:00", close: "15:00" },
      { open: "18:30", close: "23:00" },
    ]);
    expect(parsed?.tue).toEqual([]);
    expect(parsed?.sat).toEqual([{ open: "18:00", close: "01:30" }]);
    expect(parsed?.sun).toEqual([{ open: "10:00", close: "19:30" }]);
  });

  it("handles 24/7 Google Places format", () => {
    const parsed = parseGoogleOpeningPeriods([
      { open: { day: 0, hour: 0, minute: 0 } },
    ]);
    expect(parsed?.mon).toEqual([{ open: "00:00", close: "00:00" }]);
    expect(parsed?.sun).toEqual([{ open: "00:00", close: "00:00" }]);
  });

  it("returns null for empty or unusable period arrays", () => {
    expect(parseGoogleOpeningPeriods([])).toBeNull();
    expect(parseGoogleOpeningPeriods(undefined)).toBeNull();
  });
});
