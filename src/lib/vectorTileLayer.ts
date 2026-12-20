import type { FeatureCollection } from "geojson";
import geojsonvt from "geojson-vt";

/**
 * Vector-tiled GeoJSON renderer for large data layers.
 *
 * Instead of creating one ArcGIS Graphic per feature (which becomes
 * sluggish with tens of thousands of features, e.g. the ~54k building
 * footprints), the data is indexed once with `geojson-vt` and rendered as
 * tile-sized batched Polyline/Polygon graphics. Only tiles that intersect
 * the current viewport are drawn; they are re-fetched as the user pans or
 * zooms — the same approach used by MapLibre / Kepler.gl.
 *
 * Each layer keeps one batched graphic per tile per geometry kind plus a
 * per-tile cache, so toggling on/off is instant.
 */

export interface TileStyle {
  /** Fill symbol for polygon features. Omitted → polygons not drawn. */
  fill?: any;
  /** Line symbol for line features. Omitted → lines not drawn. */
  line?: any;
  /** Marker symbol for point features. Omitted → points not drawn. */
  marker?: any;
  /**
   * Optional per-feature marker colour (e.g. for value-based colour ramps).
   * Receives the feature's properties and returns a CSS colour string.
   * When set, it overrides `marker.color` for point features.
   */
  markerColor?: (properties: any) => string;
}

interface TileEntry {
  key: string;
  graphics: any[];
}

/** ArcGIS classes needed to build graphics. Passed in to avoid a dynamic import. */
export interface ArcgisClasses {
  Polyline: any;
  Polygon: any;
  Graphic: any;
}

const EXTENT = 4096;
const MAX_ZOOM = 18;

/** Half the world's width in Web Mercator meters (EPSG:3857). */
const WM_HALF = 20037508.34;

/**
 * Convert a Web Mercator X (meters) to WGS84 longitude (degrees).
 * The ArcGIS view renders in Web Mercator (EPSG:3857), so `view.extent`
 * is in meters. Our tile math expects lon/lat in degrees.
 */
function wmXToLon(x: number): number {
  return (x / WM_HALF) * 180;
}

/**
 * Convert a Web Mercator Y (meters) to WGS84 latitude (degrees).
 * Inverse of the Web Mercator y = R * ln(tan(pi/4 + phi/2)).
 */
function wmYToLat(y: number): number {
  return (Math.atan(Math.sinh((y / WM_HALF) * Math.PI)) * 180) / Math.PI;
}

function lonToTileX(lon: number, zoom: number): number {
  const n = Math.pow(2, zoom);
  return ((lon + 180) / 360) * n;
}

function latToTileY(lat: number, zoom: number): number {
  const n = Math.pow(2, zoom);
  const rad = (lat * Math.PI) / 180;
  return (
    (1 -
      Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) *
    (n / 2)
  );
}

function tileXToLon(x: number, tx: number, zoom: number): number {
  const n = Math.pow(2, zoom);
  return ((tx + x / EXTENT) / n) * 360 - 180;
}

function tileYToLat(y: number, ty: number, zoom: number): number {
  const n = Math.pow(2, zoom);
  const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * (ty + y / EXTENT)) / n)));
  return (latRad * 180) / Math.PI;
}

/**
 * A single vector-tiled layer bound to a MapView.
 *
 * Lifecycle:
 *  1. `await init()` — fetches the GeoJSON and builds the geojson-vt index.
 *  2. `setVisible(bool)` — show/hide the layer.
 *  3. `refresh()` — call on view ready, on pan/zoom end, and after init.
 *  4. `destroy()` — remove all graphics.
 */
export class VectorTileLayer {
  private index: any = null;
  private entries = new Map<string, TileEntry>();
  private visible = true;
  private destroyed = false;
  private fetchController: AbortController | null = null;

  constructor(
    private view: any,
    private url: string,
    private style: TileStyle,
    private classes: ArcgisClasses,
  ) {}

  /** Fetch the GeoJSON (once) and build the index. */
  async init(): Promise<void> {
    if (this.index) return;
    this.fetchController = new AbortController();
    const res = await fetch(this.url, { signal: this.fetchController.signal });
    if (!res.ok) throw new Error(`Failed to load ${this.url} (${res.status})`);
    const data = (await res.json()) as FeatureCollection;
    this.fetchController = null;
    this.index = new (geojsonvt as any)(data, {
      maxZoom: MAX_ZOOM,
      extent: EXTENT,
      buffer: 64,
      tolerance: 0.25,
    });
    if (this.visible) this.refresh();
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    if (visible) {
      this.refresh();
    } else {
      this.clearAll();
    }
  }

