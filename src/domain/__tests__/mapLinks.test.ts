import { describe, expect, it } from "vitest";
import {
  buildExternalMapTargets,
  buildReviewAndMenuLinks,
  detectDeviceMapPlatform,
  getNativeDirectionsTarget,
} from "../services/mapLinks";

describe("mapLinks & direct native OS directions handoff", () => {
  const samplePlace = {
    name: "La Ravioleria Sarpi",
    address: "Via Paolo Sarpi 27, 20154 Milano",
    coordinates: { lat: 45.481309, lng: 9.175937 },
  };

  it("detects android, ios, iPadOS, and desktop user agents accurately", () => {
    expect(
      detectDeviceMapPlatform(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36",
      ),
    ).toBe("android");
    expect(
      detectDeviceMapPlatform(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15",
      ),
    ).toBe("ios");
    expect(
      detectDeviceMapPlatform(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15",
        5,
      ),
    ).toBe("ios");
    expect(
      detectDeviceMapPlatform(
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130.0",
      ),
    ).toBe("desktop");
  });

  it("hands off directly to device OS with zero custom app chooser", () => {
    const androidTarget = getNativeDirectionsTarget(
      samplePlace,
      "Mozilla/5.0 (Linux; Android 14; Pixel 8)",
    );
    expect(androidTarget.platform).toBe("android");
    expect(androidTarget.providerId).toBe("geo");
    expect(androidTarget.external).toBe(false);
    expect(androidTarget.href).toBe(
      `geo:45.481309,9.175937?q=45.481309,9.175937(${encodeURIComponent("La Ravioleria Sarpi")})`,
    );

    const iosTarget = getNativeDirectionsTarget(
      samplePlace,
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",
    );
    expect(iosTarget.platform).toBe("ios");
    expect(iosTarget.providerId).toBe("apple");
    expect(iosTarget.href).toContain("https://maps.apple.com/");

    const desktopTarget = getNativeDirectionsTarget(
      samplePlace,
      "Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0",
    );
    expect(desktopTarget.platform).toBe("desktop");
    expect(desktopTarget.providerId).toBe("google");
    expect(desktopTarget.external).toBe(true);
    expect(desktopTarget.href).toContain(
      encodeURIComponent(
        "La Ravioleria Sarpi, Via Paolo Sarpi 27, 20154 Milano",
      ),
    );
  });

  it("sends Name + Milan Street Address to Google Maps instead of bare GPS decimals", () => {
    const links = buildExternalMapTargets(samplePlace);
    const expectedQuery = encodeURIComponent(
      "La Ravioleria Sarpi, Via Paolo Sarpi 27, 20154 Milano",
    );

    expect(links.googleMaps).toBe(
      `https://www.google.com/maps/dir/?api=1&destination=${expectedQuery}&travelmode=walking`,
    );
    expect(links.googleMaps).not.toContain("45.481309");
    expect(links.googleMapsPlaceCard).toBe(
      `https://www.google.com/maps/search/?api=1&query=${expectedQuery}`,
    );
  });

  it("builds URL-encoded Google Reviews & Menu Photo search links for exact venue", () => {
    const reviewLinks = buildReviewAndMenuLinks(samplePlace);
    expect(reviewLinks.googleMapsReviewsUrl).toContain(
      encodeURIComponent(
        "La Ravioleria Sarpi, Via Paolo Sarpi 27, 20154 Milano",
      ),
    );
    expect(reviewLinks.menuPhotosSearchUrl).toContain("tbm=isch");
    expect(reviewLinks.menuPhotosSearchUrl).toContain(
      encodeURIComponent("La Ravioleria Sarpi Milano menu"),
    );
  });
});
