# WeatherWise Cycling — Backend Integration & Real-Weather Plan

> Status: **Research / proposal** — to be read and approved before building.
> Date: 2026-12-01. This document is the source of truth for two things:
> 1. **Integrating `routing.py`** as the authoritative routing engine behind a thin FastAPI layer, replacing the current in-browser shade Dijkstra.
> 2. **Adding real-time weather / alerts** (DWD + OpenWeather) so the "weather scenario" is driven by live conditions instead of a user-selected what-if.

---

## 0. TL;DR

| Question | Answer |
|---|---|
| Can `routing.py` be used as-is? | **Yes, with 3 fixes** (missing `scipy`; real weather attrs not in the local GraphML; flood graph is empty because `flood_depth` is all 0 locally). |
| Does the routing logic match the frontend? | **Conceptually yes** — same edge-cost formula `t·(1+w·x)`. `routing.py` is *better* (A* + bisection over `w` + a time cap + a min-gain rule). The frontend's in-browser Dijkstra should become a **fallback**, not the primary path. |
| Is a real-time weather feature feasible? | **Yes, fully.** Both DWD (free, keyless, official) and OpenWeather (free tier, API key) are usable. DWD is the right primary source for Münster. |
| Frontend + backend work needed for weather | Moderate. Backend proxies/caches the weather API (keeps the key server-side, handles rate limits). Frontend gets a "Current conditions" badge + auto-suggested scenario + a live "Why is this scenario?" line. |

---

## 1. What `routing.py` provides (and where it fits)

### 1.1 The engine, summarised

- **Cost model:** `cost_e = travel_time_e · (1 + w · exposure_e)`.
- **Exposure `x_e` per scenario:**
  - `cool` → interpolated blend of `shade_10/13/16/19` at the departure hour (a **higher** shade value = *less* sun, so shade *lowers* exposure).
  - `flood` → `flood_depth / 0.10` (plus tunnels = max penalty); edges deeper than `0.10 m` are **removed** into a separate `G_flood` graph.
  - `ice` → `ice_index`.
- **Adaptive weight `w`** is found by **bisection** (`n_iter = 7`): the *largest* `w ≤ w_max` whose route still satisfies a **time cap**:
  ```
  T(adapted) ≤ max((1 + cap) · T_fastest, T_fastest + min_extra_s)
  ```
  This is the key design difference from the current frontend (which uses a *fixed* `w = 2.0` and no cap). It guarantees the adapted route is "as shade-seeking as possible **without** adding more than a bounded detour."
- **A\*** with an admissible heuristic (`straight-line / v_max`) instead of plain Dijkstra → faster on the 85k-edge graph.
- **Min-gain rule:** if the adapted route cuts exposure by < 10 %, it returns the fastest route (flag `fastest_already_suitable`).
- **Rich result:** per-route metrics (`sun_min`, `sun_share_pct`, `flood_segments`, `icy_length_m`), `comparison` (extra time, detour %, exposure-reduction %), and **flags** for edge cases.
- `to_gdf()` returns a GeoDataFrame → trivial to serialise to GeoJSON LineStrings for the map.
- `tradeoff_curve()` returns Pareto points for the evaluation chapter.

### 1.2 Why this is strictly better than the current frontend shade routing

| Aspect | Current frontend (`src/lib/shade.ts` + `coolRoute.ts`) | `routing.py` |
|---|---|---|
| Algorithm | Dijkstra, fixed `w=2.0` | A*, bisection over `w` with a time cap |
| Detour control | none (can get arbitrarily long) | bounded by `cap` + `min_extra_s` |
| Hour dependence | only `shade_16` | interpolates across 10/13/16/19 by departure hour |
| Flood / ice | not implemented | implemented (flood graph, ice index) |
| Edge-case handling | silent fallback | explicit `flags` (`no_flood_free_route`, `fastest_already_suitable`, …) |
| Metrics | avg shade only | sun-minutes, exposure %, flood segments, etc. |
| Runs in | browser (downloads 85k features, paged) | server (loads GraphML once, ~7 s, cached) |

**Decision to adopt:** make `routing.py` the **primary** routing engine (via a FastAPI endpoint) and keep the in-browser shade Dijkstra as a **degraded fallback** (when the backend is unreachable), exactly like the current BRouter → mock fallback pattern.

### 1.3 What `routing.py` needs to actually run (verified on this machine)

