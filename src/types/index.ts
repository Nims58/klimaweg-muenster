import type { Feature, FeatureCollection, Geometry, LineString, Point, Position, Polygon } from "geojson";

/**
 * Shared TypeScript interfaces for the WeatherWise Cycling frontend.
 *
 * These models are designed so that a future Python backend
 * (OSMnx / GeoPandas / Shapely / NetworkX) can hand us route geometries,
 * metrics and explanations over an API without UI changes.
 */

/* ------------------------------------------------------------------ */
/* Locations & routing request                                         */
/* ------------------------------------------------------------------ */

export interface Place {
  id: string;
  name: string;
  position: Position;
}

/**
 * Weather scenario identifiers.
 * - "fastest": standard routing, travel-time optimised
 * - "cool": hot & sunny, prefer shade
 * - "grip": rainy, prefer suitable surfaces
 * - "flood": heavy rain, avoid mapped hazard areas
 * - "wind": windy, prefer sheltered / wind-optimised routing
 */
export type ScenarioId = "fastest" | "cool" | "grip" | "flood" | "wind";

/* ------------------------------------------------------------------ */
/* Routes                                                              */
/* ------------------------------------------------------------------ */

/**
 * Scenario-specific environmental indicators attached to a route.
 * Values are illustrative in this prototype; a future backend will
 * compute them from the geospatial analysis.
 */
export interface EnvironmentalIndicators {
  /** Share of the route passing through shade, 0–1 (Cool Route). */
  shadedPercentage?: number;
  /** Surface suitability score 0–100 for wet conditions (Grip Route). */
  surfaceScore?: number;
  /** Share of the route intersecting mapped heavy-rain hazards, 0–1 (Flood-Aware). */
  hazardExposure?: number;
  /** Share of the route exposed to wind, 0–1 (Wind-Aware). */
  windExposure?: number;
}

export type RouteKind = "standard" | "weather-adapted";

/** Human-readable explanation for a route in a given scenario. */
export interface RouteExplanation {
  title: string;
  bullets: string[];
}

export interface Route {
  id: string;
  name: string;
  kind: RouteKind;
  /** WGS84 LineString geometry of the route. */
  geometry: LineString;
  /** Distance in metres. */
  distanceM: number;
  /** Estimated travel time in minutes. */
  travelTimeMin: number;
  /** Short one-line description. */
  description: string;
  /** Environmental indicators, scenario-specific and illustrative. */
  indicators: EnvironmentalIndicators;
  /** Scenario-specific explanation ("Why this route?"). */
  explanation: Record<ScenarioId, RouteExplanation>;
  /**
   * The scenario this route was optimised for.
   * For the standard fastest route this is "fastest".
   * For the weather-adapted route it is the currently active scenario.
   */
  scenarioId: ScenarioId;
}

/* ------------------------------------------------------------------ */
/* Map layers                                                          */
/* ------------------------------------------------------------------ */

export type LayerId =
  | "bicycle-network"
  | "buildings"
  | "green-infrastructure"
  | "wind";

export interface MapLayer {
  id: LayerId;
  label: string;
  description: string;
  /** True when the layer is backed by real data; false = placeholder. */
  isPlaceholder: boolean;
  /**
   * Static GeoJSON data for small/medium layers, rendered as individual
   * ArcGIS graphics.
   */
  data?: FeatureCollection;
  /**
   * URL of a GeoJSON file for large layers. Fetched once and rendered via
   * vector tiling (geojson-vt) instead of one Graphic per feature, which
   * keeps the map responsive with tens of thousands of features.
   */
  url?: string;
  /**
   * URL of an ArcGIS FeatureServer layer. Rendered as a native
   * `FeatureLayer` with a simple renderer, so the map service streams
   * tiles on demand (no client-side download / indexing of the whole
   * dataset). Takes precedence over `url` when both are set.
   */
  service?: string;
  /**
   * URL of a WMS service (e.g. DWD GeoServer). Rendered as a native
   * `WMSLayer` with the given sublayer name and style. Takes precedence
   * over `url` when both are set.
   */
  wms?: {
    url: string;
    /** WMS sublayer name (the `Name` from GetCapabilities). */
    sublayer: string;
    /** Optional WMS style name. */
    style?: string;
    /** Optional WMS version (default "1.3.0"). */
    version?: string;
  };
  /**
   * Async data source for dynamic layers (e.g. live sensor data fetched
   * from an external API). Called when the layer is first shown; the
   * returned GeoJSON is rendered as individual graphics (like `data`).
   */
  fetchData?: (signal?: AbortSignal) => Promise<FeatureCollection>;
  /**
   * Geometry type of a `service` layer, used to pick the matching symbol
   * (line / fill / marker). Only required when `service` is set.
   */
  geometryType?: "point" | "polyline" | "polygon";
  /**
   * Legend swatch shown in the layer control panel. Describes how the
   * layer is rendered on the map (line / point / polygon + colour).
   */
  legend?: {
    type: "line" | "point" | "polygon";
    color: string;
  };
}

/* ------------------------------------------------------------------ */
/* GeoJSON helpers                                                     */
/* ------------------------------------------------------------------ */

export type { Feature, FeatureCollection, Geometry, LineString, Point, Position, Polygon };
