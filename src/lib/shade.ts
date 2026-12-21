/**
 * Shade-weighted graph utilities for the "cool" (shade-preferred) route.
 *
 * Loads the real bike-network edges from the hosted ArcGIS FeatureServer
 * (the same layer the map renders), builds a small in-memory graph, and
 * runs Dijkstra with a shade-weighted edge cost to produce a genuinely
 * shade-preferring route.
 *
 * Hourly solar-shade fractions (`shade_07` … `shade_19`, 0–1) are the
 * weight: a higher value means more shade, which lowers the effective cost
 * of the edge when routing for the "cool" scenario at a given hour:
 *
 *   edgeCost = lengthM × (1 + W × (1 − shade_hour))
 *
 * with W > 0 for shade preference (W = 0 gives the plain shortest path).
 * Higher shade_hour → smaller (1 − shade_hour) → lower edge cost → preferred.
 *
 * The graph is fetched once (paged, since the service has a 2000-row
 * maxRecordCount) and cached for the session.
 */

import proj4 from "proj4";

/** Base FeatureServer URL for the bike-network layer. */
const SERVICE_URL =
  "https://services1.arcgis.com/W47q82gM5Y2xNen1/arcgis/rest/services/muenster_bike_routes/FeatureServer";

/** Hours for which hourly shade values are available (07:00–19:00). */
export const SHADE_HOURS = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19] as const;
export const MIN_SHADE_HOUR = 7;
export const MAX_SHADE_HOUR = 19;

/** Clamp an hour to the available shade range [7, 19]. */
export function clampShadeHour(hour: number): number {
  return Math.min(MAX_SHADE_HOUR, Math.max(MIN_SHADE_HOUR, Math.round(hour)));
}

/**
 * Current hour rounded to the nearest hour boundary at :30, clamped to the
 * available shade range (for the default selector).
 *
 * The hourly shade rasters are one-hour snapshots, so we round the current
 * time to the nearest whole hour to pick the most representative snapshot:
 *   - 10:30–11:29 → 11:00
 *   - 11:30–12:29 → 12:00
 *   - etc.
 */
export function getDefaultShadeHour(): number {
  const now = new Date();
  const hour = now.getHours() + now.getMinutes() / 60;
  return clampShadeHour(Math.round(hour));
}

/** WGS84 → UTM zone 32 (EPSG:25832) for accurate meter distances. */
const wgs84ToUtm = proj4("EPSG:4326", "+proj=utm +zone=32 +datum=WGS84 +units=m +no_defs");

export interface Edge {
  /** Node id of the start vertex. */
  u: number;
  /** Node id of the end vertex. */
  v: number;
  /** WGS84 [lon, lat] coordinates along the edge. */
  coords: [number, number][];
  /** Length in metres. */
  lengthM: number;
  /** Hourly solar-shade fractions (0–1), keyed by hour (7–19). */
  shade: Record<number, number>;
  /** UTM [x, y] of the edge midpoint (for spatial lookups). */
  midUtm: [number, number];
}

export interface ShadeGraph {
  /** Node id → WGS84 [lon, lat]. */
  nodes: Map<number, [number, number]>;
  /** Node id → UTM [x, y] (cached for spatial lookups). */
  nodesUtm: Map<number, [number, number]>;
  /** Node id → list of outgoing edge indices. */
  adjacency: Map<number, number[]>;
  /** Flat list of edges. */
  edges: Edge[];
  /** UTM bounding box of the graph (for grid indexing). */
  bbox: { xmin: number; ymin: number; xmax: number; ymax: number };
}

/** A single raw edge as returned by the FeatureServer (GeoJSON format). */
interface RawEdge {
  properties: {
    u: number;
    v: number;
    length?: number;
    shade_07?: number;
    shade_08?: number;
    shade_09?: number;
    shade_10?: number;
    shade_11?: number;
    shade_12?: number;
    shade_13?: number;
    shade_14?: number;
    shade_15?: number;
    shade_16?: number;
    shade_17?: number;
    shade_18?: number;
    shade_19?: number;
  };
  geometry: {
    type: "LineString" | "MultiLineString";
    coordinates: number[][] | number[][][];
  };
}

/** The `shade_XX` field name for a given hour (e.g. 7 → "shade_07"). */
function shadeField(hour: number): string {
  return `shade_${String(hour).padStart(2, "0")}`;
}

