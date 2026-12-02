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
 */
export type ScenarioId = "fastest" | "cool" | "grip" | "flood";

export type DepartureTime =
  | { kind: "now" }
  | { kind: "time"; time: string }; // "HH:mm" 24h

/** Which route is currently selected in the results list. */
export type SelectedRouteId = "fastest" | "weather";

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

/** Result returned by a (future) routing backend for one scenario. */
export interface RouteComparison {
  fastest: Route;
  weatherAdapted: Route;
}

/* ------------------------------------------------------------------ */
/* Map layers                                                          */
/* ------------------------------------------------------------------ */

export type LayerId =
  | "bicycle-network"
  | "buildings"
  | "green-infrastructure"
  | "hazard-areas"
  | "route-alternatives";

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
}

/* ------------------------------------------------------------------ */
/* GeoJSON helpers                                                     */
/* ------------------------------------------------------------------ */

export type { Feature, FeatureCollection, Geometry, LineString, Point, Position, Polygon };
