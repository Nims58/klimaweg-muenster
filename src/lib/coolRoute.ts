/**
 * Cool-route (shade-preferred) routing.
 *
 * Given an origin and destination, this computes a route that prefers
 * shaded edges by running Dijkstra on the real bike-network graph with a
 * shade-weighted edge cost.
 *
 * The shade weight is controlled by the `weight` parameter:
 *   - weight = 0  → plain shortest path (identical to "fastest")
 *   - weight > 0  → prefer shaded edges (higher = stronger preference)
 *
 * A typical value of 2.0 gives a noticeable but reasonable preference for
 * shade without making the route excessively long.
 */

import type { LineString } from "@/types";
import {
  getShadeGraph,
  nearestNode,
  dijkstraShade,
  pathToCoords,
  computeShadeCost,
} from "./shade";

/** Default shade-preference weight for the "cool" scenario. */
export const COOL_ROUTE_WEIGHT = 2.0;

export interface CoolRouteResult {
  /** GeoJSON LineString of the shade-preferred route (WGS84). */
  geometry: LineString;
  /** Total distance in metres. */
  distanceM: number;
  /** Length-weighted average shade_16 along the route (0–1). */
  avgShade: number;
  /** Shade-weighted total cost (for comparison / debugging). */
  cost: number;
  /** True when the route was computed from the real graph; false on fallback. */
  fromGraph: boolean;
}

/**
 * Compute a shade-preferred route between two points.
 *
 * Returns null if the graph could not be loaded or no path exists (the
 * caller should fall back to the BRouter weather route).
 */
export async function computeCoolRoute(
  originLonLat: [number, number],
  destLonLat: [number, number],
  weight: number = COOL_ROUTE_WEIGHT,
): Promise<CoolRouteResult | null> {
  const graph = await getShadeGraph();
  if (!graph) return null;

  const sourceId = nearestNode(originLonLat, graph);
  const targetId = nearestNode(destLonLat, graph);
  if (sourceId === null || targetId === null) return null;
  if (sourceId === targetId) return null;

  const path = dijkstraShade(sourceId, targetId, graph, weight);
  if (!path || path.length < 2) return null;

  const coords = pathToCoords(path, graph);
  if (coords.length < 2) return null;

  // Compute the shade metrics for the resulting route.
  const metrics = computeShadeCost(coords, weight, graph);
  if (!metrics) return null;

  return {
    geometry: { type: "LineString", coordinates: coords },
    distanceM: metrics.totalLengthM,
    avgShade: metrics.avgShade,
    cost: metrics.cost,
    fromGraph: true,
  };
}

/**
 * Convenience: compute the shade metrics for an existing route geometry
 * (e.g. the BRouter fastest route) so the UI can show a "shade score" for
 * comparison against the cool route.
 */
export async function routeShadeMetrics(
  routeCoords: [number, number][],
  weight: number = COOL_ROUTE_WEIGHT,
): Promise<{ avgShade: number; cost: number; totalLengthM: number } | null> {
  const graph = await getShadeGraph();
  if (!graph) return null;
  return computeShadeCost(routeCoords, weight, graph);
}
