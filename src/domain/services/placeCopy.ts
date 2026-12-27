import {
  type Cuisine,
  type DiningStyle,
  type FieldBrief,
  type MarketScale,
  type NearestMetro,
  ZONE_LABELS,
  type Zone,
} from "../entities/place.schema";

export interface GeneratedPlaceCopy {
  shortPreview: string;
  fieldBrief: FieldBrief;
}

function extractStreet(address: string, zone: Zone): string {
  const firstSegment = address.split(",")[0]?.trim();
  if (firstSegment && firstSegment.length >= 4) {
    return firstSegment;
  }
  return ZONE_LABELS[zone];
}

function trimPreview(text: string): string {
  if (text.length <= 114) {
    return text;
  }
  return `${text.slice(0, 111).trimEnd()}...`;
}

export function buildHumanMarketCopy(params: {
  name: string;
  address: string;
  zone: Zone;
  nearestMetro: NearestMetro;
  scale: MarketScale;
  openingHoursNote?: string;
}): GeneratedPlaceCopy {
  const { name, address, zone, nearestMetro, scale, openingHoursNote } = params;
  const street = extractStreet(address, zone);
  const zoneLabel = ZONE_LABELS[zone];

  if (scale === "supermarket") {
    return {
      shortPreview: trimPreview(
        `Asian supermarket on ${street} — fresh greens, frozen hotpot cuts, sauces, and bulk rice.`,
      ),
      fieldBrief: {
        summary: `${name} is an Asian supermarket on ${street} in ${zoneLabel}, a ${nearestMetro.walkMinutes}-minute walk from ${nearestMetro.line} ${nearestMetro.station}. Stocked with fresh Asian produce, freezer hotpot staples, bulk rice, and regional pantry sauces.`,
        mustTry: [
          "Fresh Asian leafy greens and herbs",
          "Frozen dumplings and hotpot meat rolls",
          "Bulk jasmine and short-grain rice",
          "Regional soy sauces, miso, and chili crisp",
        ],
        practicalNotes: [
          `Nearest metro: ${nearestMetro.line} ${nearestMetro.station} (${nearestMetro.walkMinutes} min walk)`,
          openingHoursNote ??
            "Morning visits usually have the freshest produce selection",
        ],
      },
    };
  }

  return {
    shortPreview: trimPreview(
      `Neighborhood Asian grocery on ${street} for sauces, dry noodles, snacks, and pantry staples.`,
    ),
    fieldBrief: {
      summary: `${name} is a neighborhood Asian grocery on ${street} in ${zoneLabel}, ${nearestMetro.walkMinutes} minutes on foot from ${nearestMetro.line} ${nearestMetro.station}. Handy for everyday sauces, instant noodles, snacks, teas, and cooking staples.`,
      mustTry: [
        "Imported noodles and ramen packs",
        "Regional sauces, vinegars, and spice pastes",
        "Asian snacks and bottled teas",
      ],
      practicalNotes: [
        `Nearest metro: ${nearestMetro.line} ${nearestMetro.station} (${nearestMetro.walkMinutes} min walk)`,
        openingHoursNote ?? "Compact shop suited to quick local pantry runs",
      ],
    },
  };
}

const RESTAURANT_COPY_BY_CUISINE: Record<
  Cuisine,
  {
    preview: (street: string) => string;
    detail: string;
    mustTry: string[];
  }
