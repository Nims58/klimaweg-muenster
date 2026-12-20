import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { brouterProxy } from "./vite.brouter.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// https://vite.dev/config/
export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), brouterProxy()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "src"),
      },
    },
    envPrefix: ["VITE_"],
    server: {
      port: 5173,
      proxy: {
        // DWD OpenData does not send CORS headers, so the browser cannot fetch
        // it directly. Proxy /dwd requests to the DWD OpenData server.
        "/dwd": {
          target: "https://opendata.dwd.de",
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/dwd/, ""),
        },
      },
    },
  };
});
