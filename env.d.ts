/// <reference types="vite/client" />

interface ImportMetaEnv {
  /**
   * Web-tile URL template for the basemap (with {level}, {row}, {col}).
   * Defaults to a public Esri street basemap.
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
