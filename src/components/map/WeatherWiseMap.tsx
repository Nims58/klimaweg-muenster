import { useEffect, useRef, useState } from "react";
import type { Position } from "geojson";
import Map from "@arcgis/core/Map";
import MapView from "@arcgis/core/views/MapView";
import Basemap from "@arcgis/core/Basemap";
import WebTileLayer from "@arcgis/core/layers/WebTileLayer";
import Graphic from "@arcgis/core/Graphic";
import Point from "@arcgis/core/geometry/Point";
import Polyline from "@arcgis/core/geometry/Polyline";
import Polygon from "@arcgis/core/geometry/Polygon";
import { INITIAL_VIEW, MAP_STYLE_URL, MAP_CREDIT, STUDY_AREA } from "@/config/map";
import type { LayerId, LineString } from "@/types";
import { MAP_LAYERS } from "@/data/sampleData";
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
 * - Sample data layers (bicycle network, buildings, green infra, hazards,
 *   route alternatives) toggled via `layerVisibility`.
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

/** Per-layer styling for the sample data layers. */
const LAYER_STYLE: Record<LayerId, { symbol: any }> = {
  buildings: {
    symbol: {
      type: "simple-fill",
      color: "#cbd5e1",
      outline: { color: "#94a3b8", width: 1 },
    },
  },
  "green-infrastructure": {
    symbol: {
      type: "simple-fill",
      color: "#86efac",
      outline: { color: "#22c55e", width: 1 },
    },
  },
  "hazard-areas": {
    symbol: {
      type: "simple-fill",
      color: "#93c5fd",
      outline: { color: "#2563eb", width: 1 },
    },
  },
  "route-alternatives": {
    symbol: { type: "simple-line", color: "#94a3b8", width: 2, style: "dash" },
  },
};

/** Convert a GeoJSON feature to an ArcGIS Graphic (or null). */
function featureToGraphic(feature: any, layerId: LayerId): Graphic | null {
  const geometry = feature.geometry;
  if (!geometry) return null;

  if (geometry.type === "LineString") {
    const polyline = new Polyline({
      paths: [geometry.coordinates as number[][]],
      spatialReference: { wkid: 4326 },
    });
    return new Graphic({ geometry: polyline, symbol: LAYER_STYLE[layerId].symbol });
  }
  if (geometry.type === "Polygon") {
    const polygon = new Polygon({
      rings: geometry.coordinates as number[][][],
      spatialReference: { wkid: 4326 },
    });
    return new Graphic({ geometry: polygon, symbol: LAYER_STYLE[layerId].symbol });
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
      },
    });
  }
  return null;
}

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
  /** Grouped graphics per layer id, for show/hide toggling. */
  const layerGraphicsRef = useRef<Record<LayerId, any[]>>({} as any);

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
        await view.when();
        if (!cancelled) setMapReady(true);
      } catch (err: any) {
        if (!cancelled) {
          setMapError(err?.message ?? "The map failed to load.");
        }
      }
    })();

    return () => {
      cancelled = true;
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
        },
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
        },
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
        },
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
        },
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
  /* Sample data layers (toggle visibility)                             */
  /* ---------------------------------------------------------------- */
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !mapReady) return;

    for (const layer of MAP_LAYERS) {
      const visible = layerVisibility[layer.id];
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
  }, [viewRef, mapReady, layerVisibility]);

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
