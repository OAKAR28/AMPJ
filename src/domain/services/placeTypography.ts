import type { Place } from "../entities/place.schema";

export type PlaceFontVariant =
  | "chinese"
  | "japanese"
  | "korean"
  | "southeast-south"
  | "street-food"
  | "market";

export interface PlaceTypography {
  variant: PlaceFontVariant;
  titleClassName: string;
  nativeClassName: string;
  nativeLang: "zh-Hans" | "ja" | "ko" | "th" | "vi" | "en";
}

/**
 * Selects authentic script fonts and HTML `lang` attributes matching each
 * Milan venue's regional cuisine/origin so CJK glyphs render with proper
 * regional stroke forms and each category carries distinct typographic craft.
 */
export function getPlaceTypography(place: Place): PlaceTypography {
  if (place.kind === "market") {
    const isJapanese =
      place.regionsStocked.includes("japanese") &&
      !place.regionsStocked.includes("chinese");
    const isKorean =
      place.regionsStocked.includes("korean") &&
      !place.regionsStocked.includes("chinese") &&
      !place.regionsStocked.includes("japanese");

    return {
      variant: "market",
      titleClassName: "font-place-market tracking-[-0.02em]",
      nativeClassName: isJapanese
        ? "font-place-jp"
        : isKorean
          ? "font-place-kr"
          : "font-place-cn",
      nativeLang: isJapanese ? "ja" : isKorean ? "ko" : "zh-Hans",
    };
  }

  const c = place.cuisines;

  if (c.includes("japanese") || c.includes("ramen") || c.includes("izakaya")) {
    return {
      variant: "japanese",
      titleClassName: "font-place-jp tracking-[0.005em]",
      nativeClassName: "font-place-jp",
      nativeLang: "ja",
    };
  }

  if (c.includes("korean")) {
    return {
      variant: "korean",
      titleClassName: "font-place-kr tracking-[-0.02em]",
      nativeClassName: "font-place-kr",
      nativeLang: "ko",
    };
  }

  if (
    c.includes("thai") ||
    c.includes("vietnamese") ||
    c.includes("filipino") ||
    c.includes("south-asian")
  ) {
    return {
      variant: "southeast-south",
      titleClassName: "font-place-warm tracking-[-0.015em]",
      nativeClassName: "font-place-warm",
      nativeLang: c.includes("thai")
        ? "th"
        : c.includes("vietnamese")
          ? "vi"
          : "en",
    };
  }

  if (place.diningStyle === "street-food") {
    return {
      variant: "street-food",
      titleClassName: "font-place-market tracking-[-0.02em]",
      nativeClassName: "font-place-cn",
      nativeLang: "zh-Hans",
    };
  }

  return {
    variant: "chinese",
    titleClassName: "font-place-cn tracking-[-0.01em]",
    nativeClassName: "font-place-cn",
    nativeLang: "zh-Hans",
  };
}
