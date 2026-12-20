import type { FeatureCollection } from "geojson";

/**
 * openSenseMap (senseBox) client.
 *
 * Fetches live sensor data from the openSenseMap API
 * (https://api.opensensemap.org/boxes) for the Münster study area and
 * converts it into a GeoJSON FeatureCollection for the map.
 *
 * The API is CORS-enabled (`Access-Control-Allow-Origin: *`), so the
 * browser can fetch it directly. We query the study-area bbox with
 * `full=true` so each box's sensors (including the latest measurement)
 * come back in a single request.
 */

/** Study-area bbox [lonW, latS, lonE, latN] — matches the project extent. */
const STUDY_BBOX = "7.52992,51.901926,7.736756,52.00964";

const API_URL = "https://api.opensensemap.org/boxes";

/** A single live temperature station. */
export interface TemperatureStation {
  name: string;
  boxId: string;
  sensorId: string;
  /** Temperature in the sensor's unit (typically °C). */
  temperature: number;
  unit: string;
  /** ISO timestamp of the latest measurement. */
  updatedAt: string;
  /** [lon, lat] in WGS84. */
  position: [number, number];
}

/** Whether a sensor measures temperature. */
function isTemperatureSensor(sensor: any): boolean {
  return /temperatur|temperature/i.test(sensor?.title ?? "");
}

/**
 * Fetch all boxes in the study area that have a live temperature sensor.
 * Returns the stations with their latest measurement.
 */
export async function fetchTemperatureStations(
  signal?: AbortSignal,
): Promise<TemperatureStation[]> {
  const params = new URLSearchParams({
    bbox: STUDY_BBOX,
    limit: "20",
    full: "true",
  });

  const res = await fetch(`${API_URL}?${params.toString()}`, { signal });
  if (!res.ok) {
    throw new Error(`openSenseMap request failed (${res.status})`);
  }

  const data: any[] = await res.json();

  return data
    .map((box) => {
      const sensor = box.sensors?.find(
        (s: any) => isTemperatureSensor(s) && s.lastMeasurement?.value,
      );
      if (!sensor) return null;
      return {
        name: box.name,
        boxId: box._id,
        sensorId: sensor._id,
        temperature: parseFloat(sensor.lastMeasurement.value),
        unit: sensor.unit,
        updatedAt: sensor.lastMeasurement.createdAt,
        position: [box.longitude, box.latitude] as [number, number],
      };
    })
    .filter((s): s is TemperatureStation => s !== null);
}

/** Convert temperature stations into a GeoJSON FeatureCollection. */
export function temperatureStationsToFeatureCollection(
  stations: TemperatureStation[],
): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: stations.map((s) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: s.position },
      properties: {
        name: s.name,
        temperature: s.temperature,
        unit: s.unit,
        updatedAt: s.updatedAt,
        boxId: s.boxId,
        sensorId: s.sensorId,
      },
    })),
  };
}
