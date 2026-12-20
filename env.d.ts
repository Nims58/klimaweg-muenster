/// <reference types="vite/client" />

interface ImportMetaEnv {
  /**
   * Web-tile URL template for the basemap (with {z}, {x}, {y}).
   * Defaults to the standard OpenStreetMap raster basemap.
   */
  readonly VITE_MAP_STYLE?: string;
  /**
   * BRouter HTTP server URL for real bicycle routing.
   * Defaults to http://localhost:17777.
   */
  readonly VITE_BROUTER_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
