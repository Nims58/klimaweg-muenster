import type { Position } from "geojson";

/**
 * Central map configuration for the Münster WeatherWise Cycling prototype.
 *
 * The basemap can be overridden with the VITE_MAP_STYLE environment variable
 * (a full web-tile URL template, see .env / .env.example). The default is a
 * light, low-contrast public demo tile service.
 */

/** Study area of the MSc project: central Münster. */
export const STUDY_AREA = {
  label: "Central Münster",
  /** [west, south, east, north] in WGS84 degrees. */
  bbox: [7.58, 51.915, 7.66, 51.97] as const,
  center: [7.6225, 51.9515] as const,
  zoom: 14,
} as const;

/** Initial map view – covers Hauptbahnhof, Altstadt, Promenade, Aasee. */
export const INITIAL_VIEW = {
  center: [STUDY_AREA.center[0], STUDY_AREA.center[1]] as [number, number],
  zoom: STUDY_AREA.zoom,
};

/**
 * Basemap tile URL template.
 * Can be overridden with VITE_MAP_STYLE (a web-tile template with {level},
 * {row}, {col} placeholders). The default is a public, token-free demo tile
 * service that renders a light, low-contrast street basemap.
 */
export const MAP_STYLE_URL =
  import.meta.env.VITE_MAP_STYLE ??
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{level}/{row}/{col}";

/** Copyright attribution for the basemap. */
export const MAP_CREDIT = "Esri, Maxar, Earthstar Geographics";

/**
 * Default origin/destination markers (the main sample route endpoints).
 * Münster Hbf → Aasee (east bank).
 */
export const DEFAULT_ORIGIN: Position = [7.6221, 51.9556];
export const DEFAULT_DESTINATION: Position = [7.6352, 51.9462];

export const APP_NAME = "KlimaWege";
export const APP_LOCATION_LABEL = "Münster";
export const APP_VERSION = "0.1.0 (prototype)";
