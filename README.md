# KlimaWeg Münster — WeatherWise Cycling

**Climate-adaptive bicycle routing for Münster: choose your weather, compare your routes, ride smarter.**

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![ArcGIS](https://img.shields.io/badge/ArcGIS_Maps_SDK-5-2C7AC3?logo=esri&logoColor=white)
![BRouter](https://img.shields.io/badge/Routing-BRouter_(OSM)-4CAF50)
![Status](https://img.shields.io/badge/status-research_prototype-orange)

A weather-adaptive bicycle route-planning WebGIS for central Münster, North Rhine-Westphalia, Germany — developed for the MSc Geoinformatics course *Geoinformation in Society* at the University of Münster.

Most routing apps optimise for one thing: speed. KlimaWeg asks a different question — **which route is best for today's weather?** On a hot summer day that may be the shaded route under tree canopy; on a windy or wet day, the route sheltered by buildings with better grip and lower slip/flood risk.

## Highlights

- **Scenario-based routing** — compare fastest, cool (shade-seeking), grip (wet-weather) and flood-aware route alternatives side by side
- **Real routing, real data** — route geometries and distances computed in real time by the **BRouter** engine on OpenStreetMap data; OSM bicycle network (2,769 features), NDVI-derived tree canopy (826 features) and ~54k building footprints served as GeoJSON layers
- **Modern WebGIS stack** — React 19 + TypeScript, Vite, Tailwind CSS, ArcGIS Maps SDK for JavaScript
- **Graceful fallback** — if the local BRouter server is offline, the app shows illustrative sample routes with a clear notice instead of failing

## Project status

Research prototype in active development. Routing is live; environmental indicators (shade, surface, hazard) are currently illustrative placeholders, with a geospatial analysis backend planned — see the open issues for the roadmap (cool/wind/slip-risk route models, DWD weather-alert integration, route-comparison dashboard, user testing).

---

## Quick start

### 1. Start the BRouter routing server

The app uses a locally-running BRouter standalone server to compute real routes from OSM data.

```bash
# Option A: npm script (recommended)
npm run brouter

# Option B: manual (Windows)
cd brouter-web-standalone.0.18.1/standalone
java -Xmx64M -Xms32M -DmaxRunningTime=300 -Djava.net.preferIPv4Stack=true ^
  -cp ../brouter.jar btools.server.RouteServer ^
  ../segments4 ../profiles2 ../customprofiles 17777 1 127.0.0.1
```

The server listens on `http://127.0.0.1:17777`. Leave this terminal open while using the app.

> **First request** may take a few seconds — BRouter loads the Münster OSM tile (182 MB) into memory on demand.

### 2. Start the frontend

```bash
# Install dependencies (first time only)
npm install

# Start the dev server (http://localhost:5173)
npm run dev

# Production build
npm run build

# Preview the production build
npm run preview
```

> **Note (Windows):** If `npm` or `npx` fail due to PowerShell execution policies, use `npm.cmd` / `npx.cmd` instead, or run from a CMD prompt.

### How the BRouter integration works

The Vite dev server includes a custom proxy plugin (`vite.brouter.ts`) that forwards `/brouter` requests to the BRouter server. This avoids CORS issues and handles BRouter's non-standard HTTP response format (LF-only headers). The browser only ever makes same-origin requests to `/brouter`.

If the BRouter server is not running, the app falls back to illustrative sample routes and shows a notice in the route results panel.

---

## Technology stack

| Layer | Technology |
|---|---|
| Framework | React 19 + TypeScript |
| Build tool | Vite 8 |
| Styling | Tailwind CSS 4 (via `@tailwindcss/vite`) |
| Icons | Lucide React |
| Mapping | ArcGIS Maps SDK for JavaScript v5 (`@arcgis/core`) |
| Routing | BRouter 1.6.3 (standalone, Java 17) |
| Utility | clsx + tailwind-merge |
| Vector tiling | geojson-vt (for large GeoJSON layers) |

---

## Folder structure

```
KlimaWeg/
├── index.html                  # HTML entry point
├── vite.config.ts              # Vite + React + Tailwind + BRouter proxy config
├── vite.brouter.ts             # Vite plugin: raw-socket proxy for BRouter (bypasses HTTP parser)
├── tsconfig.json               # TypeScript config
├── env.d.ts                    # Vite env var type declarations
├── .env / .env.example         # VITE_MAP_STYLE, VITE_BROUTER_URL, VITE_OPENWEATHER_API_KEY
├── brouter-web-standalone.0.18.1/  # BRouter routing engine (Java, OSM segments4)
├── public/
│   ├── robots.txt
│   └── data/                   # Real GeoJSON data layers (served statically by Vite)
│       ├── bikes-trimmed.geojson            # OSM bicycle network (2,769 features)
│       ├── trees.geojson                    # NDVI tree canopy (826 features)
│       └── buildings_along_munster_roads.geojson  # ALB/ADNW buildings (~54k features)
│
├── src/
│   ├── main.tsx                # React entry point
│   ├── App.tsx                 # Root component: responsive layout (sidebar + map / mobile bottom sheet)
│   ├── index.css               # Tailwind import, design tokens, base styles
│   │
│   ├── config/
│   │   └── map.ts              # Study area bbox, initial view, basemap URL, app metadata
│   │
│   ├── types/
│   │   └── index.ts            # TypeScript interfaces (Route, Place, Scenario, LayerId, etc.)
│   │
│   ├── data/
│   │   ├── weatherScenarios.ts # 4 scenario definitions (fastest, cool, grip, flood)
│   │   ├── sampleLayers.ts     # Placeholder GeoJSON (rainfall, temperature) for map layers
│   │   ├── sampleData.ts       # Layer catalogue: real data (bikes, trees, buildings) + placeholders
│   │   └── sampleRoutes.ts     # Mock places + route comparison builder
│   │
│   ├── hooks/
│   │   └── useApp.ts           # Central app state (origin, dest, scenario, routes, layers, reset)
│   │
│   ├── lib/
│   │   ├── utils.ts            # cn() class merger
│   │   ├── format.ts           # Format helpers (distance, minutes, delta, percent, score)
│   │   ├── brouter.ts          # BRouter HTTP API client (fetch routes from BRouter server)
│   │   ├── geocode.ts          # OSM Nominatim geocoding (forward + reverse, Münster-biased)
│   │   └── vectorTileLayer.ts  # Vector-tiled GeoJSON renderer (geojson-vt) for large layers
│   │
│   └── components/
│       ├── layout/
│       │   ├── AppHeader.tsx           # Logo, name, location, about action
│       │   ├── AboutDialog.tsx         # Accessible about dialog
│       │   └── BottomSheet.tsx         # Mobile collapsible bottom sheet
│       │
│       ├── route-planner/
│       │   ├── RoutePlanner.tsx        # Composite: inputs + time + scenarios + results + explanation
│       │   ├── RoutePlanningPanel.tsx  # Origin/destination inputs + swap
│       │   ├── LocationInput.tsx       # Single location input with live Nominatim geocoding
│       │   ├── DepartureTimeSelector.tsx
│       │   └── WeatherScenarioSelector.tsx  # 2×2 scenario card grid
│       │
│       ├── route-results/
│       │   ├── RouteResults.tsx        # Two route cards (radiogroup)
│       │   ├── RouteCard.tsx           # Single route card with indicators + detour badge
│       │   └── RouteExplanation.tsx    # "Why this route?" section
│       │
│       ├── map/
│       │   ├── WeatherWiseMap.tsx      # ArcGIS MapView: basemap, routes, markers, layers, controls
│       │   ├── LayerControl.tsx        # Layer toggle panel (floating on desktop, expandable on mobile)
│       │   └── MapLegend.tsx           # Small legend explaining route styling
│       │
│       └── ui/
│           ├── Button.tsx              # shadcn-style button
│           ├── Card.tsx                # Card + CardHeader + CardTitle
│           ├── Toggle.tsx              # Accessible switch
│           └── Chip.tsx                # Small labelled pill
```

---

## What uses mock data

| What | Where | Status |
|---|---|---|
| Route geometries & distances | `src/lib/brouter.ts` → BRouter API | **Real** — computed by BRouter from OSM segments4 |
| Route travel times | `src/lib/brouter.ts` → `estimateTravelTime()` | Estimated from distance × profile speed (BRouter doesn't return time) |
| Place search (origin/destination) | `src/lib/geocode.ts` → Nominatim API | **Real** — OSM Nominatim geocoding, biased to Münster |
| "Use my location" | `RoutePlanner.tsx` → `handleUseMyLocation` | **Real** — browser geolocation + Nominatim reverse geocoding |
| Live current weather | `src/lib/weather.ts` → DWD OpenData (station 10315, via Vite `/dwd` proxy) | **Real** — live temp/condition/wind/humidity for Münster + suggested scenario |
| Environmental indicators (shade %, surface score, hazard exposure) | `src/data/sampleRoutes.ts` / `useApp.ts` | Illustrative placeholders — pending geospatial analysis backend |
| Route explanations ("Why this route?") | `useApp.ts` → `brouterToRoute()` | Generic per scenario (no per-route analysis) |
| Map layers — Bicycle network | `public/data/bikes-trimmed.geojson` (OSM) | **Real** — 2,769 bike-relevant road segments |
| Map layers — Tree canopy | `public/data/trees.geojson` (NDVI) | **Real** — 826 vegetation patches |
| Map layers — Buildings | `public/data/buildings_along_munster_roads.geojson` (ALB/ADNW) | **Real** — ~54k footprints, rendered via vector tiling (geojson-vt) |
| Map layers — Rainfall / Temperature | `src/data/sampleLayers.ts` | Placeholder — pending geospatial analysis backend |
| Departure time | `DepartureTimeSelector.tsx` | Captured in state but not used by routing |

### BRouter scenario → profile mapping

| WeatherWise scenario | BRouter profile | Rationale |
|---|---|---|
| `fastest` | `fastbike` | Fast bicycle routing (prefers smooth, suitable surfaces) |
| `cool` | `trekking` | Slower, more scenic / shaded paths |
| `grip` | `fastbike` | Prefers smooth, suitable surfaces |
| `flood` | `safety` | Avoids hazardous / exposed sections |

> **Note:** `fastest` uses the bicycle-specific `fastbike` profile.

---

## Where the Python backend connects

The data layer is designed so a future Python API (OSMnx / GeoPandas / Shapely / NetworkX / Rasterio / pvlib) can extend or replace the BRouter integration without UI changes.

**1. Route comparison** — `src/lib/brouter.ts` handles the current BRouter integration. A future Python API could add weather-aware re-routing on top of BRouter base routes:

```ts
// Future: extend with Python API for weather-aware routing
// POST /api/routes  { origin, destination, scenario, departureTime, brouterRoute }
// → RouteComparison { fastest: Route, weatherAdapted: Route }
//   where weatherAdapted applies shade/surface/hazard adjustments
```

**2. Route model** — `src/types/index.ts` → `Route` already supports everything the backend needs:
- `id`, `name`, `kind` (standard / weather-adapted)
- `geometry` (GeoJSON LineString)
- `distanceM`, `travelTimeMin`
- `indicators` (shadedPercentage, surfaceScore, hazardExposure)
- `explanation` (per-scenario title + bullets)
- `scenarioId`

**3. Map layers** — `src/data/sampleData.ts` → `MAP_LAYERS` is a `MapLayer[]` where each layer carries either inline `data` (small GeoJSON, rendered as individual ArcGIS graphics) or a `url` (large GeoJSON, rendered via vector tiling with `geojson-vt`). Real data: bicycle network (OSM, 2.8k features), tree canopy (NDVI, 826 features), buildings (ALB/ADNW, 54k features). Placeholder: rainfall, temperature — to be served by a future backend.

**4. Places** — `src/lib/geocode.ts` uses OSM Nominatim for live place search (forward + reverse geocoding), biased to Münster. `SAMPLE_PLACES` in `src/data/sampleRoutes.ts` provides default origin/destination on first load.

**5. Departure time** — `state.departureTime` in `useApp.ts` is already captured and can be passed to the backend for time-dependent routing.

---

## Remaining limitations

1. **No weather-aware re-routing** — BRouter computes base routes; shade/surface/hazard adjustments are not yet applied. The "weather-adapted" route currently uses a different BRouter profile (e.g., `trekking`) but no actual environmental data is considered.
2. **Live weather is DWD, not OpenWeather** — The app now shows live current conditions from the DWD (Deutscher Wetterdienst) OpenData portal (hourly observations for station 10315, Münster/Osnabrück), fetched through a Vite `/dwd` proxy because DWD does not send CORS headers. The previous OpenWeather implementation is kept commented out in `src/lib/weather.ts` for comparison. The weather scenarios remain user-selected what-if conditions rather than being auto-applied from live conditions.
3. **Nominatim rate limit** — Place search uses OSM Nominatim (free, ≤ 1 req/s). Heavy use may be throttled. Results are biased to Münster via viewbox + query suffix.
4. **Rainfall / Temperature layers** — Placeholder layers pending the geospatial analysis backend (DWD, WMO, etc.). Buildings, trees, and bicycle network use real data.
5. **No time-dependent routing** — Departure time is captured but not used by routing.
6. **Single route pair** — Only two routes (fastest + one weather-adapted) are shown per scenario. A future backend could return multiple alternatives.
7. **No 3D / shadow rendering** — pvlib-based solar shadow analysis is a future feature; the "shaded percentage" indicator is a static mock value.
8. **Same profile for "fastest" and "grip"** — The `fastbike` BRouter profile is used for both the "fastest" and "grip" scenarios, so they produce identical base routes (the scenario distinction is currently only in the explanation text). A dedicated `bike-fastest` profile could differentiate them.
9. **Estimated travel times** — BRouter returns distance but not travel time. The app estimates time using a fixed average speed per profile (15 km/h for most).
10. **Basemap** — Defaults to the standard OpenStreetMap raster basemap (token-free). The default can be overridden via `VITE_MAP_STYLE` (a web-tile URL template); see `.env` / `.env.example`.
11. **DWD data is proxied through Vite in development** — DWD OpenData does not send CORS headers, so the live weather card fetches `/dwd/...` through the Vite dev-server proxy (see `vite.config.ts`). This works in development but **for production the `/dwd` proxy must be recreated on the hosting server** (e.g., a reverse proxy or a small backend endpoint that forwards to `opendata.dwd.de`). The previous OpenWeather implementation used `VITE_OPENWEATHER_API_KEY`, which is exposed in the browser bundle and must also be moved to a backend proxy for production. Both are known TODOs for the production deployment.

---

## Accessibility

- Lighthouse accessibility score: **100/100**
- Semantic HTML with ARIA roles (`radiogroup`, `radio`, `switch`, `dialog`, `listbox`)
- Keyboard navigation throughout (Tab, Enter, Space, Escape)
- Visible focus states (custom `:focus-visible` ring)
- Touch targets ≥ 44px
- No reliance on colour alone (routes distinguished by solid vs dashed)
- `prefers-reduced-motion` respected
- Safe-area insets for mobile bottom sheet