I loaded the local `public/data/muenster_bike.graphml` with the exact `edge_dtypes` from `routing.py`. Findings:

1. **`scipy` is not installed** → `ox.distance.nearest_nodes` (used by `nearest_node`) raises `ImportError`. **Fix:** `pip install scipy` (one line). `rtree` is *not* required for this code path.
2. **The local GraphML's weather attributes are placeholders**, not the real data:
   - `shade_10..19`, `shade_winter` → **all `0.5`**
   - `flood_depth` → **all `0.0`** (so `n_blocked = 0`; the flood graph is identical to the base graph)
   - `ice_index` → **all `0.0`**
   - `travel_time`, `length`, `geometry`, OSM tags → **real**.
3. **The real weather data lives on the hosted FeatureServer** (verified):
   - `shade_16` ranges 0.0–1.0 (mean 0.769), `flood_depth` up to 0.300 m, `ice_index` 0.25–0.885, plus `svf`, `dist_water`.

**Conclusion:** `routing.py` is a *library* — it is correct and complete, but it needs the **real-attribute graph** at runtime. The local GraphML must be (re)generated from the FeatureServer with the weather attributes populated. This is the one genuinely new data artifact to build (see §2.1).

### 1.4 `routing.py` → FastAPI layer (the missing part)

`routing.py` is a library, not a service. The thin API layer to add:

```
POST /api/route
  body: { origin: [lon, lat], destination: [lon, lat],
          scenario: "cool" | "flood" | "ice" | "fastest",
          hour?: number }        # decimal hour, defaults to current local hour
  → 200 {
      scenario, hour, w_used, flags[],
      fastest: { metrics, geometry: GeoJSON LineString },
      adapted: { metrics, geometry: GeoJSON LineString },
      comparison: { extra_time_min, detour_pct, extra_length_m, exposure_reduction_pct },
      source: "brouter" | "routing-engine"   # for the UI badge
    }
  → 503 { error: "engine_unavailable" }   # engine failed to load / no path
```

Plus:

```
GET /api/health        → { ok, engine_loaded, n_edges, n_nodes, v_max, n_blocked }
GET /api/scenarios     → list of { id, title, w_max, cap, min_extra_s }  (drives the UI selector)
GET /api/weather       → proxied live weather (see §4)
```