/** Extract the hourly shade map from a raw edge's properties. */
function extractShade(props: RawEdge["properties"]): Record<number, number> {
  const shade: Record<number, number> = {};
  for (const h of SHADE_HOURS) {
    const v = props[shadeField(h) as keyof RawEdge["properties"]];
    shade[h] = typeof v === "number" && isFinite(v) ? v : 0.5;
  }
  return shade;
}

/** Build a ShadeGraph from raw edges (shared processing logic). */
function buildGraphFromEdges(rawEdges: RawEdge[]): ShadeGraph | null {
  const edges: Edge[] = [];
  const nodes = new Map<number, [number, number]>();
  const nodesUtm = new Map<number, [number, number]>();

  for (const raw of rawEdges) {
    const { u, v } = raw.properties;
    const geom = raw.geometry;
    // Geometry may be LineString or MultiLineString; take the first ring.
    const rawRing =
      geom.type === "MultiLineString"
        ? (geom.coordinates as number[][][])[0]
        : (geom.coordinates as number[][]);
    if (!rawRing || rawRing.length < 2) continue;
    const coords: [number, number][] = rawRing.map((p) => [p[0], p[1]] as [number, number]);

    // Length: prefer the stored length field, else compute from UTM.
    let lengthM = raw.properties.length ?? 0;
    if (!lengthM || !isFinite(lengthM) || lengthM <= 0) {
      lengthM = computeUtmLength(coords);
    }

    const shade = extractShade(raw.properties);

    // UTM midpoint.
    const midLon = (coords[0][0] + coords[coords.length - 1][0]) / 2;
    const midLat = (coords[0][1] + coords[coords.length - 1][1]) / 2;
    const midUtm = wgs84ToUtm.forward([midLon, midLat]) as [number, number];

    edges.push({ u, v, coords, lengthM, shade, midUtm });

    if (!nodes.has(u)) {
      nodes.set(u, coords[0]);
      nodesUtm.set(u, wgs84ToUtm.forward(coords[0]) as [number, number]);
    }
    if (!nodes.has(v)) {
      nodes.set(v, coords[coords.length - 1]);
      nodesUtm.set(v, wgs84ToUtm.forward(coords[coords.length - 1]) as [number, number]);
    }
  }

  if (edges.length === 0) return null;

  // Build adjacency list (undirected: each edge is traversable both ways).
  const adjacency = new Map<number, number[]>();
  for (let i = 0; i < edges.length; i++) {
    const { u, v } = edges[i];
    if (!adjacency.has(u)) adjacency.set(u, []);
    if (!adjacency.has(v)) adjacency.set(v, []);
    adjacency.get(u)!.push(i);
    adjacency.get(v)!.push(i);
  }

  // Compute the UTM bounding box for the grid index.
  let xmin = Infinity, ymin = Infinity, xmax = -Infinity, ymax = -Infinity;
  for (const e of edges) {
    const [mx, my] = e.midUtm;
    if (mx < xmin) xmin = mx;
    if (my < ymin) ymin = my;
    if (mx > xmax) xmax = mx;
    if (my > ymax) ymax = my;
  }

  return { nodes, nodesUtm, adjacency, edges, bbox: { xmin, ymin, xmax, ymax } };
}

/**
 * Query the bike-network edges, optionally restricted to a spatial envelope
 * (the corridor around a route). Only the given hour's shade field is fetched
 * (plus u, v, length) to keep the payload small — the geometry is the bulk.
 * Returns the raw edges (possibly empty).
 */
async function queryEdges(
  env: { xmin: number; ymin: number; xmax: number; ymax: number } | null,
  hour: number,
): Promise<RawEdge[]> {
  const PAGE = 2000;
  const outFields = `u,v,length,${shadeField(hour)}`;
  const edges: RawEdge[] = [];
  let offset = 0;

  for (let i = 0; i < 60; i++) {
    const url = new URL(`${SERVICE_URL}/0/query`);
    url.searchParams.set("f", "geojson");
    url.searchParams.set("where", "1=1");
    url.searchParams.set("outFields", outFields);
    if (env) {
      url.searchParams.set("geometry", `${env.xmin},${env.ymin},${env.xmax},${env.ymax}`);
      url.searchParams.set("geometryType", "esriGeometryEnvelope");
      url.searchParams.set("spatialRel", "esriSpatialRelIntersects");
    }
    url.searchParams.set("resultOffset", String(offset));
    url.searchParams.set("resultRecordCount", String(PAGE));
    url.searchParams.set("orderByFields", "fid");
    try {
      const res = await fetch(url.toString());
      if (!res.ok) break;
      const json = await res.json();
      const features: RawEdge[] = json.features ?? [];
      edges.push(...features);
      if (features.length < PAGE) break;
      offset += features.length;
    } catch {
      break;
    }
  }
  return edges;
}

