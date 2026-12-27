import { describe, expect, it } from "vitest";
import {
  classifyMilanZone,
  formatCoordinates,
  formatDistance,
  haversineDistanceMeters,
} from "../services/geo";

describe("geo domain helpers", () => {
  it("computes accurate Haversine distances and monospace labels", () => {
    // La Ravioleria Sarpi -> Kathay (~290m)
    const meters = haversineDistanceMeters(
      { lat: 45.481309, lng: 9.175937 },
      { lat: 45.479782, lng: 9.172811 },
    );
    expect(meters).toBeGreaterThan(250);
    expect(meters).toBeLessThan(350);
    expect(formatDistance(324)).toBe("320M");
    expect(formatDistance(1420)).toBe("1.4KM");
    expect(formatCoordinates({ lat: 45.4813, lng: 9.1759 })).toBe(
      "45.4813° N, 9.1759° E",
    );
  });

  it("classifies Milan coordinates and street hints into zones", () => {
    expect(
      classifyMilanZone(
        { lat: 45.481309, lng: 9.175937 },
        "Via Paolo Sarpi 27",
      ),
    ).toBe("paolo-sarpi");
    expect(
      classifyMilanZone({ lat: 45.4526, lng: 9.1695 }, "Via Vigevano 33"),
    ).toBe("navigli");
    expect(
      classifyMilanZone({ lat: 45.4876, lng: 9.2141 }, "Via Padova 41"),
    ).toBe("loreto-padova");
    expect(
      classifyMilanZone({ lat: 45.4888, lng: 9.1886 }, "Via Borsieri 19"),
    ).toBe("isola");
  });
});
