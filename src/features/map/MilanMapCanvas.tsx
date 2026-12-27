"use client";

import type { Place, UserCoords, Zone } from "@/domain/entities/place.schema";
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
} as const;
type MapStyleKey = keyof typeof MAP_STYLES;

const RESTAURANT_PIN_HEX = "#C4552D";
const MARKET_PIN_HEX = "#7C8B6F";
const USER_DOT_HEX = "#4E6B7C";
const INK_HEX = "#33261A";
const SURFACE_HEX = "#FFFFFF";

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

// Geographic bounds for the interactive non-WebGL schematic Milan fallback map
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
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const placesByIdRef = useRef<Map<string, Place>>(new Map());
  const onSelectPinRef = useRef(onSelectPin);
  const onDismissPreviewRef = useRef(onDismissPreview);

  const [mapReady, setMapReady] = useState(false);
  const [mapStyle, setMapStyle] = useState<MapStyleKey>("liberty");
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
  activeFilterIdsRef.current = {
    selectedId: selectedPlace?.id ?? previewPlace?.id ?? "",
    hoveredId: hoveredPlaceId ?? "",
  };

  const placesGeoJson = useMemo(() => buildPlacesGeoJson(places), [places]);
  const userGeoJson = useMemo(() => buildUserGeoJson(userCoords), [userCoords]);
  const placesGeoJsonRef = useRef<PlacePinCollection>(placesGeoJson);
  placesGeoJsonRef.current = placesGeoJson;

  // Keep lookup map synchronously up to date during render so style.load never mounts stale pins
  const syncPlacesMap = new Map<string, Place>();
  for (const place of places) {
    syncPlacesMap.set(place.id, place);
  }
  placesByIdRef.current = syncPlacesMap;

  // Mount MapLibre GL JS strictly on the client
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

        const map = new maplibregl.Map({
          container,
          style: MAP_STYLES.liberty,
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
                "circle-color": USER_DOT_HEX,
                "circle-stroke-width": 3,
                "circle-stroke-color": SURFACE_HEX,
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
                  RESTAURANT_PIN_HEX,
                  "market",
                  MARKET_PIN_HEX,
                  INK_HEX,
                ],
                "circle-stroke-width": 2.2,
                "circle-stroke-color": SURFACE_HEX,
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
                  RESTAURANT_PIN_HEX,
                  "market",
                  MARKET_PIN_HEX,
                  INK_HEX,
                ],
                "circle-stroke-width": 2.8,
                "circle-stroke-color": INK_HEX,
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
                "text-color": INK_HEX,
                "text-halo-color": SURFACE_HEX,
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

    // Ensure MapLibre always resizes when hidden -> visible on mobile list/map toggle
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

  // Update GeoJSON source smoothly when filtered places change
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

  // Update user location dot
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

  // Update reactive hover / selection highlight ring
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

  // Fly smoothly to selected or previewed place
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
    const next: MapStyleKey = mapStyle === "liberty" ? "minimal" : "liberty";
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

  return (
    <div className="relative h-full w-full overflow-hidden bg-canvas">
      <div
        ref={containerRef}
        className={`h-full w-full ${useSchematicFallback ? "hidden" : "block"}`}
        aria-label="Interactive map of Milan Asian restaurants and markets"
      />

      {/* Interactive Milan Editorial Schematic Map Fallback when WebGL is unavailable */}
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
            {/* Archival map grid */}
            {[0, 80, 160, 240, 320, 400, 480, 560, 640, 720, 800, 880].map(
              (xCoord) => (
                <line
                  key={`vx-${xCoord}`}
                  x1={xCoord}
                  y1={0}
                  x2={xCoord}
                  y2={SVG_BOUNDS.height}
                  stroke="#E4DEC8"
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
                stroke="#E4DEC8"
                strokeWidth="1"
              />
            ))}

            {/* Milan Bastioni & Outer Circonvallazione rings */}
            <ellipse
              cx={projectToSvg(45.4642, 9.19).x}
              cy={projectToSvg(45.4642, 9.19).y}
              rx={175}
              ry={145}
              fill="#F8F5EE"
              stroke="#D5CFC2"
              strokeWidth="2"
            />
            <ellipse
              cx={projectToSvg(45.467, 9.191).x}
              cy={projectToSvg(45.467, 9.191).y}
              rx={330}
              ry={260}
              fill="none"
              stroke="#D5CFC2"
              strokeWidth="1.5"
              strokeDasharray="6 6"
            />

            {/* Navigli & Darsena waterways */}
            <path
              d="M 105 695 L 295 628 L 350 618 M 295 628 L 265 755"
              fill="none"
              stroke="#8EC4EB"
              strokeWidth="6.5"
              strokeLinecap="round"
            />
            {/* Parco Sempione & Giardini Montanelli botanical greenery */}
            <ellipse
              cx={projectToSvg(45.473, 9.176).x}
              cy={projectToSvg(45.473, 9.176).y}
              rx={54}
              ry={38}
              fill="#D6E7C8"
              fillOpacity="0.85"
            />
            <ellipse
              cx={projectToSvg(45.474, 9.201).x}
              cy={projectToSvg(45.474, 9.201).y}
              rx={38}
              ry={26}
              fill="#D6E7C8"
              fillOpacity="0.85"
            />

            {/* Schematic ATM Metro corridors (subtle editorial lines) */}
            <path
              d="M 110 530 L 435 460 L 630 300 L 735 160 L 895 75"
              fill="none"
              stroke="#C82A24"
              strokeOpacity="0.28"
              strokeWidth="2.5"
            />
            <path
              d="M 225 650 L 315 415 L 405 270 L 580 195 L 725 165"
              fill="none"
              stroke="#3F7E34"
              strokeOpacity="0.28"
              strokeWidth="2.5"
            />
            <path
              d="M 215 205 L 330 220 L 420 130 L 550 115"
              fill="none"
              stroke="#7F68A8"
              strokeOpacity="0.32"
              strokeWidth="2.5"
            />

            {/* Milan neighborhood labels */}
            {[
              { name: "PAOLO SARPI", lat: 45.4836, lng: 9.1745 },
              { name: "ISOLA", lat: 45.491, lng: 9.1886 },
              { name: "CENTRALE", lat: 45.4865, lng: 9.2045 },
              { name: "LORETO / PADOVA", lat: 45.4912, lng: 9.218 },
              { name: "PORTA VENEZIA", lat: 45.4768, lng: 9.208 },
              { name: "BRERA / MOSCOVA", lat: 45.475, lng: 9.185 },
              { name: "DUOMO", lat: 45.4642, lng: 9.19 },
              { name: "NAVIGLI", lat: 45.451, lng: 9.176 },
            ].map((hood) => {
              const pt = projectToSvg(hood.lat, hood.lng);
              return (
                <text
                  key={hood.name}
                  x={pt.x}
                  y={pt.y}
                  textAnchor="middle"
                  fill="#8B8478"
                  fontSize="10.5"
                  fontFamily="var(--font-mono)"
                  letterSpacing="1.6"
                >
                  {hood.name}
                </text>
              );
            })}

            {/* Interactive place pins */}
            {places.map((place) => {
              const pt = projectToSvg(
                place.coordinates.lat,
                place.coordinates.lng,
              );
              const isActive = activePinId === place.id;
              const fill =
                place.kind === "restaurant"
                  ? RESTAURANT_PIN_HEX
                  : MARKET_PIN_HEX;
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
                      fillOpacity="0.18"
                      stroke="#151412"
                      strokeWidth="2"
                    />
                  ) : null}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isActive ? 8 : 6.5}
                    fill={fill}
                    stroke="#FCFBF8"
                    strokeWidth="2"
                  />
                  {isActive ? (
                    <g>
                      <rect
                        x={pt.x + 12}
                        y={pt.y - 11}
                        width={Math.min(210, place.name.length * 6.8 + 16)}
                        height={21}
                        rx={2}
                        fill="#151412"
                      />
                      <text
                        x={pt.x + 19}
                        y={pt.y + 3}
                        fill="#FCFBF8"
                        fontSize="10.5"
                        fontFamily="var(--font-mono)"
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

      {/* Top-left Neighborhood Quick-Jump Strip */}
      <div className="pointer-events-none absolute left-3 right-36 top-3 z-10 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
        {ZONE_JUMPS.map((item) => {
          const isCurrent =
            (item.key === "all" && activeZone === undefined) ||
            activeZone === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => handleZoneJump(item)}
              className={`pointer-events-auto h-8 shrink-0 rounded-full border px-3 text-[12px] font-bold shadow-[0_6px_18px_rgba(80,55,20,0.1)] transition-colors whitespace-nowrap ${
                isCurrent
                  ? "border-ink bg-ink text-canvas"
                  : "border-hairline bg-surface text-ink-muted hover:border-ink/40 hover:text-ink"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Top-right map controls */}
      <div className="pointer-events-none absolute right-3 top-3 z-10 flex flex-col items-end gap-2">
        <div className="pointer-events-auto flex items-center gap-1.5">
          {!useSchematicFallback ? (
            <>
              <button
                type="button"
                onClick={handleToggleMapStyle}
                title="Switch between color and minimal map"
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline bg-surface px-3 text-[12px] font-bold text-ink shadow-[0_6px_18px_rgba(80,55,20,0.1)] hover:border-ink/40 whitespace-nowrap"
              >
                <Layers
                  className="h-3.5 w-3.5 shrink-0 text-ink-subtle"
                  strokeWidth={1.5}
                />
                {mapStyle === "liberty" ? "Color" : "Minimal"}
              </button>

              <button
                type="button"
                onClick={handleFitAll}
                title="Fit all visible places"
                className="inline-flex h-8 items-center gap-1 rounded-full border border-hairline bg-surface px-3 text-[12px] font-bold text-ink shadow-[0_6px_18px_rgba(80,55,20,0.1)] hover:border-ink/40 whitespace-nowrap"
              >
                <Maximize2
                  className="h-3.5 w-3.5 shrink-0 text-ink-subtle"
                  strokeWidth={1.5}
                />
                Fit
              </button>
            </>
          ) : null}

          <button
            type="button"
            onClick={handleLocateMe}
            disabled={locating}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline bg-surface px-3 text-[12px] font-bold text-ink shadow-[0_6px_18px_rgba(80,55,20,0.1)] hover:border-ink/40 disabled:opacity-60 whitespace-nowrap"
          >
            <LocateFixed
              className="h-3.5 w-3.5 shrink-0 text-restaurant"
              strokeWidth={1.75}
            />
            {locating ? "Locating..." : userCoords ? "Located" : "Near me"}
          </button>
        </div>

        {!useSchematicFallback ? (
          <div className="pointer-events-auto flex flex-col divide-y divide-hairline overflow-hidden rounded-[12px] border border-hairline bg-surface shadow-[0_10px_24px_rgba(80,55,20,0.12)]">
            <button
              type="button"
              onClick={() => handleZoom(1)}
              aria-label="Zoom in"
              className="p-2 text-ink transition-colors hover:bg-canvas"
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => handleZoom(-1)}
              aria-label="Zoom out"
              className="p-2 text-ink transition-colors hover:bg-canvas"
            >
              <Minus className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        ) : null}

        {geoNotice ? (
          <p className="pointer-events-auto rounded-[10px] border border-closed/25 bg-surface px-3 py-1.5 text-[12px] font-semibold text-closed shadow-sm whitespace-nowrap">
            {geoNotice}
          </p>
        ) : null}
      </div>

      {/* Bottom-left floating preview card */}
      {renderedPreviewCard ? (
        <div className="pointer-events-none absolute bottom-16 left-3 z-10 lg:bottom-4 lg:left-4">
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

      {/* Bottom-right map legend */}
      <div className="pointer-events-none absolute bottom-16 right-3 z-10 hidden items-center gap-3 rounded-full border border-hairline bg-surface px-3.5 py-1.5 text-[12px] font-bold text-ink shadow-[0_8px_20px_rgba(80,55,20,0.1)] whitespace-nowrap sm:flex lg:bottom-8">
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