/** Cache of successfully-built corridor graphs, keyed by route + hour. */
const corridorCache = new Map<string, ShadeGraph>();

/** Round a coordinate to ~110 m so tiny position jitters still reuse the cache. */
const roundCoord = (n: number) => Math.round(n * 1e4) / 1e4;

/**
 * Fetch a shade graph that covers the corridor between origin and destination.
 *
 * The corridor starts very narrow (≈330 m on each side of the route's bounding
 * box) and is expanded only when a connected path can't be found, so the common
 * case fetches only a couple of pages instead of the whole dense network. Only
 * the current hour's shade field is requested. The built graph is cached per
 * route + hour, so toggling the cool scenario back and forth is instant.
 *
 * Returns null if no connected corridor could be found.
 */
export async function getCorridorGraph(
  originLonLat: [number, number],
  destLonLat: [number, number],
  hour: number,
  weight: number,
): Promise<ShadeGraph | null> {
  const cacheKey = `${hour}|${roundCoord(originLonLat[0])},${roundCoord(originLonLat[1])}|${roundCoord(destLonLat[0])},${roundCoord(destLonLat[1])}`;
  const cached = corridorCache.get(cacheKey);
  if (cached) return cached;

  const [olon, olat] = originLonLat;
  const [dlon, dlat] = destLonLat;
  const minLon = Math.min(olon, dlon);
  const maxLon = Math.max(olon, dlon);
  const minLat = Math.min(olat, dlat);
  const maxLat = Math.max(olat, dlat);

  // Start narrow (~0.003° ≈ 330 m) and expand by 60% per retry. By the final
  // attempt the margin is ~0.05° (≈5.5 km), which covers the whole study area.
  let margin = 0.003;
  for (let attempt = 0; attempt < 7; attempt++) {
    const env = {
      xmin: minLon - margin,
      ymin: minLat - margin,
      xmax: maxLon + margin,
      ymax: maxLat + margin,
    };
    const rawEdges = await queryEdges(env, hour);
    const graph = rawEdges.length ? buildGraphFromEdges(rawEdges) : null;
    if (graph) {
      const sourceId = nearestNode(originLonLat, graph);
      const targetId = nearestNode(destLonLat, graph);
      // Origin and destination snap to the same node — no route can exist, and
      // expanding the corridor won't change that, so bail out without more fetches.
      if (sourceId !== null && targetId !== null && sourceId === targetId) {
        return null;
      }
      if (sourceId !== null && targetId !== null) {
        const path = dijkstraShade(sourceId, targetId, graph, weight, hour);
        if (path) {
          corridorCache.set(cacheKey, graph);
          return graph;
        }
      }
    }
    margin *= 1.6;
  }
  return null;
}

/** Compute the length of a polyline (WGS84) in metres using UTM projection. */
function computeUtmLength(coords: [number, number][]): number {
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    const [x1, y1] = wgs84ToUtm.forward(coords[i - 1]) as [number, number];
    const [x2, y2] = wgs84ToUtm.forward(coords[i]) as [number, number];
    total += Math.hypot(x2 - x1, y2 - y1);
  }
  return total;
}

/** Simple uniform grid index over edge midpoints (for fast nearest-edge lookups). */
const GRID_SIZE = 250; // metres per cell

