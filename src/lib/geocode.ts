/**
 * Geocoding via OpenStreetMap Nominatim.
 *
 * Nominatim provides free geocoding (forward: name → lat/lon, reverse:
 * lat/lon → name) with a usage policy of ≤ 1 request/second. We debounce
 * in the UI and use `format=jsonv2` for a clean response.
 *
 * We bias the search to Münster (Germany) by including a `viewbox` and
 * `bounded=0` (bias, not hard-bound) so results outside Münster are still
 * possible but less likely.
 */

export interface GeocodeResult {
  id: string;
  name: string;
  displayName: string;
  position: [number, number]; // [lon, lat]
  type?: string;
}

/**
 * Study-area viewbox: [lonW, latS, lonE, latN].
 * Matches the project's study extent — geocoding is hard-bounded to this
 * box so users can only pick start/destination points inside the study area.
 */
const STUDY_VIEWBOX = "7.52992,51.901926,7.736756,52.00964";

/** Study-area bounds as [lonW, latS, lonE, latN]. */
const STUDY_BOUNDS: [number, number, number, number] = [
  7.52992, 51.901926, 7.736756, 52.00964,
];

/**
 * Whether a [lon, lat] position lies inside the study area.
 * Used to reject start/destination points outside the project scope.
 */
export function isWithinStudyArea(position: [number, number]): boolean {
  const [lon, lat] = position;
  const [lonW, latS, lonE, latN] = STUDY_BOUNDS;
  return lon >= lonW && lon <= lonE && lat >= latS && lat <= latN;
}

const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const NOMINATIM_HEADERS: Record<string, string> = {
  Accept: "application/json",
  "User-Agent": "WeatherWiseCyclingPrototype/1.0 (MSc Geoinformatics)",
};

/**
 * Search for places by free-text query, biased to Münster.
 * Returns up to `limit` results (default 6).
 */
export async function geocodeSearch(
  query: string,
  limit = 6,
  signal?: AbortSignal,
): Promise<GeocodeResult[]> {
  if (query.trim().length < 2) return [];

  // Bias results toward Münster: if the query doesn't already mention
  // "Münster", append it so Nominatim prioritises Münster matches.
  const q = query.trim();
  const effectiveQuery = /münster|muenster/i.test(q)
    ? q
    : `${q}, Münster`;

  const params = new URLSearchParams({
    q: effectiveQuery,
    format: "jsonv2",
    limit: String(limit),
    viewbox: STUDY_VIEWBOX,
    // Hard-bound results to the study area (only return points inside it).
    bounded: "1",
    countrycodes: "de",
  });

  const url = `${NOMINATIM_URL}?${params.toString()}`;

  const res = await fetch(url, { headers: NOMINATIM_HEADERS, signal });
  if (!res.ok) {
    throw new Error(`Geocoding request failed (${res.status})`);
  }

  const data: any[] = await res.json();

  return data.map((item) => ({
    id: String(item.osm_type) + "_" + item.osm_id,
    name: item.name ?? item.display_name?.split(",")[0] ?? "Unnamed",
    displayName: item.display_name,
    position: [parseFloat(item.lon), parseFloat(item.lat)],
    type: item.type,
  }));
}

/**
 * Reverse geocode: get a place name from coordinates.
 * Used by "Use my location" to label the user's position.
 */
export async function reverseGeocode(
  lon: number,
  lat: number,
  signal?: AbortSignal,
): Promise<GeocodeResult | null> {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    format: "jsonv2",
    zoom: "16",
  });

  const url = `https://nominatim.openstreetmap.org/reverse?${params.toString()}`;
  const res = await fetch(url, { headers: NOMINATIM_HEADERS, signal });
  if (!res.ok) return null;

  const data = await res.json();
  if (!data.display_name) return null;

  return {
    id: "rev_" + Math.round(lon * 10000) + "_" + Math.round(lat * 10000),
    name: data.name ?? data.display_name.split(",")[0],
    displayName: data.display_name,
    position: [lon, lat],
    type: data.type,
  };
}
