/**
 * Central map configuration for the Münster WeatherWise Cycling prototype.
 *
 * The basemap can be overridden with the VITE_MAP_STYLE environment variable
 * (a web-tile URL template, see .env / .env.example). The default is the
 * standard OpenStreetMap raster basemap.
 */

/** Study area of the MSc project: central Münster and surroundings. */
export const STUDY_AREA = {
  label: "Central Münster",
  /** [west, south, east, north] in WGS84 degrees. */
  bbox: [7.52992, 51.901926, 7.736756, 52.00964] as const,
  center: [7.633338, 51.955783] as const,
  zoom: 13,
} as const;

/** Initial map view – covers Hauptbahnhof, Altstadt, Promenade, Aasee. */
export const INITIAL_VIEW = {
  center: [STUDY_AREA.center[0], STUDY_AREA.center[1]] as [number, number],
  zoom: STUDY_AREA.zoom,
};

/**
 * Basemap tile URL template.
 * Can be overridden with VITE_MAP_STYLE (a web-tile template with {z}, {x},
 * {y} placeholders). The default is the standard OpenStreetMap raster
 * basemap.
 */
export const MAP_STYLE_URL =
  import.meta.env.VITE_MAP_STYLE ??
  "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

/* ------------------------------------------------------------------ */
/* Basemap options                                                      */
/* ------------------------------------------------------------------ */

/** Identifier for a selectable basemap. */
export type BasemapId = "osm" | "satellite";

export interface BasemapOption {
  id: BasemapId;
  label: string;
  /** Web-tile URL template with {z}/{x}/{y} (or {level}/{row}/{col}) placeholders. */
  urlTemplate: string;
  copyright: string;
}

/**
 * Selectable basemaps for the map.
 * - "osm": standard OpenStreetMap raster tiles (the default).
 * - "satellite": Esri World Imagery (aerial/satellite imagery).
 */
export const BASEMAPS: BasemapOption[] = [
  {
    id: "osm",
    label: "OSM",
    // Respects the VITE_MAP_STYLE override; defaults to OpenStreetMap.
    urlTemplate: MAP_STYLE_URL,
    copyright: "© OpenStreetMap contributors",
  },
  {
    id: "satellite",
    label: "Satellite",
    urlTemplate:
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{level}/{row}/{col}",
    copyright: "Esri, Maxar, Earthstar Geographics",
  },
];

/** The basemap selected by default. */
export const DEFAULT_BASEMAP_ID: BasemapId = "osm";

export const APP_NAME = "KlimaWege";
export const APP_LOCATION_LABEL = "Münster";
export const APP_VERSION = "0.1.0 (prototype)";