function buildGrid(graph: ShadeGraph): Map<string, number[]> {
  const grid = new Map<string, number[]>();
  const { xmin, ymin } = graph.bbox;
  for (let i = 0; i < graph.edges.length; i++) {
    const [mx, my] = graph.edges[i].midUtm;
    const cx = Math.floor((mx - xmin) / GRID_SIZE);
    const cy = Math.floor((my - ymin) / GRID_SIZE);
    const key = `${cx}:${cy}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key)!.push(i);
  }
  return grid;
}

let edgeGrid: Map<string, number[]> | null = null;
let edgeGridForGraph: ShadeGraph | null = null;

function getEdgeGrid(graph: ShadeGraph): Map<string, number[]> {
  if (edgeGrid && edgeGridForGraph === graph) return edgeGrid;
  edgeGrid = buildGrid(graph);
  edgeGridForGraph = graph;
  return edgeGrid;
}

/**
 * Find the nearest edge to a UTM point using the grid index.
 * Returns the edge index, or -1 if none found.
 */
function nearestEdgeIndex(
  utm: [number, number],
  graph: ShadeGraph,
): number {
  const grid = getEdgeGrid(graph);
  const { xmin, ymin } = graph.bbox;
  const [tx, ty] = utm;
  const cx = Math.floor((tx - xmin) / GRID_SIZE);
  const cy = Math.floor((ty - ymin) / GRID_SIZE);

  let bestIdx = -1;
  let bestDist = Infinity;
  // Search a 3×3 neighbourhood of cells.
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const key = `${cx + dx}:${cy + dy}`;
      const cell = grid.get(key);
      if (!cell) continue;
      for (const idx of cell) {
        const [ex, ey] = graph.edges[idx].midUtm;
        const d = Math.hypot(ex - tx, ey - ty);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = idx;
        }
      }
    }
  }
  return bestIdx;
}

/**
 * Compute the shade-weighted cost of a route (a sequence of [lon, lat] points).
 *
 * For each route segment, the nearest edge's shade at the given hour is used
 * as the weight:
 *
 *   cost = Σ length_i × (1 + W × (1 − shade_hour_i))
 *
 * Higher shade_hour lowers the cost, so the route is biased toward shaded
 * edges. Also returns the length-weighted average shade at that hour.
 */
export function computeShadeCost(
  routeCoords: [number, number][],
  weight: number,
  graph: ShadeGraph,
  hour: number = 16,
): { cost: number; avgShade: number; totalLengthM: number } | null {
  if (routeCoords.length < 2 || graph.edges.length === 0) return null;
  const h = clampShadeHour(hour);

  let totalCost = 0;
  let totalShadeWeighted = 0;
  let totalLength = 0;

  for (let i = 1; i < routeCoords.length; i++) {
    const [lon1, lat1] = routeCoords[i - 1];
    const [lon2, lat2] = routeCoords[i];
    const [ux1, uy1] = wgs84ToUtm.forward([lon1, lat1]) as [number, number];
    const [ux2, uy2] = wgs84ToUtm.forward([lon2, lat2]) as [number, number];
    const segLen = Math.hypot(ux2 - ux1, uy2 - uy1);
    if (segLen <= 0) continue;

    const midLon = (lon1 + lon2) / 2;
    const midLat = (lat1 + lat2) / 2;
    const midUtm = wgs84ToUtm.forward([midLon, midLat]) as [number, number];

    const edgeIdx = nearestEdgeIndex(midUtm, graph);
    const shade = edgeIdx >= 0 ? graph.edges[edgeIdx].shade[h] ?? 0.5 : 0.5;

    totalCost += segLen * (1 + weight * (1 - shade));
    totalShadeWeighted += shade * segLen;
    totalLength += segLen;
  }

  if (totalLength <= 0) return null;
  return {
    cost: totalCost,
    avgShade: totalShadeWeighted / totalLength,
    totalLengthM: totalLength,
  };
}

/**
 * Find the nearest node in the graph to a [lon, lat] position.
 * Uses the grid index over edge midpoints: the nearest edge's endpoint is
 * the nearest node.
 */
export function nearestNode(
  lonLat: [number, number],
  graph: ShadeGraph,
): number | null {
  if (graph.nodes.size === 0) return null;
  const [tx, ty] = wgs84ToUtm.forward(lonLat) as [number, number];
  const edgeIdx = nearestEdgeIndex([tx, ty], graph);
  if (edgeIdx >= 0) {
    const edge = graph.edges[edgeIdx];
    // Pick whichever endpoint is closer.
    const [ux, uy] = wgs84ToUtm.forward(edge.coords[0]) as [number, number];
    const [vx, vy] = wgs84ToUtm.forward(edge.coords[edge.coords.length - 1]) as [number, number];
    const dU = Math.hypot(ux - tx, uy - ty);
    const dV = Math.hypot(vx - tx, vy - ty);
    return dU <= dV ? edge.u : edge.v;
  }
  // Fallback: brute-force nearest node.
  let bestId: number | null = null;
  let bestDist = Infinity;
  for (const [id, utm] of graph.nodesUtm) {
    const d = Math.hypot(utm[0] - tx, utm[1] - ty);
    if (d < bestDist) {
      bestDist = d;
      bestId = id;
    }
  }
  return bestId;
}

/**
 * Dijkstra shortest path on the shade-weighted graph.
 *
 * Edge cost = lengthM × (1 + weight × (1 − shade_hour)).
 * Higher shade_hour lowers the cost, so shaded edges are preferred.
 * Returns the sequence of node ids from source to target, or null if no
 * path exists.
 */
export function dijkstraShade(
  sourceId: number,
  targetId: number,
  graph: ShadeGraph,
  weight: number,
  hour: number = 16,
): number[] | null {
  const { adjacency, edges, nodesUtm } = graph;
  if (!adjacency.has(sourceId) || !adjacency.has(targetId)) return null;
  if (!nodesUtm.has(sourceId) || !nodesUtm.has(targetId)) return null;
  const h = clampShadeHour(hour);

  // Binary heap priority queue for efficiency with ~37k nodes.
  const heap: [number, number][] = []; // [distance, node]
  const heapify = (i: number) => {
    while (true) {
      let l = 2 * i + 1, r = 2 * i + 2, s = i;
      if (l < heap.length && heap[l][0] < heap[s][0]) s = l;
      if (r < heap.length && heap[r][0] < heap[s][0]) s = r;
      if (s === i) break;
      [heap[i], heap[s]] = [heap[s], heap[i]];
      i = s;
    }
  };
  const push = (item: [number, number]) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[i], heap[p]] = [heap[p], heap[i]];
      i = p;
    }
  };
  const pop = (): [number, number] | undefined => {
    if (heap.length === 0) return undefined;
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      heapify(0);
    }
    return top;
  };

  const dist = new Map<number, number>();
  const prev = new Map<number, number>();
  const visited = new Set<number>();
  dist.set(sourceId, 0);
  push([0, sourceId]);

  while (heap.length > 0) {
    const [d, node] = pop()!;
    if (visited.has(node)) continue;
    visited.add(node);
    if (node === targetId) break;

    const adj = adjacency.get(node);
    if (!adj) continue;

    for (const edgeIdx of adj) {
      const edge = edges[edgeIdx];
      const nextNode = edge.u === node ? edge.v : edge.u;
      if (visited.has(nextNode)) continue;

      const segCost = edge.lengthM * (1 + weight * (1 - (edge.shade[h] ?? 0.5)));
      const newDist = d + segCost;
      if (newDist < (dist.get(nextNode) ?? Infinity)) {
        dist.set(nextNode, newDist);
        prev.set(nextNode, node);
        push([newDist, nextNode]);
      }
    }
  }

  if (!visited.has(targetId)) return null;

  const path: number[] = [targetId];
  let cur = targetId;
  while (cur !== sourceId) {
    const p = prev.get(cur);
    if (p === undefined) return null;
    path.push(p);
    cur = p;
  }
  path.reverse();
  return path;
}

/**
 * Convert a node-id path to a [lon, lat] coordinate sequence.
 * For each pair of consecutive nodes, we insert the actual edge geometry
 * (if it exists in the graph) so the rendered route follows real streets.
 */
export function pathToCoords(
  path: number[],
  graph: ShadeGraph,
): [number, number][] {
  if (path.length === 0) return [];
  const coords: [number, number][] = [];

  // Build a quick lookup from (u,v) → edge index for geometry insertion.
  // We already have adjacency; build a directed edge map.
  const dirEdge = new Map<string, number>();
  for (let i = 0; i < graph.edges.length; i++) {
    const { u, v } = graph.edges[i];
    dirEdge.set(`${u},${v}`, i);
    dirEdge.set(`${v},${u}`, i);
  }

  for (let i = 0; i < path.length; i++) {
    const nodeId = path[i];
    const pos = graph.nodes.get(nodeId);
    if (!pos) continue;
    if (i === 0) {
      coords.push(pos);
      continue;
    }
    // Insert the edge geometry between path[i-1] and path[i] if available.
    const prevId = path[i - 1];
    const edgeIdx = dirEdge.get(`${prevId},${nodeId}`);
    if (edgeIdx !== undefined) {
      const edge = graph.edges[edgeIdx];
      // Use the edge's full geometry, oriented from prevId to nodeId.
      let edgeCoords = edge.coords;
      if (edge.u !== prevId) {
        edgeCoords = [...edge.coords].reverse();
      }
      // Skip the first point (already added as the previous node).
      for (let j = 1; j < edgeCoords.length; j++) {
        coords.push(edgeCoords[j]);
      }
    } else {
      coords.push(pos);
    }
  }
  return coords;
}
