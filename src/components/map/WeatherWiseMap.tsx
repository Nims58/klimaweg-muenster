import { useEffect, useRef, useState } from "react";
import type { Position } from "geojson";
import Map from "@arcgis/core/Map";
import MapView from "@arcgis/core/views/MapView";
import Basemap from "@arcgis/core/Basemap";
import WebTileLayer from "@arcgis/core/layers/WebTileLayer";
import FeatureLayer from "@arcgis/core/layers/FeatureLayer";
import WMSLayer from "@arcgis/core/layers/WMSLayer";
import Graphic from "@arcgis/core/Graphic";
import Point from "@arcgis/core/geometry/Point";
import Polyline from "@arcgis/core/geometry/Polyline";
import Polygon from "@arcgis/core/geometry/Polygon";
import Circle from "@arcgis/core/geometry/Circle";
import Extent from "@arcgis/core/geometry/Extent";
import { geographicToWebMercator } from "@arcgis/core/geometry/support/webMercatorUtils";
import { INITIAL_VIEW, STUDY_AREA, BASEMAPS, DEFAULT_BASEMAP_ID, type BasemapId, type BasemapOption } from "@/config/map";
import type { LayerId, LineString } from "@/types";
import { MAP_LAYERS } from "@/data/sampleData";
import { VectorTileLayer, type ArcgisClasses, type TileStyle } from "@/lib/vectorTileLayer";
import { LayerControl } from "./LayerControl";
import { BasemapToggle } from "./BasemapToggle";
import { cn } from "@/lib/utils";

/**
 * The interactive ArcGIS map (ArcGIS Maps SDK for JavaScript v5).
 *
 * - Centred on central Münster.
 * - Basemap: standard OpenStreetMap raster tiles (the default), with a
 *   compact basemap toggle (top-right) to cycle OSM ↔ satellite.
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
  selectedRouteGeometry: LineString | null;
  originPosition: Position | null;
  destinationPosition: Position | null;
  layerVisibility: Record<LayerId, boolean>;
  onToggleLayer: (id: LayerId) => void;
  basemap: BasemapId;
  onBasemapChange: (id: BasemapId) => void;
  /** True while a route is being computed (BRouter or shade graph). */
  routeLoading?: boolean;
}

/** Per-layer styling for data layers (lines / fills). */
const LAYER_STYLE: Record<LayerId, TileStyle> = {
  "bicycle-network": {
    // Thin, softly-saturated blue so the dense network reads as a quiet
    // reference layer instead of competing with the route line.
    line: { type: "simple-line", color: "#38bdf8", width: 1.25, cap: "round" } as any,
  },
  "green-infrastructure": {
    // Soft, natural green that sits under the route rather than competing
    // with the emerald route/marker colours.
    marker: {
      type: "simple-marker",
      style: "circle",
      size: 5,
      color: "#4ade80",
      outline: { color: "#22c55e", width: 0.5 },
    } as any,
  },
  buildings: {
    fill: {
      type: "simple-fill",
      color: "#cbd5e1",
      outline: { color: "#94a3b8", width: 0.5 },
    } as any,
  },
  // The wind layer is a WMS service styled server-side (wind barbs), so it
  // has no client-side symbol.
  wind: {},
};

/** Build an ArcGIS Basemap from a configured basemap option. */
function buildBasemap(option: BasemapOption): Basemap {
  const tileLayer = new WebTileLayer({
    urlTemplate: option.urlTemplate,
    title: option.label,
    copyright: option.copyright,
  });
  return new Basemap({ baseLayers: [tileLayer] });
}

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
    const color = style.markerColor
      ? style.markerColor(feature.properties)
      : style.marker?.color ?? "#334155";
    return new Graphic({
      geometry: new Point({ x, y, spatialReference: { wkid: 4326 } }),
      symbol: {
        type: "simple-marker",
        style: "circle",
        size: 8,
        color,
        outline: { color: "#ffffff", width: 1 },
      } as any,
    });
  }
  return null;
}

/**
 * Compute the WGS84 extent covering a route line and its endpoints.
 * Returns null when there is no usable geometry.
 */
