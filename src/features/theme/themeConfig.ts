export const THEME_IDS = ["milan", "dark", "sakura", "chinese"] as const;

export type ThemeId = (typeof THEME_IDS)[number];

export const THEME_STORAGE_KEY = "milano-asia-theme";
export const DEFAULT_THEME: ThemeId = "milan";

export interface ThemeMeta {
  id: ThemeId;
  label: string;
  subtitle: string;
  swatchBg: string;
  swatchAccent: string;
  swatchSecondary: string;
  swatchBorder: string;
  themeColor: string;
  isDark: boolean;
  mapPalette: {
    restaurantPin: string;
    marketPin: string;
    userDot: string;
    ink: string;
    surface: string;
    grid: string;
    ringFill: string;
    ringStroke: string;
    water: string;
    park: string;
    label: string;
  };
}

export const THEMES: readonly [ThemeMeta, ThemeMeta, ThemeMeta, ThemeMeta] = [
  {
    id: "milan",
    label: "Milan",
    subtitle: "Brera stone & terracotta",
    swatchBg: "#FAF5EC",
    swatchAccent: "#BC4B26",
    swatchSecondary: "#586D4D",
    swatchBorder: "#D4C3A8",
    themeColor: "#FAF5EC",
    isDark: false,
    mapPalette: {
      restaurantPin: "#BC4B26",
      marketPin: "#586D4D",
      userDot: "#456274",
      ink: "#2B2118",
      surface: "#FFFFFF",
      grid: "#E6DAC7",
      ringFill: "#F5EFE4",
      ringStroke: "#D4C3A8",
      water: "#9AC2DC",
      park: "#CFE0C3",
      label: "#7D6D5B",
    },
  },
  {
    id: "dark",
    label: "Dark",
    subtitle: "Midnight izakaya charcoal",
    swatchBg: "#141210",
    swatchAccent: "#E3734B",
    swatchSecondary: "#8EB080",
    swatchBorder: "#473E36",
    themeColor: "#141210",
    isDark: true,
    mapPalette: {
      restaurantPin: "#E3734B",
      marketPin: "#8EB080",
      userDot: "#7DA6BD",
      ink: "#F3ECE1",
      surface: "#1D1A17",
      grid: "#2A2520",
      ringFill: "#1A1714",
      ringStroke: "#3C352E",
      water: "#334F63",
      park: "#263827",
      label: "#968A7A",
    },
  },
  {
    id: "sakura",
    label: "Sakura",
    subtitle: "Washi & cherry blossom",
    swatchBg: "#FBF5F6",
    swatchAccent: "#BA3D62",
    swatchSecondary: "#507054",
    swatchBorder: "#D8BAC4",
    themeColor: "#FBF5F6",
    isDark: false,
    mapPalette: {
      restaurantPin: "#BA3D62",
      marketPin: "#507054",
      userDot: "#4D677C",
      ink: "#2B1B22",
      surface: "#FFFFFF",
      grid: "#EBD8DE",
      ringFill: "#F7ECF0",
      ringStroke: "#D8BAC4",
      water: "#9AC2DC",
      park: "#CFE1D1",
      label: "#836772",
    },
  },
  {
    id: "chinese",
    label: "Sarpi Red",
    subtitle: "Xuan paper, cinnabar & celadon",
    swatchBg: "#F8F2E6",
    swatchAccent: "#B52B27",
    swatchSecondary: "#2C6B5E",
    swatchBorder: "#CDBE9F",
    themeColor: "#F8F2E6",
    isDark: false,
    mapPalette: {
      restaurantPin: "#B52B27",
      marketPin: "#2C6B5E",
      userDot: "#3C5C6E",
      ink: "#1E1B18",
      surface: "#FFFDF9",
      grid: "#E2D6C1",
      ringFill: "#F2EADB",
      ringStroke: "#CDBE9F",
      water: "#8EB7C9",
      park: "#C6DDD5",
      label: "#75695C",
    },
  },
] as const;

export function isThemeId(value: unknown): value is ThemeId {
  return (
    typeof value === "string" &&
    (THEME_IDS as readonly string[]).includes(value)
  );
}

export function getThemeMeta(id: ThemeId): ThemeMeta {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}
