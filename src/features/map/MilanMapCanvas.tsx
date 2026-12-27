"use client";

import type { Place, UserCoords, Zone } from "@/domain/entities/place.schema";
import { useTheme } from "@/features/theme/ThemeProvider";
import { getThemeMeta } from "@/features/theme/themeConfig";
import { useAnimatedPresence } from "@/features/ui/useAnimatedPresence";
import { Layers, LocateFixed, Maximize2, Minus, Plus } from "lucide-react";
import type {
  GeoJSONSource,
  MapLayerMouseEvent,
  Map as MapLibreMap,
  MapMouseEvent,
} from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";
import { MapPreviewCard } from "./MapPreviewCard";

const MILAN_CENTER: [number, number] = [9.19, 45.469];
const MILAN_DEFAULT_ZOOM = 12.6;
const MAP_STYLES = {
  liberty: "https://tiles.openfreemap.org/styles/liberty",
  minimal: "https://tiles.openfreemap.org/styles/positron",
  dark: "https://tiles.openfreemap.org/styles/dark",
  fiord: "https://tiles.openfreemap.org/styles/fiord",
} as const;
type MapStyleKey = keyof typeof MAP_STYLES;

const PLACES_SOURCE_ID = "milano-asia-places";
const PINS_LAYER_ID = "milano-asia-pins";
const LABELS_LAYER_ID = "milano-asia-labels";
const ACTIVE_RING_LAYER_ID = "milano-asia-active-ring";
const USER_SOURCE_ID = "milano-asia-user";
const USER_LAYER_ID = "milano-asia-user-dot";

interface ZoneJumpItem {
  key: Zone | "all";
  label: string;
  center: [number, number];
  zoom: number;
}

const ZONE_JUMPS: readonly ZoneJumpItem[] = [
  { key: "all", label: "All Milan", center: MILAN_CENTER, zoom: 12.6 },
  {
    key: "paolo-sarpi",
    label: "Sarpi",
    center: [9.1758, 45.4813],
    zoom: 15.1,
  },
  {
    key: "porta-venezia",
    label: "P. Venezia",
    center: [9.2074, 45.4748],
    zoom: 14.8,
  },
  {
    key: "loreto-padova",
    label: "Loreto",
    center: [9.2175, 45.4888],
    zoom: 14.6,
  },
  { key: "centrale", label: "Centrale", center: [9.206, 45.4844], zoom: 14.8 },
  { key: "isola", label: "Isola", center: [9.1886, 45.4888], zoom: 15.0 },
  { key: "navigli", label: "Navigli", center: [9.1765, 45.4515], zoom: 14.8 },
];

const SVG_BOUNDS = {
  minLng: 9.152,
  maxLng: 9.236,
  minLat: 45.442,
  maxLat: 45.498,
  width: 960,
  height: 760,
};

function projectToSvg(lat: number, lng: number): { x: number; y: number } {
  const x =
    ((lng - SVG_BOUNDS.minLng) / (SVG_BOUNDS.maxLng - SVG_BOUNDS.minLng)) *
    SVG_BOUNDS.width;
  const y =
    ((SVG_BOUNDS.maxLat - lat) / (SVG_BOUNDS.maxLat - SVG_BOUNDS.minLat)) *
    SVG_BOUNDS.height;
  return { x, y };
}

interface PlacePinFeature {
  type: "Feature";
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
  properties: {
    id: string;
    slug: string;
    name: string;
    kind: "restaurant" | "market";
  };
}

interface PlacePinCollection {
  type: "FeatureCollection";
  features: PlacePinFeature[];
}

interface UserLocationCollection {
  type: "FeatureCollection";
  features: Array<{
    type: "Feature";
    geometry: {
      type: "Point";
      coordinates: [number, number];
    };
    properties: Record<string, never>;
  }>;
}

function buildPlacesGeoJson(places: readonly Place[]): PlacePinCollection {
  return {
    type: "FeatureCollection",
    features: places.map((place) => ({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [place.coordinates.lng, place.coordinates.lat],
      },
      properties: {
        id: place.id,
        slug: place.slug,
        name: place.name,
        kind: place.kind,
      },
    })),
  };
}

function buildUserGeoJson(coords: UserCoords | null): UserLocationCollection {
  if (!coords) {
    return { type: "FeatureCollection", features: [] };
  }
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [coords.lng, coords.lat],
        },
        properties: {},
      },
    ],
  };
}