function routeToExtent(
  line: LineString,
  origin: Position | null,
  destination: Position | null,
): Extent | null {
  let xmin = Infinity;
  let ymin = Infinity;
  let xmax = -Infinity;
  let ymax = -Infinity;

  const include = (pos: Position | null) => {
    if (!pos) return;
    const [x, y] = pos;
    if (x < xmin) xmin = x;
    if (x > xmax) xmax = x;
    if (y < ymin) ymin = y;
    if (y > ymax) ymax = y;
  };

  for (const [x, y] of line.coordinates) {
    if (x < xmin) xmin = x;
    if (x > xmax) xmax = x;
    if (y < ymin) ymin = y;
    if (y > ymax) ymax = y;
  }
  include(origin);
  include(destination);

  if (!Number.isFinite(xmin) || !Number.isFinite(ymin)) return null;

  // Pad slightly so the route isn't flush against the viewport edges.
  const pad = 0.0005;
  return new Extent({
    xmin: xmin - pad,
    ymin: ymin - pad,
    xmax: xmax + pad,
    ymax: ymax + pad,
    spatialReference: { wkid: 4326 },
  });
}

const ARC_GIS_CLASSES: ArcgisClasses = {
  Polyline,
  Polygon,
  Graphic,
};

export function WeatherWiseMap({
  selectedRouteGeometry,
  originPosition,
  destinationPosition,
  layerVisibility,
  onToggleLayer,
  basemap,
  onBasemapChange,
  routeLoading,
}: WeatherWiseMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<any>(null);
  const selectedGraphicRef = useRef<any>(null);
  const originMarkerRef = useRef<any>(null);
  const destMarkerRef = useRef<any>(null);
  /** Grouped graphics per layer id (for small/static layers). */
  const layerGraphicsRef = useRef<Record<LayerId, any[]>>({} as any);
  /** Fetched GeoJSON per layer id (for dynamic `fetchData` layers). */
  const fetchedDataRef = useRef<Partial<Record<LayerId, any>>>({});
  /** Vector-tiled layers (for large GeoJSON files). */
  const tileLayersRef = useRef<Partial<Record<LayerId, VectorTileLayer>>>({});
  /** Native ArcGIS FeatureLayers (for hosted FeatureServer layers). */
  const serviceLayersRef = useRef<Partial<Record<LayerId, any>>>({});
  /** Native ArcGIS WMSLayers (for WMS services, e.g. DWD wind). */
  const wmsLayersRef = useRef<Partial<Record<LayerId, any>>>({});
  /** Live-location graphic (blue dot + accuracy circle). */
  const locationGraphicRef = useRef<any>(null);
  /** Accuracy-circle graphic for the live location. */
  const locationAccuracyRef = useRef<any>(null);
  /** Watch handle for the live geolocation watch. */
  const locationWatchRef = useRef<number | null>(null);
  /** The route geometry we last zoomed to (to avoid re-zooming on re-render). */
  const lastZoomedRouteRef = useRef<LineString | null>(null);
  /** Handle for the route "draw-in" animation frame. */
  const routeAnimFrameRef = useRef<number | null>(null);
  /** The route geometry we last animated (so marker re-renders don't re-draw). */
  const lastRouteAnimRef = useRef<LineString | null>(null);

  /** Cancel any in-flight route draw animation. */
  const cancelRouteAnim = () => {
    if (routeAnimFrameRef.current != null) {
      cancelAnimationFrame(routeAnimFrameRef.current);
      routeAnimFrameRef.current = null;
    }
  };

  /**
   * Animate the selected route "drawing" in from the start point to the
   * destination (Google Maps-style), by progressively revealing the polyline
   * over ~0.6–1.6 s. Falls back to showing the full route instantly when the
   * user prefers reduced motion.
   */
  const animateRouteIn = (fullPolyline: any) => {
    const graphic = selectedGraphicRef.current;
    if (!graphic) return;

    const paths: [number, number][] = fullPolyline.paths[0] as [number, number][];
    if (paths.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      graphic.geometry = fullPolyline;
      return;
    }

    // Show only the starting point immediately (no one-frame full-route flash),
    // then the animation reveals the path from here to the destination.
    graphic.geometry = new Polyline({
      paths: [[paths[0], paths[0]]],
      spatialReference: fullPolyline.spatialReference,
    });

    // Cumulative length of the route in approximate metres (for smooth easing).
    const cum: number[] = [0];
    let total = 0;
    for (let i = 1; i < paths.length; i++) {
      const [x1, y1] = paths[i - 1];
      const [x2, y2] = paths[i];
      const dx = (x2 - x1) * 111320 * Math.cos((y1 * Math.PI) / 180);
      const dy = (y2 - y1) * 111320;
      total += Math.hypot(dx, dy);
      cum.push(total);
    }

    const duration = Math.min(1600, Math.max(600, total * 0.05));
    const start = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3); // ease-out cubic
      const target = eased * total;

      const revealed: [number, number][] = [];
      for (let i = 0; i < paths.length; i++) {
        if (cum[i] <= target) {
          revealed.push(paths[i]);
        } else if (i > 0) {
          const segLen = cum[i] - cum[i - 1];
          const f = segLen > 0 ? (target - cum[i - 1]) / segLen : 0;
          revealed.push([
            paths[i - 1][0] + (paths[i][0] - paths[i - 1][0]) * f,
            paths[i - 1][1] + (paths[i][1] - paths[i - 1][1]) * f,
          ]);
          break;
        }
      }

      if (revealed.length >= 2) {
        graphic.geometry = new Polyline({
          paths: [revealed],
          spatialReference: fullPolyline.spatialReference,
        });
      }
      if (t < 1) {
        routeAnimFrameRef.current = requestAnimationFrame(step);
      } else {
        graphic.geometry = fullPolyline;
        routeAnimFrameRef.current = null;
      }
    };

    routeAnimFrameRef.current = requestAnimationFrame(step);
  };

  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  /** Whether live user-location tracking is active. */
  const [liveLocation, setLiveLocation] = useState(false);

  /* ---------------------------------------------------------------- */
  /* Create the MapView once (on mount)                                 */
  /* ---------------------------------------------------------------- */
  useEffect(() => {
    let cancelled = false;
    const container = containerRef.current;
    if (!container) return;

    (async () => {
      try {
        const selected = BASEMAPS.find((b) => b.id === DEFAULT_BASEMAP_ID) ?? BASEMAPS[0];
        const arcgisBasemap = buildBasemap(selected);
        const map = new Map({ basemap: arcgisBasemap });

        // Study-area extent in WGS84. The view is constrained to this box so
        // users cannot pan or zoom out beyond the project's study area.
        const [xmin, ymin, xmax, ymax] = STUDY_AREA.bbox;
        const studyExtent = new Extent({
          xmin,
          ymin,
          xmax,
          ymax,
          spatialReference: { wkid: 4326 },
        });

        const view = new MapView({
          container,
          map,
          center: [INITIAL_VIEW.center[0], INITIAL_VIEW.center[1]],
          zoom: INITIAL_VIEW.zoom,
          constraints: {
            geometry: studyExtent,
            snapToZoom: true,
          },
        });
        viewRef.current = view;

        // Wait for the view to be ready, but don't block on basemap load.
        // The basemap tiles load asynchronously in the background; a slow or
        // failing tile service shouldn't block the rest of the map UI.
        await Promise.race([
          view.when(),
          new Promise<void>((resolve) => setTimeout(resolve, 5000)),
        ]);
        if (!cancelled) {
          // Lock the zoom-out limit to the scale at which the whole study
          // extent fits the viewport, so users cannot zoom out beyond it.
          try {
            // Convert the WGS84 study extent to the view's spatial reference
            // (Web Mercator) so the width ratio is in the same units.
            const mercatorExtent = geographicToWebMercator(studyExtent) as Extent;
            const extentWidth = mercatorExtent.width;
            const viewWidth = view.extent?.width ?? extentWidth;
            const minScale = view.scale * (extentWidth / viewWidth);
            view.constraints.minScale = minScale;
          } catch {
            // If the scale can't be computed, the geometry constraint alone
            // still keeps the view within the study area.
          }
          setMapReady(true);
        }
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
        for (const layer of Object.values(wmsLayersRef.current)) {
          if (layer) map.remove(layer);
        }
      }
      serviceLayersRef.current = {};
      wmsLayersRef.current = {};
      const view = viewRef.current;
      if (view) {
        view.destroy?.();
        viewRef.current = null;
      }
    };
  }, []);

  /* ---------------------------------------------------------------- */
  /* Basemap switching                                                  */
  /* ---------------------------------------------------------------- */
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !mapReady) return;

    const option = BASEMAPS.find((b) => b.id === basemap) ?? BASEMAPS[0];
    const nextBasemap = buildBasemap(option);
    view.map.basemap = nextBasemap;
  }, [viewRef, mapReady, basemap]);

  /* Cancel any route draw-in animation on unmount. */
  useEffect(() => {
    return () => cancelRouteAnim();
  }, []);

  /* Stop live-location tracking on unmount. */
  useEffect(() => {
    return () => {
      if (locationWatchRef.current != null) {
        navigator.geolocation.clearWatch(locationWatchRef.current);
        locationWatchRef.current = null;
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
    if (selectedRouteGeometry) {
      const fullPolyline = lineToPolyline(selectedRouteGeometry);
      if (!selectedGraphicRef.current) {
        selectedGraphicRef.current = new Graphic({
          geometry: fullPolyline,
          symbol: {
            type: "simple-line",
            color: "#2a7d4f",
            width: 5,
            cap: "round",
            join: "round",
          } as any,
        });
        view.graphics.add(selectedGraphicRef.current);
      }

      // A new route arrives → animate it drawing in from start to destination.
      if (selectedRouteGeometry !== lastRouteAnimRef.current) {
        lastRouteAnimRef.current = selectedRouteGeometry;
        cancelRouteAnim();
        animateRouteIn(fullPolyline);
      } else {
        // Same route (e.g. marker re-render) — keep it fully drawn.
        selectedGraphicRef.current.geometry = fullPolyline;
      }
    } else if (selectedGraphicRef.current) {
      cancelRouteAnim();
      lastRouteAnimRef.current = null;
      view.graphics.remove(selectedGraphicRef.current);
      selectedGraphicRef.current = null;
    }

    // Origin marker (green).
    if (originPosition) {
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
    } else if (originMarkerRef.current) {
      view.graphics.remove(originMarkerRef.current);
      originMarkerRef.current = null;
    }

    // Destination marker (dark).
    if (destinationPosition) {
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
    } else if (destMarkerRef.current) {
      view.graphics.remove(destMarkerRef.current);
      destMarkerRef.current = null;
    }
  }, [
    mapReady,
    selectedRouteGeometry,
    originPosition,
    destinationPosition,
  ]);

  /* ---------------------------------------------------------------- */
  /* Zoom to the route when it appears                                  */
  /* ---------------------------------------------------------------- */
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !mapReady) return;

    // Only zoom when a route is present and it differs from the one we
    // already zoomed to (so re-renders / marker updates don't re-zoom).
    if (!selectedRouteGeometry) {
      lastZoomedRouteRef.current = null;
      return;
    }
    if (lastZoomedRouteRef.current === selectedRouteGeometry) return;

    const extent = routeToExtent(
      selectedRouteGeometry,
      originPosition,
      destinationPosition,
    );
    if (!extent) return;

    lastZoomedRouteRef.current = selectedRouteGeometry;
    view.goTo(extent);
  }, [mapReady, selectedRouteGeometry, originPosition, destinationPosition]);

  /* ---------------------------------------------------------------- */
  /* Data layers (toggle visibility)                                    */
  /*                                                                    */
  /* Rendering strategies:                                               */
  /*  - `service` layers: hosted FeatureServer → native FeatureLayer.    */
  /*  - `wms` layers: WMS service (e.g. DWD wind) → native WMSLayer.     */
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
            geometryType: layer.geometryType ?? "polyline",
          });
          map.add(fl);
          serviceLayersRef.current[layer.id] = fl;
          // Apply the app's symbol once the layer's fields have loaded.
          const style = LAYER_STYLE[layer.id];
          const symbol =
            style?.line ?? style?.fill ?? style?.marker;
          if (symbol) {
            fl.when(() => {
              fl.renderer = { type: "simple", symbol } as any;
            });
          }
        } else {
          existing.visible = visible;
        }
      } else if (layer.wms) {
        // WMS service (e.g. DWD GeoServer wind barbs) → native WMSLayer.
        const map = view.map;
        const existing = wmsLayersRef.current[layer.id];
        if (!existing) {
          if (!visible) continue;
          const wms = new WMSLayer({
            url: layer.wms.url,
            title: layer.label,
            version: layer.wms.version ?? "1.3.0",
            sublayers: [{ name: layer.wms.sublayer }],
            customLayerParameters: layer.wms.style
              ? { styles: layer.wms.style }
              : undefined,
            imageTransparency: true,
          });
          map.add(wms);
          wmsLayersRef.current[layer.id] = wms;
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
      } else if (layer.fetchData) {
        // Dynamic layer → fetch GeoJSON once, then render as graphics.
        const existing = layerGraphicsRef.current[layer.id];
        if (visible) {
          if (!existing || existing.length === 0) {
            const controller = new AbortController();
            layer
              .fetchData(controller.signal)
              .then((fc) => {
                fetchedDataRef.current[layer.id] = fc;
                const graphics = (fc as any).features
                  .map((f: any) => featureToGraphic(f, layer.id))
                  .filter(Boolean) as any[];
                if (graphics.length) {
                  view.graphics.addMany(graphics);
                  layerGraphicsRef.current[layer.id] = graphics;
                }
              })
              .catch((err) => {
                if (err instanceof DOMException && err.name === "AbortError") return;
                console.warn(`[map] Failed to load layer ${layer.id}`, err);
              });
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

  /**
   * Toggle live user-location tracking. When enabled, the browser's
   * geolocation watch streams position updates and the map follows the user
   * (Google Maps-style blue dot + accuracy circle). Clicking again stops the
   * watch and removes the marker.
   */
  const handleToggleLiveLocation = () => {
    const view = viewRef.current;
    if (!view) return;

    if (liveLocation) {
      // Turn off.
      if (locationWatchRef.current != null) {
        navigator.geolocation.clearWatch(locationWatchRef.current);
        locationWatchRef.current = null;
      }
      if (locationGraphicRef.current) {
        view.graphics.remove(locationGraphicRef.current);
        locationGraphicRef.current = null;
      }
      if (locationAccuracyRef.current) {
        view.graphics.remove(locationAccuracyRef.current);
        locationAccuracyRef.current = null;
      }
      setLiveLocation(false);
      return;
    }

    if (!("geolocation" in navigator)) {
      console.warn("[map] Geolocation is not supported by this browser.");
      return;
    }

    // Turn on: start watching the user's position.
    setLiveLocation(true);
    locationWatchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { longitude, latitude, accuracy } = pos.coords;
        const point = new Point({
          x: longitude,
          y: latitude,
          spatialReference: { wkid: 4326 },
        });

        // Create (or update) the blue dot + accuracy circle graphic.
        if (!locationGraphicRef.current) {
          locationGraphicRef.current = new Graphic({
            geometry: point,
            symbol: {
              type: "simple-marker",
              style: "circle",
              size: 14,
              color: "#2563eb",
              outline: { color: "#ffffff", width: 3 },
            } as any,
          });
          view.graphics.add(locationGraphicRef.current);
        } else {
          locationGraphicRef.current.geometry = point;
        }

        // Accuracy circle (radius in metres).
        if (locationAccuracyRef.current) {
          locationAccuracyRef.current.geometry = new Circle({
            center: [longitude, latitude],
            radius: accuracy,
            radiusUnit: "meters",
          });
        } else {
          locationAccuracyRef.current = new Graphic({
            geometry: new Circle({
              center: [longitude, latitude],
              radius: accuracy,
              radiusUnit: "meters",
            }),
            symbol: {
              type: "simple-fill",
              color: [37, 99, 235, 0.15],
              outline: { color: [37, 99, 235, 0.5], width: 1 },
            } as any,
          });
          view.graphics.add(locationAccuracyRef.current);
        }

        // Follow the user.
        view.goTo({ center: point, zoom: Math.max(view.zoom ?? 15, 15) });
      },
      (err) => {
        console.warn("[map] Geolocation error:", err.message);
        // Stop tracking on a hard error (e.g. permission denied).
        if (locationWatchRef.current != null) {
          navigator.geolocation.clearWatch(locationWatchRef.current);
          locationWatchRef.current = null;
        }
        if (locationGraphicRef.current) {
          view.graphics.remove(locationGraphicRef.current);
          locationGraphicRef.current = null;
        }
        if (locationAccuracyRef.current) {
          view.graphics.remove(locationAccuracyRef.current);
          locationAccuracyRef.current = null;
        }
        setLiveLocation(false);
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    );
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

      {/* Layers control (top-left, collapsible) */}
      <div className="absolute left-3 top-3 z-10">
        <LayerControl visibility={layerVisibility} onToggle={onToggleLayer} />
      </div>

      {/* Basemap toggle (top-right) */}
      <div className="absolute right-3 top-3 z-10">
        <BasemapToggle
          basemap={basemap}
          onToggle={() => {
            const order: BasemapId[] = ["osm", "satellite"];
            const i = order.indexOf(basemap);
            onBasemapChange(order[(i + 1) % order.length]);
          }}
        />
      </div>

      {/* View controls (top-right, below the basemap toggle) */}
      <div className="absolute right-3 top-16 z-10 flex flex-col gap-1.5">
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
          onClick={handleToggleLiveLocation}
          aria-label={liveLocation ? "Turn off live location" : "Show live location"}
          title={liveLocation ? "Turn off live location" : "Show live location"}
          aria-pressed={liveLocation}
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-lg border shadow-panel transition-colors",
            liveLocation
              ? "border-brand-600 bg-brand-600 text-white hover:bg-brand-700"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
          )}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
            <circle cx="12" cy="12" r="3" fill="currentColor" />
            <path
              d="M12 2v3M12 19v3M2 12h3M19 12h3"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx="12" cy="12" r="7" stroke="currentColor" strokeWidth="2" />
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

      {/* Route computing overlay (transparent, no text — a route being traced) */}
      {routeLoading && mapReady && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div
            role="status"
            aria-live="polite"
            aria-label="Computing route"
            className="pointer-events-auto"
          >
            <svg
              width="80"
              height="80"
              viewBox="0 0 80 80"
              className="overflow-visible drop-shadow-md"
              aria-hidden
            >
              {/* Soft backing ring so the loader reads on light and dark basemaps */}
              <circle cx="40" cy="40" r="33" fill="rgba(255,255,255,0.55)" />
              <circle cx="40" cy="40" r="32" fill="none" stroke="#ffffff" strokeWidth="5" />

              {/* Rotating dashed route arc */}
              <circle
                cx="40"
                cy="40"
                r="32"
                fill="none"
                stroke="#2a7d4f"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray="24 28"
                className="wis-route-ring"
              />

              {/* Route path being traced */}
              <path
                id="wis-route-path"
                d="M21 50 C 30 38, 35 55, 47 45 S 59 32, 58 23"
                fill="none"
                stroke="#3a9b64"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray="7 8"
                opacity="0.55"
              />

              {/* Dot travelling along the route */}
              <circle r="5" fill="#1f5137">
                <animateMotion dur="1.6s" repeatCount="indefinite" calcMode="linear">
                  <mpath href="#wis-route-path" />
                </animateMotion>
              </circle>
            </svg>
          </div>
        </div>
      )}
    </div>
  );
}
