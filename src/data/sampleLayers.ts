import type { FeatureCollection, LineString, Position } from "geojson";

/**
 * Sample GeoJSON layers for the prototype.
 *
 * IMPORTANT: these are *illustrative* geometries for UI development.
 * They are not derived from OpenStreetMap and do not represent real
 * flood hazard areas.
 *
 * Real data layers (buildings, trees, bicycle network) are loaded from
 * GeoJSON files in `public/data/` — see `src/data/sampleData.ts`.
 */

/* ------------------------------------------------------------------ */
/* Heavy-rain hazard areas (illustrative polygons)                     */
/* ------------------------------------------------------------------ */

const hazardCoords: [number, number][][] = [
  // Low-lying area near the Aasee south
  [
    [7.6335, 51.9455],
    [7.636, 51.9455],
    [7.636, 51.9468],
    [7.6335, 51.9468],
    [7.6335, 51.9455],
  ],
  // Small low-lying zone near the Hbf
  [
    [7.621, 51.9545],
    [7.6235, 51.9545],
    [7.6235, 51.9555],
    [7.621, 51.9555],
    [7.621, 51.9545],
  ],
];

export const sampleHazardAreas: FeatureCollection = {
  type: "FeatureCollection",
  features: hazardCoords.map((coords, i) => ({
    type: "Feature" as const,
    id: `hazard-${i}`,
    properties: {
      name: "Heavy-rain hazard area (illustrative)",
      source: "placeholder",
    },
    geometry: { type: "Polygon", coordinates: [coords] } as any,
  })),
};

/* ------------------------------------------------------------------ */
/* Route alternatives (the actual two routes)                          */
/* ------------------------------------------------------------------ */

/**
 * Fastest route: Hbf → straight through Altstadt → Aasee east bank.
 * Plausible but not computed from a real bicycle network.
 */
export const fastestRouteCoords: Position[] = [
  [7.6221, 51.9556], // Münster Hbf
  [7.623, 51.954],
  [7.6245, 51.9522],
  [7.627, 51.9508],
  [7.63, 51.9502],
  [7.633, 51.9498],
  [7.6352, 51.9462], // Aasee east bank
];

/**
 * Weather-adapted route: Hbf → detours north via the Promenade,
 * passing along tree-lined streets, to the Aasee east bank.
 * Longer but (illustratively) shadier / smoother / safer.
 */
export const weatherRouteCoords: Position[] = [
  [7.6221, 51.9556], // Münster Hbf
  [7.6215, 51.9545],
  [7.6225, 51.9532],
  [7.6245, 51.952],
  [7.627, 51.9515],
  [7.63, 51.9512],
  [7.634, 51.951],
  [7.636, 51.9505],
  [7.638, 51.9495],
  [7.6375, 51.9485],
  [7.636, 51.9472],
  [7.6352, 51.9462], // Aasee east bank
];

export const fastestRouteGeometry: LineString = {
  type: "LineString",
  coordinates: fastestRouteCoords,
};

export const weatherRouteGeometry: LineString = {
  type: "LineString",
  coordinates: weatherRouteCoords,
};

/** Combined route-alternatives layer for the map. */
export const sampleRouteAlternatives: FeatureCollection = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature" as const,
      id: "route-fastest",
      properties: { name: "Fastest route (sample)" },
      geometry: fastestRouteGeometry,
    },
    {
      type: "Feature" as const,
      id: "route-weather",
      properties: { name: "Weather-adapted route (sample)" },
      geometry: weatherRouteGeometry,
    },
  ],
};