> = {
  sichuan: {
    preview: (street) =>
      `Sichuan kitchen on ${street} for numbing chili-oil dishes, dry-pot woks, and dan dan noodles.`,
    detail:
      "Focuses on bold Sichuan peppercorn spice, chili-oil broths, and wok-tossed plates made for sharing.",
    mustTry: [
      "Mapo tofu and chili-oil starters",
      "Spicy dan dan noodles",
      "Sichuan dry-pot beef or vegetables",
    ],
  },
  cantonese: {
    preview: (street) =>
      `Cantonese dining room on ${street} serving steamed dim sum, roast meats, and noodle soups.`,
    detail:
      "Known for bamboo-steamed dim sum baskets, clear wonton broths, and traditional Cantonese plates.",
    mustTry: [
      "Bamboo-steamed har gow and siu mai",
      "Rice noodle rolls (cheung fun)",
      "Roast duck or char siu over rice",
    ],
  },
  ramen: {
    preview: (street) =>
      `Ramen counter on ${street} serving slow-simmered broth bowls, gyoza, and casual solo seating.`,
    detail:
      "Serves hot bowls of Japanese ramen alongside pan-fried gyoza, suited to solo lunches or casual dinners.",
    mustTry: [
      "House slow-simmered ramen bowl",
      "Pan-fried pork or vegetable gyoza",
      "Marinated ajitama egg and chashu",
    ],
  },
  izakaya: {
    preview: (street) =>
      `Japanese izakaya on ${street} with grilled skewers, small shared plates, sake, and draft beer.`,
    detail:
      "Built around evening small plates, charcoal yakitori skewers, and a relaxed Japanese tavern drink list.",
    mustTry: [
      "Charcoal-grilled yakitori skewers",
      "Small shared izakaya plates",
      "Chilled sake or Japanese highballs",
    ],
  },
  "hotpot-bbq": {
    preview: (street) =>
      `Tabletop hotpot and grill on ${street} with simmering broths, sliced meats, and dipping sauces.`,
    detail:
      "Social dining spot centered on bubbling table broths or charcoal grills with platters to share.",
    mustTry: [
      "Split spicy and herbal hotpot broth",
      "Thinly sliced beef, lamb, and mushrooms",
      "Custom sesame and chili dipping sauce",
    ],
  },
  korean: {
    preview: (street) =>
      `Korean kitchen on ${street} serving bibimbap, kimchi stews, grilled meats, and banchan sides.`,
    detail:
      "Serves comforting Korean stews, rice bowls, marinated grill plates, and house-pickled banchan.",
    mustTry: [
      "Stone-pot bibimbap and banchan",
      "Kimchi jjigae stew",
      "Marinated bulgogi or Korean BBQ",
    ],
  },
  thai: {
    preview: (street) =>
      `Thai kitchen on ${street} cooking aromatic curries, wok-fried rice noodles, and crisp salads.`,
    detail:
      "Menu balances fragrant coconut curries, stir-fried rice noodles, and fresh herb-packed salads.",
    mustTry: [
      "Green or red curry with jasmine rice",
      "Pad kra pao or pad thai noodles",
      "Green papaya salad (som tum)",
    ],
  },
  vietnamese: {
    preview: (street) =>
      `Vietnamese spot on ${street} for simmering pho broths, crisp rolls, fresh herbs, and banh mi.`,
    detail:
      "Light, aromatic Vietnamese cooking built around long-simmered pho, fresh herbs, and crispy rolls.",
    mustTry: [
      "Slow-simmered beef or tofu pho",
      "Crisp Vietnamese spring rolls",
      "Banh mi baguette or vermicelli bowl",
    ],
  },
  filipino: {
    preview: (street) =>
      `Filipino kitchen on ${street} serving savory adobo, garlic rice, grilled plates, and stews.`,
    detail:
      "Home-style Filipino cooking featuring slow-braised adobo, sizzling sisig, and tangy tamarind soups.",
    mustTry: [
      "Pork or chicken adobo with garlic rice",
      "Sizzling pork sisig",
      "Tamarind sinigang soup",
    ],
  },
  "south-asian": {
    preview: (street) =>
      `South Asian kitchen on ${street} serving slow-cooked curries, tandoor bread, dal, and biryani.`,
    detail:
      "Focuses on richly spiced curries, freshly baked naan, fragrant rice dishes, and vegetarian dal.",
    mustTry: [
      "Slow-cooked curry and lentil dal",
      "Warm tandoor naan or garlic roti",
      "Spiced rice biryani and chutneys",
    ],
  },
  japanese: {
    preview: (street) =>
      `Japanese restaurant on ${street} offering sushi, sashimi, warm rice bowls, and light starters.`,
    detail:
      "Offers fresh sushi, sashimi plates, and warm Japanese kitchen dishes for lunch or evening dining.",
    mustTry: [
      "Chef sushi and sashimi platter",
      "Warm donburi rice bowls",
      "Crisp tempura and miso soup",
    ],
  },
  chinese: {
    preview: (street) =>
      `Chinese kitchen on ${street} serving handmade noodles, dumplings, and wok-fried regional plates.`,
    detail:
      "Serves hearty noodle bowls, pan-fried or steamed dumplings, and traditional wok-fried dishes.",
    mustTry: [
      "Handmade dumplings and buns",
      "Wok-fried noodles and regional plates",
      "Chilled garlic or chili starters",
    ],
  },
};

export function buildHumanRestaurantCopy(params: {
  name: string;
  address: string;
  zone: Zone;
  nearestMetro: NearestMetro;
  cuisines: readonly Cuisine[];
  diningStyle: DiningStyle;
  openingHoursNote?: string;
  phoneNote?: string;
}): GeneratedPlaceCopy {
  const {
    name,
    address,
    zone,
    nearestMetro,
    cuisines,
    diningStyle,
    openingHoursNote,
    phoneNote,
  } = params;
  const street = extractStreet(address, zone);
  const zoneLabel = ZONE_LABELS[zone];

  const primary =
    cuisines.find((c) => c !== "chinese" && c !== "japanese") ??
    cuisines[0] ??
    "chinese";

  const isDumplingCounter =
    primary === "chinese" &&
    (diningStyle === "street-food" ||
      /\b(raviol|jiao|dumpling|gyoza|bao|roll|mo )\b/i.test(name));

  const shortPreview = isDumplingCounter
    ? trimPreview(
        `Casual Chinese counter on ${street} for handmade dumplings, steamed buns, and quick street bites.`,
      )
    : trimPreview(RESTAURANT_COPY_BY_CUISINE[primary].preview(street));

  const detailLine = isDumplingCounter
    ? "Quick neighborhood stop for freshly folded dumplings, steamed buns, and warm street-food portions."
    : RESTAURANT_COPY_BY_CUISINE[primary].detail;

  const summary = `${name} sits on ${street} in ${zoneLabel}, ${nearestMetro.walkMinutes} minutes from ${nearestMetro.line} ${nearestMetro.station}. ${detailLine}`;

  const practicalNotes: string[] = [
    `Nearest metro: ${nearestMetro.line} ${nearestMetro.station} (${nearestMetro.walkMinutes} min walk)`,
    openingHoursNote ?? "Milan dinner tables tend to fill up after 19:30",
  ];
  if (phoneNote) {
    practicalNotes.push(phoneNote);
  }

  return {
    shortPreview,
    fieldBrief: {
      summary,
      mustTry: isDumplingCounter
        ? [
            "Pan-seared or steamed dumplings",
            "Warm stuffed baozi buns",
            "House black vinegar and chili oil",
          ]
        : RESTAURANT_COPY_BY_CUISINE[primary].mustTry,
      practicalNotes: practicalNotes.slice(0, 3),
    },
  };
}
