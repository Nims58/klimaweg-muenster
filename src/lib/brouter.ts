/**
 * BRouter HTTP API client.
 *
 * Calls a locally-running BRouter standalone server to compute real
 * bicycle routes between two points. The server runs on a configurable
 * port (default 17777) and uses the OSM segments4 tile for Münster.
 *
 * Scenarios map to BRouter profiles:
 *   - "fastest" → car-fast  (fastest general routing, used as a proxy)
 *   - "cool"    → trekking  (slower, more scenic / shaded paths)
 *   - "grip"    → fastbike  (prefers smooth, suitable surfaces)
 *   - "flood"   → safety    (avoids hazardous / exposed sections)
 *
 * The BRouter server must be started separately (see README.md).
 * If the server is unreachable, the caller should fall back to mock data.
 */

import type { LineString, ScenarioId } from "@/types";

/**
 * BRouter server base URL.
 *
 * The Vite dev server proxies `/brouter` requests to the BRouter server
 * (see vite.config.ts). The browser always sends same-origin requests to
 * `/brouter`, so no CORS is needed.
 *
 * VITE_BROUTER_URL is used by the Vite proxy config to know where to
 * forward requests. It is NOT used directly by the browser.
 */
const BROUTER_BASE_URL = "";

/** Map WeatherWise scenarios to BRouter profile names. */
const SCENARIO_PROFILE: Record<ScenarioId, string> = {
  fastest: "car-fast",
  cool: "trekking",
  grip: "fastbike",
  flood: "safety",
};

/** Raw GeoJSON feature returned by BRouter for a single route. */
interface BrouterFeature {
  type: "Feature";
  properties: {
    creator: string;
    name: string;
    "track-length": string; // distance in metres
    // other properties may be present
  };
  geometry: {
    type: "LineString";
    coordinates: number[][]; // [lon, lat, elev?]
  };
}

interface BrouterFeatureCollection {
  type: "FeatureCollection";
  features: BrouterFeature[];
}

/** Parsed route result from BRouter. */
export interface BrouterRoute {
  /** GeoJSON LineString of the route (WGS84). */
  geometry: LineString;
  /** Total distance in metres. */
  distanceM: number;
  /** Estimated travel time in minutes (computed from distance + profile speed). */
  travelTimeMin: number;
  /** The BRouter profile used. */
  profile: string;
}

/**
 * Estimate travel time from distance and a rough average bicycle speed per
 * profile. BRouter does not return travel time in its GeoJSON response, so
 * we approximate using typical cycling speeds.
 *
 * Note: the "car-fast" profile is a BRouter car profile used as a proxy for
 * "fastest" routing. We still display bicycle-appropriate times (15 km/h)
 * since the user is cycling, not driving.
 */
function estimateTravelTime(distanceM: number, profile: string): number {
  const speedsKmh: Record<string, number> = {
    // All profiles use a typical city-cycling speed for the comparison cards.
    // A future backend could replace this with per-segment speed data.
    "car-fast": 15,
    trekking: 15,
    fastbike: 18,
    safety: 15,
  };
  const speedKmh = speedsKmh[profile] ?? 15;
  const distanceKm = distanceM / 1000;
  return (distanceKm / speedKmh) * 60; // minutes
}

/**
 * Fetch a route from the BRouter server.
 *
 * @param originLonLat  [lon, lat] of the origin
 * @param destLonLat    [lon, lat] of the destination
 * @param scenario      the WeatherWise scenario (maps to a BRouter profile)
 * @returns The route geometry, distance, and estimated travel time.
 * @throws if the server is unreachable or returns an error.
 */
export async function fetchBrouterRoute(
  originLonLat: [number, number],
  destLonLat: [number, number],
  scenario: ScenarioId,
): Promise<BrouterRoute> {
  const profile = SCENARIO_PROFILE[scenario];
  const lonlats = `${originLonLat[0]},${originLonLat[1]}|${destLonLat[0]},${destLonLat[1]}`;

  const url = new URL(`${BROUTER_BASE_URL}/brouter`, window.location.origin);
  url.searchParams.set("lonlats", lonlats);
  url.searchParams.set("profile", profile);
  url.searchParams.set("alternativeidx", "0");
  url.searchParams.set("format", "geojson");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const res = await fetch(url.toString(), {
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(
        `BRouter server returned ${res.status}. Is the BRouter server running?`,
      );
    }

    const json: BrouterFeatureCollection = await res.json();

    if (!json.features || json.features.length === 0) {
      throw new Error("BRouter returned no route features.");
    }

    const feature = json.features[0];
    const distanceM = parseInt(feature.properties["track-length"], 10) || 0;
    const travelTimeMin = estimateTravelTime(distanceM, profile);

    // Convert BRouter coordinates [lon, lat, elev?] to [lon, lat] for GeoJSON
    const coordinates = feature.geometry.coordinates.map((c) => [
      c[0],
      c[1],
    ]);

    return {
      geometry: { type: "LineString", coordinates },
      distanceM,
      travelTimeMin,
      profile,
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Fetch both routes (fastest + weather-adapted) from BRouter in parallel.
 * Returns null if the server is unreachable (caller should fall back to mock).
 */
export async function fetchBothBrouterRoutes(
  originLonLat: [number, number],
  destLonLat: [number, number],
  scenario: ScenarioId,
): Promise<{
  fastest: BrouterRoute;
  weatherAdapted: BrouterRoute;
} | null> {
  try {
    const [fastest, weatherAdapted] = await Promise.all([
      fetchBrouterRoute(originLonLat, destLonLat, "fastest"),
      fetchBrouterRoute(originLonLat, destLonLat, scenario),
    ]);
    return { fastest, weatherAdapted };
  } catch {
    return null;
  }
}