Notes:
- `scenario: "fastest"` → return only the fastest route (exposure = 0, `w=0`).
- The engine is loaded **once** at startup (module-level singleton). ~7 s load is acceptable for a dev service; it stays hot afterwards.
- `origin`/`destination` arrive as `[lon, lat]` (the frontend's `Position`); `Router.route` expects `(lat, lon)` — the API layer must **swap** them. (This is the single most likely integration bug — call it out in code.)
- Geometry: convert `to_gdf(route)` → project from EPSG:25832 → **EPSG:4326** → `geojson`. The frontend already renders WGS84 LineStrings, so no frontend geometry change is needed.
- CORS: the Vite dev server can proxy `/api` to the FastAPI port (same as the existing `/brouter` proxy in `vite.config.ts`), so the browser never needs a raw key/CORS.

---

## 2. Runtime data artifacts (the prerequisite)

### 2.1 Build the real-attribute GraphML from the FeatureServer  ← **the main new piece**

A Python build script (`scripts/build_graph.py`) that:

1. Pages the FeatureServer (`resultOffset`/`resultRecordCount=2000`, `maxRecordCount=2000`) to pull **all** edges with the weather fields: `u, v, length, travel_time, shade_10, shade_13, shade_16, shade_19, shade_winter, flood_depth, ice_index, svf, dist_water, is_bridge, is_tunnel, edge_id`.
2. Builds a `networkx.MultiDiGraph` with `osmnx`-compatible node/edge structure (node `x`/`y` in EPSG:25832, edge `geometry`, `length`, `travel_time`, all weather attrs), preserving **parallel edges** (the `u→v` key set `routing.py` relies on).
3. Writes `public/data/muenster_bike_real.graphml` (new file — keep the current one as the OSM-only baseline).

**Open question to confirm when building:** whether the FeatureServer already exposes `travel_time` and a proper `u`/`v` **node-id** graph (it does expose `u`, `v`, `length`, `travel_time`, `geometry`). If the server's `u`/`v` are not the same node ids the base GraphML uses, the build script should build the graph *from the server's own ids* (it already does — `u`/`v` per edge). That makes the server the **single source of truth** for the graph, which is cleaner than merging with the local GraphML.

**Cost:** ~43 paged requests (85k / 2k). One-time, cached to disk. Re-runnable via `npm run build:graph` (or `python scripts/build_graph.py`).

### 2.2 Existing artifacts (no change)

- `public/data/muenster_bike.graphml` — 79 MB, OSM base (keep as fallback / reference).
- `public/data/trees.geojson`, `buildings_*.geojson` — display layers (unchanged).
- `src/lib/shade.ts` / `coolRoute.ts` — **kept as the browser fallback** (degraded mode), no longer the primary path.

---

## 3. Routing integration plan (step by step)

1. **`pip install scipy fastapi uvicorn`** (scipy fixes `nearest_nodes`; fastapi/uvicorn serve the API).
2. **`scripts/build_graph.py`** → produce `muenster_bike_real.graphml` with real weather attrs (or point the engine at a server-built graph). Verify `n_blocked > 0`, `shade_16` mean ≈ 0.77.
3. **`backend/`** new package:
   - `backend/engine.py` — wraps `routing.Router`, loads the real GraphML once, exposes `route(...)` returning a JSON-serialisable payload (uses `to_gdf` → WGS84 GeoJSON).
   - `backend/app.py` — FastAPI app with the endpoints in §1.4, `/api` prefix, CORS/proxy, error handling, `hour` defaulting to the request's local time.
4. **`vite.config.ts`** — add a `/api` → `http://localhost:8000` proxy (mirror the existing `/brouter` proxy).
5. **`src/lib/routeApi.ts`** (new) — fetches `POST /api/route`, typed to the `Route` shape the UI already uses; returns `{ fastest, weatherAdapted, source }` or a typed error.
6. **`src/hooks/useApp.ts`** — add a third routing source priority: **routing-engine → BRouter → mock**. When `scenario ∈ {cool, flood, ice}` and the engine is reachable, use it (its `flags` drive the explanation). Keep BRouter for `fastest` (or use the engine's `w=0` for consistency — decide, see §5). Keep the in-browser shade Dijkstra only as the last-resort fallback.
7. **UI (minimal):**
   - Route card already shows `shadedPercentage` / `flood_segments` / `icy_length_m` — map the engine's `metrics` onto the existing `indicators`.
   - Explanation: render the engine's `flags` (e.g. "No flood-free route within the 50 % cap — using the least-hazardous available route.") — this is the explainability win.
   - Add a small **"source"** chip on the result (`Live routing engine` vs `BRouter fallback` vs `Estimate`).
8. **Evaluation bonus:** expose `tradeoff_curve` via `GET /api/tradeoff` so the MSc chapter can plot the Pareto curve directly.

---

## 4. Real-time weather / alerts — feasibility & design

### 4.1 Is it possible? Yes. Two viable providers (both free for a prototype).

#### Option A — **DWD (recommended primary)**
- **Free, no key, no registration.** Official German weather service; the right source for Münster.
- **Open data** (`opendata.dwd.de`), CC BY 4.0. Concrete, verified endpoints:
  - **MOSMIX_L station forecast (hourly, ICON + ECMWF mix):** 
    `https://opendata.dwd.de/weather/local_forecasts/mos/MOSMIX_L/single_stations/{station}/kml/MOSMIX_L_LATEST_{station}.kmz`
    → hourly temperature, **precipitation**, wind, cloud, **sunshine** (KML; index-aligned `time_steps`). This drives the **scenario** (rain → `flood`/`ice`, sun+heat → `cool`). Requires a DWD **station id** (Münster ≈ `10315` / *Münster-Osnabrück*; lookup via `.../mosmix_stations.cfg`).
  - **10-minute station observations** (the "what it is *actually* doing right now"): `weather/weather_reports/poi/` → `BEOB.csv`.
  - **GRIB nowcast (ICON-D2, ~2 km, 5-min):** `weather/nwp/icon-d2/grib/germany/` — fine-grained precipitation/temperature field (GRIB2, needs `cfgrib`).
  - **Official weather warnings:**
    - **WMS/WFS** at `https://maps.dwd.de` (OGC services, filterable) — geospatial warning polygons → a real map layer (deferred, see §5).
    - **App JSON feeds** (unofficial but stable, keyless): `https://app-prod-static.warnwetter.de/v16/...` nowcast + `gemeinde` warnings.
- **Trade-off:** the KML/GRIB2 need parsing server-side (`dwdparse` / `cfgrib`). No single "JSON call" — but free and fully under our control.

#### Option B — **OpenWeather (easiest to wire, needs an API key)**
- **Free tier:** Current Weather API = **60 calls/min, 1,000,000 calls/month** (key required). One Call 3.0/4.0 = 1,000 calls/day free.
- **Current conditions** (`/data/2.5/weather?lat=51.95&lon=7.62`): temp, `feels_like`, humidity, `clouds`, `uv_index`, `visibility`, `wind`, **`rain.1h`**, `weather.main/description/icon`. One call → everything the badge needs.
- **Alerts:** national weather warnings (the `alerts[]` field) — coarser than DWD's municipal layer.
- **Trade-off:** needs an **API key** (keep server-side), and it's a third-party re-forecast, not the official DWD observation. Fine for the badge + coarse scenario, but DWD is more authoritative for Germany.

#### Option C — **Bright Sky** (recommended DWD accessor)
- Free, **keyless** JSON API **built on DWD** (the same DWD data as Option A, but pre-parsed into clean JSON). Endpoints: current, hourly, daily, **rain radar**, and **official warnings** — e.g.
  `https://api.brightsky.dev/weather?lat=51.95&lon=7.62&hours=48` and `.../warnings?lat=...&lon=...`.
- **This is the recommended way to get DWD-quality data without writing GRIB2/KML parsing.** It returns DWD station observations + forecasts as JSON, which is exactly the shape the `/api/weather` layer needs.
- (Note: free-tier rate limits apply — a small server-side TTL cache makes this trivial. It re-uses DWD's CC BY 4.0 data, so attribution is the same as Option A.)

### 4.2 Recommended architecture

```
Browser  ──>  Vite /api proxy  ──>  FastAPI /api/weather
                                    │  (1)  cache (TTL 5–10 min) — never hammer the API
                                    │  (2)  fetch DWD (primary) via Bright Sky or raw open data
                                    │  (3)  OpenWeather current (optional cross-check / badge icons)
                                    │  (4)  derive scenario + confidence
                                    └─> JSON { conditions, suggested_scenario, confidence, source, ts }
```

- **Backend owns the keys and the caching.** The frontend never calls the weather API directly. This satisfies the "frontend does no geospatial/heavy work" rule and keeps rate limits / keys safe.
- **Recommended default:** **Bright Sky (Option C)** as the DWD accessor — keyless, JSON, DWD-quality — with **OpenWeather (Option B)** optional for icons / cross-check. Raw DWD open data (Option A) is the fallback if Bright Sky's free tier is ever a constraint.
- **Derive the scenario** (server-side, transparent, documented):
  - `rain.1h > 0` (or DWD precip > threshold) → **flood** (or **ice** if `temp ≤ 0 °C`).
  - `clouds < 40 %` **and** `temp ≥ 25 °C` **and** daylight hours → **cool**.
  - else → **fastest** (show a "Clear — standard route" state).
  - This is a *suggestion*; the user can still override in the scenario selector (existing UI).

### 4.3 Frontend changes for the weather feature (small)

1. **`src/lib/weather.ts`** (new) — fetches `/api/weather`, typed.
2. **`src/hooks/useApp.ts`** — on first load (and every N minutes / on a refresh button), fetch weather; store `currentConditions` + `suggestedScenario`.
3. **New UI pieces:**
   - **Conditions badge** in the planner header: e.g. `🌧 12 °C · rain 2 mm/h` (icon from the weather `icon`/`condition`).
   - **Auto-suggest line:** "It's raining in Münster — we suggest the **Flood-Aware** route." with an **"Apply"** button that switches the scenario (does *not* force it; the user keeps control).
   - **Live "Why this scenario?"** line under the badge, e.g. "Precipitation 2 mm/h in the last hour and 5 °C → ice risk on cobbles."
   - (Optional, stretch) a **DWD warning layer** on the map (WFS polygons) toggled from the Layers panel — this is a *separate* effort; flag it, don't block on it.
4. **Departure time** (currently captured but unused) becomes meaningful: the weather fetch can return the **hourly** forecast so `hour` for routing = the chosen departure time, and the `cool` scenario's shade interpolation uses that hour.

### 4.4 Backend info necessary (checklist)

- [ ] Weather provider choice: **DWD (via Bright Sky or raw open data)** as primary; OpenWeather optional.
- [ ] API key(s): OpenWeather key **only** if Option B is used (store in a `.env` on the server, never in the repo / browser). DWD/Bright Sky need **none**.
- [ ] **Caching** with a TTL (5–10 min) + a stale-while-revalidate fallback so the UI never blocks on the weather API.
- [ ] **Scenario-derivation rules** as documented constants (thresholds for rain/temp/cloud/ice) — these become design choices to justify in the evaluation chapter.
- [ ] Attribution handling (DWD CC BY 4.0 / DL-DE BY 2.0 source label) shown in the UI footer.

### 4.5 Frontend information necessary (checklist)

- [ ] `Position` of origin/destination (already present) — used as the weather query point (or the map centre).
- [ ] `scenario` state (present) — becomes "suggested, user-overridable."
- [ ] `departureTime` (present, currently unused) — feeds the routing `hour` + the hourly forecast.
- [ ] A place to show the badge + suggest line (planner header / a new strip above the scenario selector).
- [ ] A "source / age" label ("Live · DWD · 4 min ago") for transparency.

---

## 5. Open decisions (for you to approve)

1. **`fastest` route source:** use the engine's `w=0` A* (consistent, real) **or** keep BRouter for `fastest` (the existing verified path)? *Recommendation:* engine `w=0` for consistency, BRouter retained as fallback.
2. **Weather primary provider:** DWD (authoritative, free, keyless, but GRIB2/KML or Bright Sky) **vs** OpenWeather (easy JSON, needs a key). *Recommendation:* **DWD via Bright Sky** (free, keyless, JSON, DWD-quality) + OpenWeather as an optional icon/cross-check.
3. **Auto-switch vs suggest:** should live weather **automatically** switch the scenario, or only **suggest** it? *Recommendation:* **suggest only** (user control + WCAG predictability).
4. **Scope of the warning layer:** include the DWD warning **map layer** now, or defer to the "geospatial analysis" section? *Recommendation:* **defer** (it's a separate WFS-integration effort).
5. **Graph rebuild:** commit the regenerated `muenster_bike_real.graphml` (with real attrs) to the repo, or build it on demand in the backend at startup? *Recommendation:* build on demand at startup, keep the script for reproducible regeneration.

---

## 6. Suggested implementation order (once approved)

**Phase 1 — Routing engine (the core ask):**
1. `pip install scipy fastapi uvicorn`
2. `scripts/build_graph.py` → real-attribute graph (or confirm the server graph is sufficient)
3. `backend/engine.py` + `backend/app.py` (FastAPI, `/api/route`, `/api/health`)
4. Vite `/api` proxy + `src/lib/routeApi.ts`
5. `useApp.ts`: engine → BRouter → mock priority
6. UI: map `metrics` → `indicators`, render `flags` in the explanation, add source chip
7. Verify end-to-end in the browser (cool/flood/ice), `tsc -b`, `vite build`

**Phase 2 — Real weather (the idea):**
8. `/api/weather` (DWD/Bright Sky primary + cache) — or OpenWeather if preferred
9. `src/lib/weather.ts` + `useApp.ts` weather fetch + `suggestedScenario`
10. UI: conditions badge, "suggest + Apply" line, live "why" line, departure-time hookup
11. Verify: correct scenario suggestion for a few known conditions, cache works, attribution shown

---

## 7. Risks & mitigations

| Risk | Likelihood | Mitigation |
|---|---|---|
| FeatureServer `u`/`v` ids don't form a clean connected graph (gaps at the Münster boundary) | Medium | `nearest_node` already warns > 250 m; keep BRouter fallback; test a few origin/dest pairs across the study area. |
| GRIB2/KML parsing (raw DWD) is fiddly | Medium | Use **Bright Sky** (JSON, DWD data) to avoid it entirely. |
| Weather API rate limits / key exhaustion | Low | Server-side TTL cache + stale-while-revalidate; DWD/Bright Sky are keyless. |
| `routing.py` A* heuristic assumption (v_max) changes if `travel_time` semantics differ | Low | Verified `v_max ≈ 4.17 m/s` (≈15 km/h) — sane; the heuristic only affects speed, not correctness. |
| Engine load time (~7 s) on first request | Low | Load at startup (module singleton), not per-request. |
| Frontend↔backend coord order (`[lon,lat]` vs `(lat,lon)`) | High | Explicit swap + unit test in the API layer; document in `routeApi.ts`. |
