import { useEffect, useRef, useState } from "react";
import type { Position } from "geojson";
import Map from "@arcgis/core/Map";
import MapView from "@arcgis/core/views/MapView";
import Basemap from "@arcgis/core/Basemap";
import WebTileLayer from "@arcgis/core/layers/WebTileLayer";
import FeatureLayer from "@arcgis/core/layers/FeatureLayer";
import Graphic from "@arcgis/core/Graphic";
import Point from "@arcgis/core/geometry/Point";
import Polyline from "@arcgis/core/geometry/Polyline";
import Polygon from "@arcgis/core/geometry/Polygon";
import { INITIAL_VIEW, MAP_STYLE_URL, MAP_CREDIT, STUDY_AREA } from "@/config/map";
import type { LayerId, LineString } from "@/types";
import { MAP_LAYERS } from "@/data/sampleData";
import { VectorTileLayer, type ArcgisClasses, type TileStyle } from "@/lib/vectorTileLayer";
import { cn } from "@/lib/utils";

/**
 * The interactive ArcGIS map (ArcGIS Maps SDK for JavaScript v5).
 *
 * - Centred on central Münster.
 * - Basemap: a light, low-contrast web-tile basemap (VITE_MAP_STYLE).
 * - Route lines as simple-line graphics:
 *     selected    = solid brand-green (prominent)
 *     alternative = dashed muted grey (visible but subdued)
 *   Distinguishable without colour alone (solid vs dashed).
 * - Origin (green) / destination (dark) point markers.
 * - Data layers toggled via `layerVisibility`:
 *     - Large GeoJSON layers (buildings, bicycle network) are rendered via
 *       vector tiling (geojson-vt) for performance.
 *     - Small GeoJSON layers (tree canopy, placeholders) are rendered as
 *       individual ArcGIS graphics.
 * - Zoom in / zoom out / return-to-study-area controls.
 *
 * The MapView is created once on mount; prop changes only update graphics
 * in place (no map rebuild), so React re-renders are cheap.
 */

interface WeatherWiseMapProps {
  selectedRouteGeometry: LineString;
  alternativeRouteGeometry: LineString;
  originPosition: Position;
  destinationPosition: Position;
  layerVisibility: Record<LayerId, boolean>;
}

/** Per-layer styling for data layers (lines / fills). */
const LAYER_STYLE: Record<LayerId, TileStyle> = {
  "bicycle-network": {
    line: { type: "simple-line", color: "#0ea5e9", width: 2, cap: "round" } as any,
  },
  "green-infrastructure": {
    fill: {
      type: "simple-fill",
      color: "#86efac",
      outline: { color: "#22c55e", width: 1 },
    } as any,
  },
  buildings: {
    fill: {
      type: "simple-fill",
      color: "#cbd5e1",
      outline: { color: "#94a3b8", width: 0.5 },
    } as any,
  },
  "hazard-areas": {
    fill: {
      type: "simple-fill",
      color: "#93c5fd",
      outline: { color: "#2563eb", width: 1 },
    } as any,
  },
  "route-alternatives": {
    line: { type: "simple-line", color: "#94a3b8", width: 2, style: "dash" } as any,
  },
};

/** Convert a GeoJSON feature to an ArcGIS Graphic (or null). */
function featureToGraphic(feature: any, layerId: LayerId): Graphic | null {
  const geometry = feature.geometry;
  const style = LAYER_STYLE[layerId];
  if (!geometry) return null;

  if (geometry.type === "LineString") {
    const polyline = new Polyline({
      paths: [geometry.coordinates as number[][]],
      spatialReference: { wkid: 4326 },
    });
    const symbol = style.line;
    if (!symbol) return null;
    return new Graphic({ geometry: polyline, symbol });
  }
  if (geometry.type === "Polygon") {
    const polygon = new Polygon({
      rings: geometry.coordinates as number[][][],
      spatialReference: { wkid: 4326 },
    });
    const symbol = style.fill;
    if (!symbol) return null;
    return new Graphic({ geometry: polygon, symbol });
  }
  if (geometry.type === "Point") {
    const [x, y] = geometry.coordinates as [number, number];
    return new Graphic({
      geometry: new Point({ x, y, spatialReference: { wkid: 4326 } }),
      symbol: {
        type: "simple-marker",
        style: "circle",
        size: 8,
        color: "#334155",
      } as any,
    });
  }
  return null;
}

