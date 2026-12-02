import type { MapLayer } from "@/types";
import {
  sampleHazardAreas,
  sampleRouteAlternatives,
} from "./sampleLayers";

/**
 * Layer catalogue for the map.
 *
 * Real data (GeoJSON files in `public/data/`, served by the Vite dev server):
 *  - bicycle-network: OSMnx bike network with shade/flood/ice attributes,
 *                     served as a hosted ArcGIS FeatureServer layer
 *  - green-infrastructure: NDVI-derived tree canopy patches (trees.geojson)
 *  - buildings: ALB/ADNW building footprints along Münster roads
 *               (buildings_along_munster_roads.geojson, ~54k features →
 *               rendered via vector tiling)
 *
 * Placeholder layers (illustrative, pending the geospatial analysis backend):
 *  - hazard-areas (Rainfall), route-alternatives (Temperature)
 */
export const MAP_LAYERS: MapLayer[] = [
  {
    id: "bicycle-network",
    label: "Bicycle network",
    description: "Bike network with shade/flood/ice (OSMnx)",
    isPlaceholder: false,
    service:
      "https://services1.arcgis.com/W47q82gM5Y2xNen1/arcgis/rest/services/muenster_bike_routes/FeatureServer/0",
  },
  {
    id: "green-infrastructure",
    label: "Trees",
    description: "Tree canopy patches (NDVI)",
    isPlaceholder: false,
    url: "/data/trees.geojson",
  },
  {
    id: "buildings",
    label: "Buildings",
    description: "Building footprints (ALB/ADNW)",
    isPlaceholder: false,
    url: "/data/buildings_along_munster_roads.geojson",
  },
  {
    id: "hazard-areas",
    label: "Rainfall",
    description: "Rainfall data",
    isPlaceholder: true,
    data: sampleHazardAreas,
  },
  {
    id: "route-alternatives",
    label: "Temperature",
    description: "Temperature Layer",
    isPlaceholder: true,
    data: sampleRouteAlternatives,
  },
];

export function getLayerById(id: string): MapLayer | undefined {
  return MAP_LAYERS.find((l) => l.id === id);
}
