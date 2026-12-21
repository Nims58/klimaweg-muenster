import type { MapLayer } from "@/types";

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
 */
export const MAP_LAYERS: MapLayer[] = [
  {
    id: "bicycle-network",
    label: "Bicycle network",
    description: "Bike network with shade/flood/ice (OSMnx)",
    isPlaceholder: false,
    service:
      "https://services1.arcgis.com/W47q82gM5Y2xNen1/arcgis/rest/services/muenster_bike_routes/FeatureServer/0",
    geometryType: "polyline",
    legend: { type: "line", color: "#38bdf8" },
  },
  {
    id: "green-infrastructure",
    label: "Trees",
    description: "Trees (Stadt Münster)",
    isPlaceholder: false,
    service:
      "https://services1.arcgis.com/W47q82gM5Y2xNen1/arcgis/rest/services/Munster_Baume/FeatureServer/3",
    geometryType: "point",
    legend: { type: "point", color: "#4ade80" },
  },
  {
    id: "buildings",
    label: "Buildings",
    description: "Building footprints (OSM + LoD1 heights)",
    isPlaceholder: false,
    service:
      "https://services1.arcgis.com/W47q82gM5Y2xNen1/arcgis/rest/services/buildings_muenster/FeatureServer/0",
    geometryType: "polygon",
    legend: { type: "polygon", color: "#cbd5e1" },
  },
  {
    id: "wind",
    label: "Wind direction",
    description: "10 m wind barbs (DWD ICON)",
    isPlaceholder: false,
    wms: {
      url: "https://maps.dwd.de/geoserver/ows",
      sublayer: "dwd:Icon_reg025_fd_sl_UV10M",
      style: "icon_reg025_fd_sl_uv10m_wmc_windbarbs",
      version: "1.3.0",
    },
    legend: { type: "point", color: "#0ea5e9" },
  },
];

export function getLayerById(id: string): MapLayer | undefined {
  return MAP_LAYERS.find((l) => l.id === id);
}
