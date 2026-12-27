export const THEME_IDS = ["dark", "sakura"] as const;

export type ThemeId = (typeof THEME_IDS)[number];

export const THEME_STORAGE_KEY = "milano-asia-theme";
export const DEFAULT_THEME: ThemeId = "dark";

export interface ThemeMeta {
  id: ThemeId;
  label: string;
  subtitle: string;
  swatchBg: string;
  swatchAccent: string;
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

export const THEMES: readonly [ThemeMeta, ThemeMeta] = [
  {
    id: "dark",
    label: "Dark",
    subtitle: "Obsidian glass · #0c0c0c & #dfdfdf",
    swatchBg: "#0C0C0C",
    swatchAccent: "#DFDFDF",
    swatchBorder: "#646363",
    themeColor: "#0C0C0C",
    isDark: true,
    mapPalette: {
      restaurantPin: "#DFDFDF",
      marketPin: "#7BC98A",
      userDot: "#90B8D8",
      ink: "#DFDFDF",
      surface: "#141414",
      grid: "#232323",
      ringFill: "#131313",
      ringStroke: "#646363",
      water: "#2A3E4F",
      park: "#1E2D22",
      label: "#A3A2A2",
    },
  },
  {
    id: "sakura",
    label: "Sakura",
    subtitle: "Rose-quartz glass & spring gradient",
    swatchBg: "#FFF6F9",
    swatchAccent: "#BE2D62",
    swatchBorder: "#E09FB8",
    themeColor: "#FFF8FA",
    isDark: false,
    mapPalette: {
      restaurantPin: "#BE2D62",
      marketPin: "#34704B",
      userDot: "#456985",
      ink: "#26111B",
      surface: "#FFF9FB",
      grid: "#F2D7E2",
      ringFill: "#FDEFF4",
      ringStroke: "#DFB0C3",
      water: "#9AC2DC",
      park: "#CBE2D0",
      label: "#7A5564",
    },
  },
];

export function isThemeId(value: unknown): value is ThemeId {
  return (
    typeof value === "string" &&
    (THEME_IDS as readonly string[]).includes(value)
  );
}

export function getThemeMeta(id: ThemeId): ThemeMeta {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}
