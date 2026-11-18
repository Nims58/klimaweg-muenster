import type { FeatureCollection, LineString, Position } from "geojson";

/**
 * Sample GeoJSON layers for the prototype.
 *
 * IMPORTANT: these are *illustrative* geometries for UI development.
 * They are not derived from OpenStreetMap and do not represent real
 * building footprints, trees or flood hazard areas.
 *
 * A future step will replace each placeholder with real data (OSM,
 * OSMnx, city GIS, DWD flood maps, etc.).
 */

/* ------------------------------------------------------------------ */
/* Building footprints (placeholder polygons)                          */
/* ------------------------------------------------------------------ */

const buildingCoords: [number, number][][] = [
  // A block of buildings near the Promenade
  [
    [7.6375, 51.9495],
    [7.6395, 51.9495],
    [7.6395, 51.9505],
    [7.6375, 51.9505],
    [7.6375, 51.9495],
  ],
  // Buildings near the Aasee east bank
  [
    [7.636, 51.947],
    [7.638, 51.947],
    [7.638, 51.948],
    [7.636, 51.948],
    [7.636, 51.947],
  ],
  // University quarter block
  [
    [7.631, 51.95],
    [7.633, 51.95],
    [7.633, 51.951],
    [7.631, 51.951],
    [7.631, 51.95],
  ],
  // Altstadt block
  [
    [7.625, 51.952],
    [7.627, 51.952],
    [7.627, 51.953],
    [7.625, 51.953],
    [7.625, 51.952],
  ],
];

export const sampleBuildings: FeatureCollection = {
  type: "FeatureCollection",
  features: buildingCoords.map((coords, i) => ({
    type: "Feature" as const,
    id: `bldg-${i}`,
    properties: {
      name: "Building footprint (sample)",
      source: "placeholder",
    },
    geometry: { type: "Polygon", coordinates: [coords] } as any,
  })),
};

/* ------------------------------------------------------------------ */
/* Green infrastructure (tree clusters as small polygons/circles)      */
/* ------------------------------------------------------------------ */

const greenCoords: [number, number][][] = [
  // Aasee shoreline green strip (west side)
  [
    [7.6338, 51.946],
    [7.636, 51.9462],
    [7.636, 51.9478],
    [7.6338, 51.9478],
    [7.6338, 51.946],
  ],
  // Tree-lined section along the Promenade
  [
    [7.64, 51.9505],
    [7.644, 51.9505],
    [7.644, 51.9512],
    [7.64, 51.9512],
    [7.64, 51.9505],
  ],
  // University park area
  [
    [7.629, 51.9495],
    [7.6315, 51.9495],
    [7.6315, 51.9505],
    [7.629, 51.9505],
    [7.629, 51.9495],
  ],
];

export const sampleGreenInfrastructure: FeatureCollection = {
  type: "FeatureCollection",
  features: greenCoords.map((coords, i) => ({
    type: "Feature" as const,
    id: `green-${i}`,
    properties: {
      name: "Green infrastructure (sample)",
      source: "placeholder",
    },
    geometry: { type: "Polygon", coordinates: [coords] } as any,
  })),
};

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