interface MilanMapCanvasProps {
  places: readonly Place[];
  activeZone: Zone | undefined;
  hoveredPlaceId: string | null;
  selectedPlace: Place | null;
  previewPlace: Place | null;
  userCoords: UserCoords | null;
  nowUtc: Date;
  isSaved: (placeId: string) => boolean;
  onToggleSaved: (place: Place) => void;
  onSelectZone: (zone: Zone | undefined) => void;
  onSelectPin: (place: Place) => void;
  onHoverPin: (placeId: string | null) => void;
  onDismissPreview: () => void;
  onOpenDetails: (place: Place) => void;
  onOpenMaps: (place: Place) => void;
  onUserCoordsChange: (coords: UserCoords) => void;
}

export function MilanMapCanvas({
  places,
  activeZone,
  hoveredPlaceId,
  selectedPlace,
  previewPlace,
  userCoords,
  nowUtc,
  isSaved,
  onToggleSaved,
  onSelectZone,
  onSelectPin,
  onHoverPin,
  onDismissPreview,
  onOpenDetails,
  onOpenMaps,
  onUserCoordsChange,
}: MilanMapCanvasProps) {
  const { theme } = useTheme();
  const themeMeta = useMemo(() => getThemeMeta(theme), [theme]);
  const palette = themeMeta.mapPalette;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const placesByIdRef = useRef<Map<string, Place>>(new Map());
  const onSelectPinRef = useRef(onSelectPin);
  const onDismissPreviewRef = useRef(onDismissPreview);
  const paletteRef = useRef(palette);
  const isDarkRef = useRef(themeMeta.isDark);

  const [mapReady, setMapReady] = useState(false);
  const [mapStyle, setMapStyle] = useState<MapStyleKey>(() =>
    themeMeta.isDark ? "dark" : "liberty",
  );
  const [useSchematicFallback, setUseSchematicFallback] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);
  const userCoordsRef = useRef<UserCoords | null>(userCoords);
  const activeFilterIdsRef = useRef<{ selectedId: string; hoveredId: string }>({
    selectedId: "",
    hoveredId: "",
  });

  onSelectPinRef.current = onSelectPin;
  onDismissPreviewRef.current = onDismissPreview;
  userCoordsRef.current = userCoords;
  paletteRef.current = palette;
  isDarkRef.current = themeMeta.isDark;
  activeFilterIdsRef.current = {
    selectedId: selectedPlace?.id ?? previewPlace?.id ?? "",
    hoveredId: hoveredPlaceId ?? "",
  };

  const placesGeoJson = useMemo(() => buildPlacesGeoJson(places), [places]);
  const userGeoJson = useMemo(() => buildUserGeoJson(userCoords), [userCoords]);
  const placesGeoJsonRef = useRef<PlacePinCollection>(placesGeoJson);
  placesGeoJsonRef.current = placesGeoJson;

  const syncPlacesMap = new Map<string, Place>();
  for (const place of places) {
    syncPlacesMap.set(place.id, place);
  }
  placesByIdRef.current = syncPlacesMap;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    let cancelled = false;
    let instance: MapLibreMap | null = null;

    async function initMap(): Promise<void> {
      if (!container) {
        return;
      }
      try {
        const maplibregl = await import("maplibre-gl");
        if (cancelled) {
          return;
        }

        const domTheme =
          typeof document !== "undefined"
            ? document.documentElement.dataset.theme
            : null;
        const startDark =
          domTheme === "sakura"
            ? false
            : domTheme === "dark"
              ? true
              : isDarkRef.current;
        const initialStyle: MapStyleKey = startDark ? "dark" : "liberty";
        setMapStyle(initialStyle);

        const map = new maplibregl.Map({
          container,
          style: MAP_STYLES[initialStyle],
          center: MILAN_CENTER,
          zoom: MILAN_DEFAULT_ZOOM,
          attributionControl: { compact: true },
        });
        instance = map;
        mapRef.current = map;

        const attachOverlayLayers = () => {
          if (cancelled) {
            return;
          }
          const activePalette = paletteRef.current;

          if (!map.getSource(PLACES_SOURCE_ID)) {
            map.addSource(PLACES_SOURCE_ID, {
              type: "geojson",
              data: placesGeoJsonRef.current,
            });
          }

          if (!map.getSource(USER_SOURCE_ID)) {
            map.addSource(USER_SOURCE_ID, {
              type: "geojson",
              data: buildUserGeoJson(userCoordsRef.current),
            });
          }

          if (!map.getLayer(USER_LAYER_ID)) {
            map.addLayer({
              id: USER_LAYER_ID,
              type: "circle",
              source: USER_SOURCE_ID,
              paint: {
                "circle-radius": 7,
                "circle-color": activePalette.userDot,
                "circle-stroke-width": 3,
                "circle-stroke-color": activePalette.surface,
              },
            });
          }

          if (!map.getLayer(PINS_LAYER_ID)) {
            map.addLayer({
              id: PINS_LAYER_ID,
              type: "circle",
              source: PLACES_SOURCE_ID,
              paint: {
                "circle-radius": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  11,
                  6.5,
                  15,
                  9,
                ],
                "circle-color": [
                  "match",
                  ["get", "kind"],
                  "restaurant",
                  activePalette.restaurantPin,
                  "market",
                  activePalette.marketPin,
                  activePalette.ink,
                ],
                "circle-stroke-width": 2.2,
                "circle-stroke-color": activePalette.surface,
              },
            });
          }

          const { selectedId, hoveredId } = activeFilterIdsRef.current;
          if (!map.getLayer(ACTIVE_RING_LAYER_ID)) {
            map.addLayer({
              id: ACTIVE_RING_LAYER_ID,
              type: "circle",
              source: PLACES_SOURCE_ID,
              filter: [
                "any",
                ["==", ["get", "id"], selectedId],
                ["==", ["get", "id"], hoveredId],
              ],
              paint: {
                "circle-radius": 12,
                "circle-color": [
                  "match",
                  ["get", "kind"],
                  "restaurant",
                  activePalette.restaurantPin,
                  "market",
                  activePalette.marketPin,
                  activePalette.ink,
                ],
                "circle-stroke-width": 2.8,
                "circle-stroke-color": activePalette.ink,
              },
            });
          }

          if (!map.getLayer(LABELS_LAYER_ID)) {
            map.addLayer({
              id: LABELS_LAYER_ID,
              type: "symbol",
              source: PLACES_SOURCE_ID,
              minzoom: 13.4,
              layout: {
                "text-field": ["get", "name"],
                "text-size": 11.5,
                "text-offset": [0, 1.35],
                "text-anchor": "top",
                "text-max-width": 14,
              },
              paint: {
                "text-color": activePalette.ink,
                "text-halo-color": activePalette.surface,
                "text-halo-width": 2,
              },
            });
          }

          setMapReady(true);
        };

        map.on("style.load", attachOverlayLayers);

        map.on("load", () => {
          attachOverlayLayers();
          map.resize();

          map.on("mouseenter", PINS_LAYER_ID, () => {
            map.getCanvas().style.cursor = "pointer";
          });
          map.on("mouseleave", PINS_LAYER_ID, () => {
            map.getCanvas().style.cursor = "";
          });

          map.on("click", PINS_LAYER_ID, (event: MapLayerMouseEvent) => {
            const clicked = event.features?.[0];
            const idValue: unknown = clicked?.properties?.id;
            if (typeof idValue === "string") {
              const found = placesByIdRef.current.get(idValue);
              if (found) {
                onSelectPinRef.current(found);
              }
            }
          });

          map.on("click", (event: MapMouseEvent) => {
            const availableLayers = [
              PINS_LAYER_ID,
              ACTIVE_RING_LAYER_ID,
            ].filter((layerId) => Boolean(map.getLayer(layerId)));
            if (availableLayers.length === 0) {
              return;
            }
            const hit = map.queryRenderedFeatures(event.point, {
              layers: availableLayers,
            });
            if (hit.length === 0) {
              onDismissPreviewRef.current();
            }
          });
        });

        map.on("error", () => {
          // Tile network errors should not crash interactive map state
        });
      } catch {
        if (!cancelled) {
          setUseSchematicFallback(true);
        }
      }
    }

    void initMap();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (
          entry &&
          entry.contentRect.width > 0 &&
          entry.contentRect.height > 0
        ) {
          mapRef.current?.resize();
        }
      });
      resizeObserver.observe(container);
    }

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      if (instance) {
        instance.remove();
      }
      mapRef.current = null;
      setMapReady(false);
    };
  }, []);

  // Keep MapLibre basemap & pin colors synchronized with the active theme
  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    const isCurrentStyleDark = mapStyle === "dark" || mapStyle === "fiord";
    if (themeMeta.isDark !== isCurrentStyleDark) {
      const nextStyle: MapStyleKey = themeMeta.isDark ? "dark" : "liberty";
      setMapStyle(nextStyle);
      setMapReady(false);
      map.setStyle(MAP_STYLES[nextStyle]);
      return;
    }

    if (!mapReady) {
      return;
    }

    if (map.getLayer(PINS_LAYER_ID)) {
      map.setPaintProperty(PINS_LAYER_ID, "circle-color", [
        "match",
        ["get", "kind"],
        "restaurant",
        palette.restaurantPin,
        "market",
        palette.marketPin,
        palette.ink,
      ]);
      map.setPaintProperty(
        PINS_LAYER_ID,
        "circle-stroke-color",
        palette.surface,
      );
    }
    if (map.getLayer(ACTIVE_RING_LAYER_ID)) {
      map.setPaintProperty(ACTIVE_RING_LAYER_ID, "circle-color", [
        "match",
        ["get", "kind"],
        "restaurant",
        palette.restaurantPin,
        "market",
        palette.marketPin,
        palette.ink,
      ]);
      map.setPaintProperty(
        ACTIVE_RING_LAYER_ID,
        "circle-stroke-color",
        palette.ink,
      );
    }
    if (map.getLayer(USER_LAYER_ID)) {
      map.setPaintProperty(USER_LAYER_ID, "circle-color", palette.userDot);
      map.setPaintProperty(
        USER_LAYER_ID,
        "circle-stroke-color",
        palette.surface,
      );
    }
    if (map.getLayer(LABELS_LAYER_ID)) {
      map.setPaintProperty(LABELS_LAYER_ID, "text-color", palette.ink);
      map.setPaintProperty(LABELS_LAYER_ID, "text-halo-color", palette.surface);
    }
  }, [themeMeta, palette, mapReady, mapStyle]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) {
      return;
    }
    const source = map.getSource(PLACES_SOURCE_ID);
    if (source && "setData" in source && typeof source.setData === "function") {
      (source as GeoJSONSource).setData(placesGeoJson);
    }
  }, [placesGeoJson, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) {
      return;
    }
    const source = map.getSource(USER_SOURCE_ID);
    if (source && "setData" in source && typeof source.setData === "function") {
      (source as GeoJSONSource).setData(userGeoJson);
    }
  }, [userGeoJson, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) {
      return;
    }
    const selectedId = selectedPlace?.id ?? previewPlace?.id ?? "";
    const hoveredId = hoveredPlaceId ?? "";

    map.setFilter(ACTIVE_RING_LAYER_ID, [
      "any",
      ["==", ["get", "id"], selectedId],
      ["==", ["get", "id"], hoveredId],
    ]);
  }, [hoveredPlaceId, selectedPlace, previewPlace, mapReady]);

  const focusTarget = selectedPlace ?? previewPlace;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !focusTarget) {
      return;
    }
    map.flyTo({
      center: [focusTarget.coordinates.lng, focusTarget.coordinates.lat],
      zoom: Math.max(map.getZoom(), 14.3),
      duration: 450,
      essential: true,
    });
  }, [focusTarget, mapReady]);

  function handleZoneJump(item: ZoneJumpItem): void {
    onSelectZone(item.key === "all" ? undefined : item.key);
    mapRef.current?.flyTo({
      center: item.center,
      zoom: item.zoom,
      duration: 450,
    });
  }

  function handleFitAll(): void {
    const map = mapRef.current;
    if (!map) {
      return;
    }
    if (places.length === 0) {
      map.flyTo({
        center: MILAN_CENTER,
        zoom: MILAN_DEFAULT_ZOOM,
        duration: 400,
      });
      return;
    }
    let minLng = Number.POSITIVE_INFINITY;
    let maxLng = Number.NEGATIVE_INFINITY;
    let minLat = Number.POSITIVE_INFINITY;
    let maxLat = Number.NEGATIVE_INFINITY;

    for (const place of places) {
      minLng = Math.min(minLng, place.coordinates.lng);
      maxLng = Math.max(maxLng, place.coordinates.lng);
      minLat = Math.min(minLat, place.coordinates.lat);
      maxLat = Math.max(maxLat, place.coordinates.lat);
    }

    if (places.length === 1) {
      map.flyTo({ center: [minLng, minLat], zoom: 15, duration: 400 });
      return;
    }

    map.fitBounds(
      [
        [minLng, minLat],
        [maxLng, maxLat],
      ],
      { padding: 72, maxZoom: 15.2, duration: 450 },
    );
  }

  function handleLocateMe(): void {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGeoNotice("Geolocation unsupported.");
      return;
    }
    setLocating(true);
    setGeoNotice(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords: UserCoords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        onUserCoordsChange(coords);
        setLocating(false);
        mapRef.current?.flyTo({
          center: [coords.lng, coords.lat],
          zoom: 14,
          duration: 450,
        });
      },
      () => {
        setLocating(false);
        setGeoNotice("Location permission denied.");
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  function handleToggleMapStyle(): void {
    const next: MapStyleKey = themeMeta.isDark
      ? mapStyle === "dark"
        ? "fiord"
        : "dark"
      : mapStyle === "liberty"
        ? "minimal"
        : "liberty";
    setMapStyle(next);
    const map = mapRef.current;
    if (map) {
      setMapReady(false);
      map.setStyle(MAP_STYLES[next]);
    }
  }

  function handleZoom(delta: number): void {
    const map = mapRef.current;
    if (!map) {
      return;
    }
    map.easeTo({ zoom: map.getZoom() + delta, duration: 200 });
  }

  const { renderedValue: renderedPreviewCard, isExiting: previewCardExiting } =
    useAnimatedPresence(previewPlace, 180);
  const activePinId = selectedPlace?.id ?? previewPlace?.id ?? hoveredPlaceId;

  const styleToggleLabel = themeMeta.isDark
    ? mapStyle === "dark"
      ? "Dark"
      : "Night blue"
    : mapStyle === "liberty"
      ? "Color"
      : "Minimal";

  return (
    <div className="relative h-full w-full overflow-hidden bg-canvas">
      <div
        ref={containerRef}
        className={`h-full w-full ${useSchematicFallback ? "hidden" : "block"}`}
        aria-label="Interactive map of Milan Asian restaurants and markets"
      />

      {/* Interactive Theme-Aware Milan Schematic Fallback when WebGL is unavailable */}
      {useSchematicFallback ? (
        <div
          className="relative h-full w-full bg-canvas"
          onClick={onDismissPreview}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              onDismissPreview();
            }
          }}
        >
          <svg
            viewBox={`0 0 ${SVG_BOUNDS.width} ${SVG_BOUNDS.height}`}
            preserveAspectRatio="xMidYMid slice"
            className="h-full w-full select-none"
            role="img"
            aria-label="Schematic Milan map"
          >
            <title>Schematic Milan map</title>
            {[0, 80, 160, 240, 320, 400, 480, 560, 640, 720, 800, 880].map(
              (xCoord) => (
                <line
                  key={`vx-${xCoord}`}
                  x1={xCoord}
                  y1={0}
                  x2={xCoord}
                  y2={SVG_BOUNDS.height}
                  stroke={palette.grid}
                  strokeWidth="1"
                />
              ),
            )}
            {[0, 76, 152, 228, 304, 380, 456, 532, 608, 684].map((yCoord) => (
              <line
                key={`hy-${yCoord}`}
                x1={0}
                y1={yCoord}
                x2={SVG_BOUNDS.width}
                y2={yCoord}
                stroke={palette.grid}
                strokeWidth="1"
              />
            ))}

            <ellipse
              cx={projectToSvg(45.4642, 9.19).x}
              cy={projectToSvg(45.4642, 9.19).y}
              rx={175}
              ry={145}
              fill={palette.ringFill}
              stroke={palette.ringStroke}
              strokeWidth="1.5"
            />
            <ellipse
              cx={projectToSvg(45.467, 9.191).x}
              cy={projectToSvg(45.467, 9.191).y}
              rx={330}
              ry={260}
              fill="none"
              stroke={palette.ringStroke}
              strokeWidth="1.25"
              strokeDasharray="6 6"
            />

            <path
              d="M 105 695 L 295 628 L 350 618 M 295 628 L 265 755"
              fill="none"
              stroke={palette.water}
              strokeWidth="6"
              strokeLinecap="round"
            />
            <ellipse
              cx={projectToSvg(45.473, 9.176).x}
              cy={projectToSvg(45.473, 9.176).y}
              rx={54}
              ry={38}
              fill={palette.park}
              fillOpacity="0.85"
            />
            <ellipse
              cx={projectToSvg(45.474, 9.201).x}
              cy={projectToSvg(45.474, 9.201).y}
              rx={38}
              ry={26}
              fill={palette.park}
              fillOpacity="0.85"
            />

            <path
              d="M 110 530 L 435 460 L 630 300 L 735 160 L 895 75"
              fill="none"
              stroke="#C82A24"
              strokeOpacity="0.28"
              strokeWidth="2.25"
            />
            <path
              d="M 225 650 L 315 415 L 405 270 L 580 195 L 725 165"
              fill="none"
              stroke="#3F7E34"
              strokeOpacity="0.28"
              strokeWidth="2.25"
            />
            <path
              d="M 215 205 L 330 220 L 420 130 L 550 115"
              fill="none"
              stroke="#7F68A8"
              strokeOpacity="0.32"
              strokeWidth="2.25"
            />

            {[
              { name: "Paolo Sarpi", lat: 45.4836, lng: 9.1745 },
              { name: "Isola", lat: 45.491, lng: 9.1886 },
              { name: "Centrale", lat: 45.4865, lng: 9.2045 },
              { name: "Loreto", lat: 45.4912, lng: 9.218 },
              { name: "Porta Venezia", lat: 45.4768, lng: 9.208 },
              { name: "Brera", lat: 45.475, lng: 9.185 },
              { name: "Duomo", lat: 45.4642, lng: 9.19 },
              { name: "Navigli", lat: 45.451, lng: 9.176 },
            ].map((hood) => {
              const pt = projectToSvg(hood.lat, hood.lng);
              return (
                <text
                  key={hood.name}
                  x={pt.x}
                  y={pt.y}
                  textAnchor="middle"
                  fill={palette.label}
                  fontSize="11.5"
                  fontWeight="600"
                  fontFamily="var(--font-sans)"
                >
                  {hood.name}
                </text>
              );
            })}

            {places.map((place) => {
              const pt = projectToSvg(
                place.coordinates.lat,
                place.coordinates.lng,
              );
              const isActive = activePinId === place.id;
              const fill =
                place.kind === "restaurant"
                  ? palette.restaurantPin
                  : palette.marketPin;
              return (
                <g
                  key={place.id}
                  tabIndex={0}
                  className="cursor-pointer"
                  onMouseEnter={() => onHoverPin(place.id)}
                  onMouseLeave={() => onHoverPin(null)}
                  onClick={(event) => {
                    event.stopPropagation();
                    onSelectPin(place);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      event.stopPropagation();
                      onSelectPin(place);
                    }
                  }}
                >
                  {isActive ? (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={13}
                      fill={fill}
                      fillOpacity="0.2"
                      stroke={palette.ink}
                      strokeWidth="2"
                    />
                  ) : null}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isActive ? 8 : 6.5}
                    fill={fill}
                    stroke={palette.surface}
                    strokeWidth="2"
                  />
                  {isActive ? (
                    <g>
                      <rect
                        x={pt.x + 12}
                        y={pt.y - 12}
                        width={Math.min(220, place.name.length * 7 + 18)}
                        height={24}
                        rx={6}
                        fill={palette.ink}
                      />
                      <text
                        x={pt.x + 20}
                        y={pt.y + 4}
                        fill={palette.surface}
                        fontSize="11.5"
                        fontWeight="600"
                        fontFamily="var(--font-sans)"
                      >
                        {place.name}
                      </text>
                    </g>
                  ) : null}
                </g>
              );
            })}
          </svg>
        </div>
      ) : null}

      {/* Unified Non-Overlapping Top Map Bar (Zone Quick-Jump + Map Controls) */}
      <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="pointer-events-auto flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 pr-1">
          {ZONE_JUMPS.map((item) => {
            const isCurrent =
              (item.key === "all" && activeZone === undefined) ||
              activeZone === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleZoneJump(item)}
                className={`inline-flex h-8 shrink-0 items-center rounded-[9px] px-3 text-[12px] font-semibold transition-all duration-150 whitespace-nowrap ${
                  isCurrent
                    ? "border border-ink bg-ink text-canvas shadow-[var(--theme-shadow-btn)]"
                    : "btn-glass-hover text-ink-muted hover:text-ink"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center justify-end gap-1.5 py-0.5">
          {!useSchematicFallback ? (
            <>
              <button
                type="button"
                onClick={handleToggleMapStyle}
                title="Switch map basemap style"
                className="btn-glass-hover inline-flex h-8 items-center gap-1.5 rounded-[9px] px-2.5 text-[12px] font-semibold text-ink whitespace-nowrap"
              >
                <Layers
                  className="h-3.5 w-3.5 shrink-0 text-ink-muted"
                  strokeWidth={1.5}
                />
                <span>{styleToggleLabel}</span>
              </button>

              <button
                type="button"
                onClick={handleFitAll}
                title="Fit all visible places"
                className="btn-glass-hover inline-flex h-8 items-center gap-1.5 rounded-[9px] px-2.5 text-[12px] font-semibold text-ink whitespace-nowrap"
              >
                <Maximize2
                  className="h-3.5 w-3.5 shrink-0 text-ink-muted"
                  strokeWidth={1.5}
                />
                <span>Fit</span>
              </button>
            </>
          ) : null}

          <button
            type="button"
            onClick={handleLocateMe}
            disabled={locating}
            className="btn-glass-hover inline-flex h-8 items-center gap-1.5 rounded-[9px] px-2.5 text-[12px] font-semibold text-ink disabled:opacity-60 whitespace-nowrap"
          >
            <LocateFixed
              className="h-3.5 w-3.5 shrink-0 text-restaurant"
              strokeWidth={1.5}
            />
            <span>
              {locating ? "Locating..." : userCoords ? "Located" : "Near me"}
            </span>
          </button>
        </div>
      </div>

      {/* Right-Edge Zoom Stack & Geo Notice (Cleanly Clear of Top Bar) */}
      <div className="pointer-events-none absolute right-3 top-[92px] z-10 flex flex-col items-end gap-2 sm:top-[54px]">
        {!useSchematicFallback ? (
          <div className="glass-pill pointer-events-auto flex flex-col divide-y divide-hairline overflow-hidden rounded-[10px]">
            <button
              type="button"
              onClick={() => handleZoom(1)}
              aria-label="Zoom in"
              className="inline-flex h-8 w-8 items-center justify-center text-ink transition-colors hover:bg-canvas"
            >
              <Plus className="h-4 w-4" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={() => handleZoom(-1)}
              aria-label="Zoom out"
              className="inline-flex h-8 w-8 items-center justify-center text-ink transition-colors hover:bg-canvas"
            >
              <Minus className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        ) : null}

        {geoNotice ? (
          <p className="pointer-events-auto rounded-[9px] border border-closed/30 bg-surface px-3 py-1.5 text-[12px] font-medium text-closed shadow-[var(--theme-shadow-card)] whitespace-nowrap">
            {geoNotice}
          </p>
        ) : null}
      </div>

      {/* Bottom-left Floating Preview Card (Clear of Mobile List View Pill) */}
      {renderedPreviewCard ? (
        <div className="pointer-events-none absolute bottom-[72px] left-3 right-3 z-10 flex justify-center sm:right-auto sm:justify-start lg:bottom-4 lg:left-4">
          <MapPreviewCard
            place={renderedPreviewCard}
            nowUtc={nowUtc}
            saved={isSaved(renderedPreviewCard.id)}
            isExiting={previewCardExiting}
            onToggleSaved={onToggleSaved}
            onViewDetails={onOpenDetails}
            onOpenMaps={onOpenMaps}
            onDismiss={onDismissPreview}
          />
        </div>
      ) : null}

      {/* Bottom-right Map Legend */}
      <div className="glass-pill pointer-events-none absolute bottom-16 right-3 z-10 hidden items-center gap-3.5 rounded-[10px] px-3.5 py-1.5 text-[12px] font-semibold text-ink whitespace-nowrap sm:flex lg:bottom-8">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-restaurant" />
          Restaurant
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-market" />
          Market
        </span>
      </div>
    </div>
  );
}
