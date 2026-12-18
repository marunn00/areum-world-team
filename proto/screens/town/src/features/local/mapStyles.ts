import type { StyleSpecification } from "maplibre-gl";

export type MapThemeId = "terrain" | "minimal";
export type MapLabelMode = "none" | "minimal";

interface Palette {
  bg: string;
  residential: string;
  park: string;
  wood: string;
  water: string;
  building: string;
  buildingOutline: string;
  path: string;
  minorRoad: string;
  majorCasing: string;
  majorFill: string;
  motorwayCasing: string;
  motorwayFill: string;
  rail: string;
  boundary: string;
  haloFill: string;
  haloLine: string;
  labelColor: string;
  labelHalo: string;
}

const PALETTES: Record<MapThemeId, Palette> = {
  terrain: {
    bg: "#f4f1ea",
    residential: "#ede9df",
    park: "#d9e8d2",
    wood: "#c6dcb9",
    water: "#c5e1f0",
    building: "#e3dfd4",
    buildingOutline: "#d6d1c3",
    path: "#ebe6da",
    minorRoad: "#fbfaf6",
    majorCasing: "#d7d0c1",
    majorFill: "#ffffff",
    motorwayCasing: "#c8bfb0",
    motorwayFill: "#f8f4ea",
    rail: "#aebec7",
    boundary: "#cfc8b9",
    haloFill: "#0d9488",
    haloLine: "#0d9488",
    labelColor: "#4b5563",
    labelHalo: "rgba(244, 241, 234, 0.92)",
  },
  minimal: {
    bg: "#fafbfd",
    residential: "#f4f6f9",
    park: "#e4f0e8",
    wood: "#d8eadf",
    water: "#d8eaf6",
    building: "#edf1f5",
    buildingOutline: "#e2e7ee",
    path: "#f1f4f8",
    minorRoad: "#ffffff",
    majorCasing: "#dfe5ec",
    majorFill: "#ffffff",
    motorwayCasing: "#cfd7e2",
    motorwayFill: "#f8fafc",
    rail: "#cbd5e1",
    boundary: "#dce2ea",
    haloFill: "#0f766e",
    haloLine: "#0f766e",
    labelColor: "#475569",
    labelHalo: "rgba(250, 251, 253, 0.94)",
  },
};

export function buildWalkingHaloGeoJson(lat: number, lon: number, radiusM = 750) {
  const steps = 64;
  const coords: [number, number][] = [];
  const dLat = radiusM / 111320;
  const dLon = radiusM / (111320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    coords.push([lon + Math.cos(theta) * dLon, lat + Math.sin(theta) * dLat]);
  }
  return {
    type: "FeatureCollection" as const,
    features: [
      {
        type: "Feature" as const,
        properties: {},
        geometry: {
          type: "Polygon" as const,
          coordinates: [coords],
        },
      },
    ],
  };
}

/**
 * Self-contained clean vector terrain/minimal style over keyless OpenFreeMap tiles.
 * - labelMode="none": 0 text layers (zero street/alley clutter)
 * - labelMode="minimal": sparse neighborhood/district orientation labels only (1-2 visible)
 */