const ARC_GIS_CLASSES: ArcgisClasses = {
  Polyline,
  Polygon,
  Graphic,
};

export function WeatherWiseMap({
  selectedRouteGeometry,
  alternativeRouteGeometry,
  originPosition,
  destinationPosition,
  layerVisibility,
}: WeatherWiseMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<any>(null);
  const selectedGraphicRef = useRef<any>(null);
  const alternativeGraphicRef = useRef<any>(null);
  const originMarkerRef = useRef<any>(null);
  const destMarkerRef = useRef<any>(null);
  /** Grouped graphics per layer id (for small/static layers). */
  const layerGraphicsRef = useRef<Record<LayerId, any[]>>({} as any);
  /** Vector-tiled layers (for large GeoJSON files). */
  const tileLayersRef = useRef<Partial<Record<LayerId, VectorTileLayer>>>({});
  /** Native ArcGIS FeatureLayers (for hosted FeatureServer layers). */
  const serviceLayersRef = useRef<Partial<Record<LayerId, any>>>({});

  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);

  /* ---------------------------------------------------------------- */
  /* Create the MapView once (on mount)                                 */
  /* ---------------------------------------------------------------- */
  useEffect(() => {
    let cancelled = false;
    const container = containerRef.current;
    if (!container) return;

    (async () => {
      try {
        const tileLayer = new WebTileLayer({
          urlTemplate: MAP_STYLE_URL,
          title: "Street basemap (demo)",
          copyright: MAP_CREDIT,
        });
        const basemap = new Basemap({ baseLayers: [tileLayer] });
        const map = new Map({ basemap });
        const view = new MapView({
          container,
          map,
          center: [INITIAL_VIEW.center[0], INITIAL_VIEW.center[1]],
          zoom: INITIAL_VIEW.zoom,
        });
        viewRef.current = view;
        // Wait for the view to be ready, but don't block on basemap load.
        // The basemap tiles load asynchronously in the background; a slow or
        // failing tile service shouldn't block the rest of the map UI.
        await Promise.race([
          view.when(),
          new Promise<void>((resolve) => setTimeout(resolve, 5000)),
        ]);
        if (!cancelled) setMapReady(true);
      } catch (err: any) {
        if (!cancelled) {
          setMapError(err?.message ?? "The map failed to load.");
        }
      }
    })();

    return () => {
      cancelled = true;
      // Destroy all vector-tiled layers.
      for (const layer of Object.values(tileLayersRef.current)) {
        layer?.destroy();
      }
      tileLayersRef.current = {};
      // Remove all native FeatureLayers from the map.
      const map = viewRef.current?.map;
      if (map) {
        for (const layer of Object.values(serviceLayersRef.current)) {
          if (layer) map.remove(layer);
        }
      }
      serviceLayersRef.current = {};
      const view = viewRef.current;
      if (view) {
        view.destroy?.();
        viewRef.current = null;
      }
    };
  }, []);

  /* ---------------------------------------------------------------- */
  /* Route + marker graphics                                            */
  /* ---------------------------------------------------------------- */
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !mapReady) return;

    const lineToPolyline = (line: LineString) =>
      new Polyline({
        paths: [line.coordinates as number[][]],
        spatialReference: { wkid: 4326 },
      });

    // Selected route (solid brand-green, prominent).
    if (!selectedGraphicRef.current) {
      selectedGraphicRef.current = new Graphic({
        geometry: lineToPolyline(selectedRouteGeometry),
        symbol: {
          type: "simple-line",
          color: "#2a7d4f",
          width: 5,
          cap: "round",
          join: "round",
        } as any,
      });
      view.graphics.add(selectedGraphicRef.current);
    } else {
      selectedGraphicRef.current.geometry = lineToPolyline(selectedRouteGeometry);
    }

    // Alternative route (dashed muted grey, visible but subdued).
    if (!alternativeGraphicRef.current) {
      alternativeGraphicRef.current = new Graphic({
        geometry: lineToPolyline(alternativeRouteGeometry),
        symbol: {
          type: "simple-line",
          color: "#64748b",
          width: 3,
          cap: "round",
          join: "round",
          style: "dash",
        } as any,
      });
      view.graphics.add(alternativeGraphicRef.current);
    } else {
      alternativeGraphicRef.current.geometry = lineToPolyline(alternativeRouteGeometry);
    }

    // Origin marker (green).
    const originPoint = new Point({
      x: originPosition[0],
      y: originPosition[1],
      spatialReference: { wkid: 4326 },
    });
    if (!originMarkerRef.current) {
      originMarkerRef.current = new Graphic({
        geometry: originPoint,
        symbol: {
          type: "simple-marker",
          style: "circle",
          size: 14,
          color: "#059669",
          outline: { color: "#ffffff", width: 3 },
        } as any,
      });
      view.graphics.add(originMarkerRef.current);
    } else {
      originMarkerRef.current.geometry = originPoint;
    }

    // Destination marker (dark).
    const destPoint = new Point({
      x: destinationPosition[0],
      y: destinationPosition[1],
      spatialReference: { wkid: 4326 },
    });
    if (!destMarkerRef.current) {
      destMarkerRef.current = new Graphic({
        geometry: destPoint,
        symbol: {
          type: "simple-marker",
          style: "circle",
          size: 14,
          color: "#1e293b",
          outline: { color: "#ffffff", width: 3 },
        } as any,
      });
      view.graphics.add(destMarkerRef.current);
    } else {
      destMarkerRef.current.geometry = destPoint;
    }
  }, [
    mapReady,
    selectedRouteGeometry,
    alternativeRouteGeometry,
    originPosition,
    destinationPosition,
  ]);

  /* ---------------------------------------------------------------- */
  /* Data layers (toggle visibility)                                    */
  /*                                                                    */
  /* Three rendering strategies:                                         */
  /*  - `service` layers: hosted FeatureServer → native FeatureLayer.    */
  /*  - `url` layers: large GeoJSON rendered via vector tiling.          */
  /*  - `data` layers: small GeoJSON rendered as individual graphics.    */
  /* ---------------------------------------------------------------- */
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !mapReady) return;

    for (const layer of MAP_LAYERS) {
      const visible = layerVisibility[layer.id];

      if (layer.service) {
        // Hosted FeatureServer → native FeatureLayer with a simple renderer.
        // The service streams tiles on demand, so the client never downloads
        // or indexes the whole dataset.
        const map = view.map;
        const existing = serviceLayersRef.current[layer.id];
        if (!existing) {
          if (!visible) continue;
          const fl = new FeatureLayer({
            url: layer.service,
            title: layer.label,
            // A simple renderer tells the SDK to use native tiled feature
            // rendering (PBF) instead of querying all features up front.
            renderer: { type: "simple" } as any,
            geometryType: "polyline",
          });
          map.add(fl);
          serviceLayersRef.current[layer.id] = fl;
          // Apply the app's line style once the layer's fields have loaded.
          const line = LAYER_STYLE[layer.id]?.line;
          if (line) {
            fl.when(() => {
              fl.renderer = { type: "simple", symbol: line } as any;
            });
          }
        } else {
          existing.visible = visible;
        }
      } else if (layer.url) {
        // Large layer → vector tiling.
        const existing = tileLayersRef.current[layer.id];
        if (visible) {
          if (!existing) {
            const vl = new VectorTileLayer(
              view,
              layer.url,
              LAYER_STYLE[layer.id],
              ARC_GIS_CLASSES,
            );
            tileLayersRef.current[layer.id] = vl;
            vl
              .init()
              .then(() => vl.refresh())
              .catch((err) => {
                console.warn(`[map] Failed to load layer ${layer.id}`, err);
              });
          } else {
            existing.setVisible(true);
          }
        } else if (existing) {
          existing.setVisible(false);
        }
      } else if (layer.data) {
        // Small layer → individual graphics.
        const existing = layerGraphicsRef.current[layer.id];
        if (visible) {
          if (!existing || existing.length === 0) {
            const graphics = (layer.data as any).features
              .map((f: any) => featureToGraphic(f, layer.id))
              .filter(Boolean) as any[];
            if (graphics.length) {
              view.graphics.addMany(graphics);
              layerGraphicsRef.current[layer.id] = graphics;
            }
          }
        } else if (existing && existing.length) {
          view.graphics.removeMany(existing);
          layerGraphicsRef.current[layer.id] = [];
        }
      }
    }
  }, [viewRef, mapReady, layerVisibility]);

  /* ---------------------------------------------------------------- */
  /* Pan / zoom → refresh vector-tiled layers                           */
  /* ---------------------------------------------------------------- */
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !mapReady) return;

    const onExtentChange = () => {
      for (const layer of Object.values(tileLayersRef.current)) {
        layer?.refresh();
      }
    };

    // `extent-change` fires on pan and zoom (including animated goTos).
    view.on("extent-change", onExtentChange);

    return () => {
      view.off("extent-change", onExtentChange);
    };
  }, [viewRef, mapReady]);

  /* ---------------------------------------------------------------- */
  /* View controls                                                      */
  /* ---------------------------------------------------------------- */
  const handleZoomIn = () => {
    const view = viewRef.current;
    if (view) view.goTo({ zoom: (view.zoom ?? 14) + 1 });
  };
  const handleZoomOut = () => {
    const view = viewRef.current;
    if (view) view.goTo({ zoom: (view.zoom ?? 14) - 1 });
  };
  const handleGoToStudyArea = () => {
    const view = viewRef.current;
    if (view) {
      view.goTo({
        center: [STUDY_AREA.center[0], STUDY_AREA.center[1]],
        zoom: STUDY_AREA.zoom,
      });
    }
  };

  if (mapError) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-50 p-6 text-center">
        <span className="text-3xl" aria-hidden>
          🗺️
        </span>
        <h2 className="text-base font-semibold text-slate-800">Map unavailable</h2>
        <p className="max-w-sm text-sm text-slate-500">
          The interactive map could not be loaded. This may be due to a network
          restriction or a WebGL issue. The route planner remains fully usable
          without the map.
        </p>
        <p className="max-w-sm text-xs text-slate-500">Details: {mapError}</p>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full" aria-label="Interactive map of central Münster">
      <div ref={containerRef} className={cn("h-full w-full", !mapReady && "opacity-0")} />

      {/* View controls (top-right, non-intrusive) */}
      <div className="absolute right-3 top-3 z-10 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Zoom in"
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-lg font-semibold text-slate-700 shadow-panel hover:bg-slate-50"
        >
          +
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Zoom out"
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-lg font-semibold text-slate-700 shadow-panel hover:bg-slate-50"
        >
          −
        </button>
        <button
          type="button"
          onClick={handleGoToStudyArea}
          aria-label="Return to Münster study area"
          title="Return to study area"
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-panel hover:bg-slate-50"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
            <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="2" />
            <circle cx="12" cy="12" r="3" fill="currentColor" />
          </svg>
        </button>
      </div>

      {/* Loading indicator */}
      {!mapReady && !mapError && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-50">
          <div className="flex flex-col items-center gap-2 text-slate-500">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-brand-600" />
            <span className="text-sm">Loading map…</span>
          </div>
        </div>
      )}
    </div>
  );
}