  /** Re-render all visible tiles. Call after view ready, pan, or zoom. */
  refresh(): void {
    if (!this.visible || !this.index || this.destroyed) return;
    // ArcGIS MapView exposes the visible extent as `view.extent`, but it is
    // in the view's spatial reference (Web Mercator for web maps) — i.e.
    // meters, not WGS84 degrees. Convert it to lon/lat for the tile math.
    const wm = this.view.extent;
    const zoom = this.view.zoom;
    if (!wm || typeof zoom !== "number" || zoom < 0) return;

    const bounds = {
      xmin: wmXToLon(wm.xmin),
      xmax: wmXToLon(wm.xmax),
      ymin: wmYToLat(wm.ymin),
      ymax: wmYToLat(wm.ymax),
    };

    const z = Math.min(MAX_ZOOM, Math.max(0, Math.floor(zoom)));
    const n = Math.pow(2, z);
    const xmin = lonToTileX(bounds.xmin, z);
    const xmax = lonToTileX(bounds.xmax, z);
    // y axis is inverted (tile 0 is at the top / north)
    const ymin = latToTileY(bounds.ymax, z);
    const ymax = latToTileY(bounds.ymin, z);

    const visibleKeys = new Set<string>();
    const x0 = Math.max(0, Math.floor(xmin));
    const x1 = Math.min(n - 1, Math.ceil(xmax));
    const y0 = Math.max(0, Math.floor(ymin));
    const y1 = Math.min(n - 1, Math.ceil(ymax));

    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        const key = `${z}:${x}:${y}`;
        visibleKeys.add(key);
        if (!this.entries.has(key)) {
          this.addTile(z, x, y, key);
        }
      }
    }

    // Remove entries that are no longer visible.
    for (const [key, entry] of Array.from(this.entries)) {
      if (!visibleKeys.has(key)) {
        this.removeTile(entry);
        this.entries.delete(key);
      }
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.fetchController?.abort();
    this.clearAll();
    this.entries.clear();
  }

  /* ---------------------------------------------------------------- */

  private addTile(z: number, x: number, y: number, key: string): void {
    // getTile returns a Tile object: { features: Feature[], x, y, z, ... }
    const tile = this.index.getTile(z, x, y);
    const features = tile?.features;
    if (!features || features.length === 0) {
      this.entries.set(key, { key, graphics: [] });
      return;
    }

    const { Polyline, Polygon, Graphic } = this.classes;

    // geojson-vt v5 tile feature types: 1=POINT, 2=LINE, 3=POLYGON.
    const linePaths: [number, number][][] = [];
    // One Polygon graphic per polygon feature (do not merge separate
    // polygons into a single Polygon, which would corrupt holes).
    const polygonGraphics: any[] = [];

    for (const f of features) {
      const geom: any[] = f.geometry;
      if (!geom) continue;

      if (f.type === 2) {
        // LINE: geom = [ring, ...], each ring = [[x, y], ...]
        for (const ring of geom) {
          const path: [number, number][] = [];
          for (const [lx, ly] of ring) {
            path.push([tileXToLon(lx, x, z), tileYToLat(ly, y, z)]);
          }
          if (path.length >= 2) linePaths.push(path);
        }
      } else if (f.type === 3) {
        // POLYGON: geom = [outerRing, hole1, ...], each ring = [[x, y], ...]
        const rings: [number, number][][] = [];
        for (const ring of geom) {
          const path: [number, number][] = [];
          for (const [lx, ly] of ring) {
            path.push([tileXToLon(lx, x, z), tileYToLat(ly, y, z)]);
          }
          if (path.length >= 3) rings.push(path);
        }
        if (rings.length > 0 && this.style.fill) {
          const polygon = new Polygon({
            rings,
            spatialReference: { wkid: 4326 },
          });
          polygonGraphics.push(new Graphic({ geometry: polygon, symbol: this.style.fill }));
        }
      }
    }

    const graphics: any[] = [];

    if (linePaths.length > 0 && this.style.line) {
      const polyline = new Polyline({
        paths: linePaths,
        spatialReference: { wkid: 4326 },
      });
      graphics.push(new Graphic({ geometry: polyline, symbol: this.style.line }));
    }

    graphics.push(...polygonGraphics);

    for (const g of graphics) this.view.graphics.add(g);
    this.entries.set(key, { key, graphics });
  }

  private removeTile(entry: TileEntry): void {
    if (entry.graphics.length) {
      this.view.graphics.removeMany(entry.graphics);
    }
  }

  private clearAll(): void {
    for (const entry of this.entries.values()) {
      if (entry.graphics.length) {
        this.view.graphics.removeMany(entry.graphics);
      }
    }
    this.entries.clear();
  }
}