export function buildCleanVectorStyle(
  theme: MapThemeId,
  labelMode: MapLabelMode,
  centerLat: number,
  centerLon: number,
  accuracyM = 0,
  localFont?: string,
): StyleSpecification {
  const p = PALETTES[theme];
  const layers: StyleSpecification["layers"] = [
    {
      id: "background",
      type: "background",
      paint: { "background-color": p.bg },
    },
    {
      id: "landuse-residential",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "landuse",
      filter: ["in", "class", "residential", "suburb", "neighbourhood"],
      paint: { "fill-color": p.residential, "fill-opacity": 0.65 },
    },
    {
      id: "park",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "park",
      paint: { "fill-color": p.park, "fill-opacity": 0.9 },
    },
    {
      id: "landcover-wood",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "landcover",
      filter: ["in", "class", "wood", "grass", "wetland"],
      paint: { "fill-color": p.wood, "fill-opacity": 0.65 },
    },
    {
      id: "water",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "water",
      paint: { "fill-color": p.water },
    },
    {
      id: "waterway",
      type: "line",
      source: "openmaptiles",
      "source-layer": "waterway",
      paint: {
        "line-color": p.water,
        "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1.2, 16, 4],
      },
    },
    {
      id: "building",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "building",
      minzoom: 13,
      paint: {
        "fill-color": p.building,
        "fill-outline-color": p.buildingOutline,
        "fill-opacity": ["interpolate", ["linear"], ["zoom"], 13, 0.35, 15, 0.88],
      },
    },
    {
      id: "road-path",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
      filter: ["in", "class", "path", "track"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": p.path,
        "line-width": ["interpolate", ["linear"], ["zoom"], 13, 0.7, 16, 1.8],
        "line-dasharray": [2, 2],
      },
    },
    {
      id: "road-minor",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
      filter: ["in", "class", "minor", "service"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": p.minorRoad,
        "line-width": ["interpolate", ["linear"], ["zoom"], 13, 1.2, 15, 3.2, 17, 7],
      },
    },
    {
      id: "road-major-casing",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
      filter: ["in", "class", "primary", "secondary", "tertiary", "trunk"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": p.majorCasing,
        "line-width": ["interpolate", ["linear"], ["zoom"], 12, 3.5, 15, 8.2, 17, 15],
      },
    },
    {
      id: "road-major-inner",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
      filter: ["in", "class", "primary", "secondary", "tertiary", "trunk"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": p.majorFill,
        "line-width": ["interpolate", ["linear"], ["zoom"], 12, 2.2, 15, 6.2, 17, 12.5],
      },
    },
    {
      id: "road-motorway-casing",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
      filter: ["==", "class", "motorway"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": p.motorwayCasing,
        "line-width": ["interpolate", ["linear"], ["zoom"], 11, 3.2, 15, 9.5, 17, 17],
      },
    },
    {
      id: "road-motorway-inner",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
      filter: ["==", "class", "motorway"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": p.motorwayFill,
        "line-width": ["interpolate", ["linear"], ["zoom"], 11, 1.8, 15, 7.2, 17, 14],
      },
    },
    {
      id: "rail-transit",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
      filter: ["in", "class", "rail", "transit"],
      paint: {
        "line-color": p.rail,
        "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1, 15, 2.2],
        "line-dasharray": [4, 3],
      },
    },
    {
      id: "boundary-admin",
      type: "line",
      source: "openmaptiles",
      "source-layer": "boundary",
      filter: ["<=", "admin_level", 6],
      paint: {
        "line-color": p.boundary,
        "line-width": 1,
        "line-dasharray": [3, 3],
      },
    },
    {
      id: "walking-halo-fill",
      type: "fill",
      source: "walking-halo",
      paint: {
        "fill-color": p.haloFill,
        "fill-opacity": 0.055,
      },
    },
    {
      id: "walking-halo-line",
      type: "line",
      source: "walking-halo",
      paint: {
        "line-color": p.haloLine,
        "line-width": 1.5,
        "line-opacity": 0.55,
        "line-dasharray": [4, 4],
      },
    },
  ];

  if (labelMode === "minimal") {
    layers.push({
      id: "place-essential-label",
      type: "symbol",
      source: "openmaptiles",
      "source-layer": "place",
      filter: ["in", "class", "suburb", "quarter", "town", "city"],
      layout: {
        "text-field": ["coalesce", ["get", "name:ko"], ["get", "name"]],
        "text-font": [localFont ?? "Noto Sans Regular"],
        "text-size": 12,
        "text-padding": 56,
        "text-max-width": 8,
        "symbol-avoid-edges": true,
      },
      paint: {
        "text-color": p.labelColor,
        "text-halo-color": p.labelHalo,
        "text-halo-width": 1.4,
      },
    });
  }

  return {
    version: 8,
    name: `areum-${theme}-${labelMode}`,
    ...(labelMode === "minimal" && !localFont
      ? { glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf" }
      : {}),
    sources: {
      openmaptiles: {
        type: "vector",
        url: "https://tiles.openfreemap.org/planet",
        attribution: "OpenFreeMap · OpenStreetMap",
      },
      "walking-halo": {
        type: "geojson",
        data: buildWalkingHaloGeoJson(centerLat, centerLon, accuracyM),
      },
    },
    layers,
  };
}
