import type { MapLayer } from "@/types";
import {
  sampleBuildings,
  sampleGreenInfrastructure,
  sampleHazardAreas,
  sampleRouteAlternatives,
} from "./sampleLayers";

/**
 * Layer catalogue for the map.
 *
 * Each layer carries a `data` FeatureCollection and a `isPlaceholder`
 * flag so the UI can clearly label sample data. Toggle visibility is
 * handled by the map components.
 */
export const MAP_LAYERS: MapLayer[] = [
  {
    id: "buildings",
    label: "Buildings",
    description: "Buildings used for shade estimation",
    isPlaceholder: true,
    data: sampleBuildings,
  },
  {
    id: "green-infrastructure",
    label: "Trees",
    description: "Trees and green space",
    isPlaceholder: true,
    data: sampleGreenInfrastructure,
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
