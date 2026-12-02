import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  DepartureTime,
  LayerId,
  Place,
  Route,
  ScenarioId,
  SelectedRouteId,
} from "@/types";
import { DEFAULT_DESTINATION, DEFAULT_ORIGIN } from "@/config/map";
import { SAMPLE_PLACES, getRouteComparison } from "@/data/sampleRoutes";
import { fetchBothBrouterRoutes, type BrouterRoute } from "@/lib/brouter";
import { computeCoolRoute, routeShadeMetrics, COOL_ROUTE_WEIGHT, type CoolRouteResult } from "@/lib/coolRoute";

/**
 * Default layer visibility.
 *
 * The bicycle network and tree canopy are on by default: they are small
 * enough to render cheaply and immediately show the real analysis data.
 * Buildings (~54k features) start off to keep the map fast on first load.
 */
export const DEFAULT_LAYER_VISIBILITY: Record<LayerId, boolean> = {
  "bicycle-network": true,
  "green-infrastructure": true,
  buildings: false,
  "hazard-areas": false,
  "route-alternatives": true,
};

export interface AppState {
  origin: Place | null;
  destination: Place | null;
  scenario: ScenarioId;
  departureTime: DepartureTime;
  selectedRouteId: SelectedRouteId;
  layerVisibility: Record<LayerId, boolean>;
}

const INITIAL_STATE: AppState = {
  origin: SAMPLE_PLACES[0], // Hbf
  destination: SAMPLE_PLACES[1], // Aasee
  scenario: "fastest",
  departureTime: { kind: "now" },
  selectedRouteId: "fastest",
  layerVisibility: DEFAULT_LAYER_VISIBILITY,
};

/**
 * Convert a BrouterRoute into the app's Route type.
 * Environmental indicators and explanations are placeholder (the BRouter
 * engine doesn't compute shade/surface/hazard metrics — that's a future
 * backend concern).
 */
function brouterToRoute(
  br: BrouterRoute,
  scenarioId: ScenarioId,
  kind: "standard" | "weather-adapted",
  coolResult?: CoolRouteResult | null,
): Route {
  const explanation: Route["explanation"] = {
    fastest: {
      title: kind === "standard" ? "Shortest travel time" : "Slower profile",
      bullets:
        kind === "standard"
          ? [
              "Direct path computed by BRouter using the car-fast profile.",
              "Optimised for travel time, no weather considerations.",
            ]
          : [
              "Uses the BRouter profile tuned for the active scenario.",
              "May take a longer path to prioritise the scenario factor.",
            ],
    },
    cool: {
      title:
        kind === "standard"
          ? "Standard route (not shade-optimised)"
          : coolResult
            ? `Shade-optimised (${Math.round(coolResult.avgShade * 100)}% shaded)`
            : "Shade-oriented routing",
      bullets:
        kind === "standard"
          ? ["Standard routing, no shade optimisation applied."]
          : coolResult
            ? [
                `Route re-optimised on the real bike network to prefer shaded edges.`,
                `Length-weighted shade (shade_16) along the route: ${Math.round(coolResult.avgShade * 100)}%.`,
                `Edge cost = length × (1 + ${COOL_ROUTE_WEIGHT} × shade), so shaded streets are favoured.`,
              ]
            : [
                "Uses the BRouter trekking profile as a fallback (shade graph unavailable).",
                "Shade optimisation from the real network is a backend feature.",
              ],
    },
    grip: {
      title: kind === "standard" ? "Standard route (not surface-optimised)" : "Surface-oriented routing",
      bullets:
        kind === "standard"
          ? ["Standard routing, no surface optimisation applied."]
          : [
              "Uses the fastbike profile which prefers smooth surfaces.",
              "Surface suitability scoring is a future backend feature.",
            ],
    },
    flood: {
      title: kind === "standard" ? "Standard route (not hazard-avoiding)" : "Hazard-avoiding routing",
      bullets:
        kind === "standard"
          ? ["Standard routing, no hazard avoidance applied."]
          : [
              "Uses the safety profile which avoids exposed sections.",
              "Flood hazard mapping is a future backend feature.",
            ],
    },
  };

  // For the cool scenario, when we have a real shade-graph result, use its
  // geometry, distance and shade metrics instead of the BRouter route.
  const useCool =
    scenarioId === "cool" && kind === "weather-adapted" && coolResult != null;

  const geometry = useCool ? coolResult!.geometry : br.geometry;
  const distanceM = useCool ? coolResult!.distanceM : br.distanceM;
  // Estimate travel time from distance at a typical city-cycling speed.
  const travelTimeMin = Math.round((distanceM / 1000 / 15) * 60);

  const indicators: Route["indicators"] = {};
  if (useCool) {
    indicators.shadedPercentage = coolResult!.avgShade;
  }

  return {
    id: `brouter-${kind}`,
    name: kind === "standard" ? "Fastest Route" : "Weather-Adapted Route",
    kind,
    scenarioId,
    geometry,
    distanceM,
    travelTimeMin,
    description:
      kind === "standard"
        ? "Standard bicycle routing via BRouter (car-fast profile)."
        : useCool
          ? "Shade-optimised route computed on the real bike network."
          : `Route computed by BRouter using the ${br.profile} profile.`,
    indicators,
    explanation,
  };
}

/**
 * Central app-state hook.
 *
 * Encapsulates all route-planner state (origin, destination, scenario,
 * departure time, selected route, layer visibility) and exposes
 * immutable update functions plus a reset.
 *
 * Routes are fetched from the BRouter HTTP server when available.
 * If the server is unreachable, the app falls back to mock sample data
 * so the UI remains fully usable.
 */
export function useApp() {
  const [state, setState] = useState<AppState>(INITIAL_STATE);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [isUsingBrouter, setIsUsingBrouter] = useState(false);

  const setOrigin = useCallback((place: Place | null) => {
    setState((s) => ({ ...s, origin: place }));
  }, []);

  const setDestination = useCallback((place: Place | null) => {
    setState((s) => ({ ...s, destination: place }));
  }, []);

  const setScenario = useCallback((scenario: ScenarioId) => {
    setState((s) => ({ ...s, scenario }));
  }, []);

  const setDepartureTime = useCallback((time: DepartureTime) => {
    setState((s) => ({ ...s, departureTime: time }));
  }, []);

  const selectRoute = useCallback((id: SelectedRouteId) => {
    setState((s) => ({ ...s, selectedRouteId: id }));
  }, []);

  const swapOriginDestination = useCallback(() => {
    setState((s) => ({
      ...s,
      origin: s.destination,
      destination: s.origin,
    }));
  }, []);

  const toggleLayer = useCallback((id: LayerId) => {
    setState((s) => ({
      ...s,
      layerVisibility: { ...s.layerVisibility, [id]: !s.layerVisibility[id] },
    }));
  }, []);

  const reset = useCallback(() => {
    setState(INITIAL_STATE);
  }, []);

  /* ------------------------------------------------------------------ */
  /* Route fetching: BRouter with mock fallback                         */
  /* ------------------------------------------------------------------ */
  const [brouterRoutes, setBrouterRoutes] = useState<{
    fastest: BrouterRoute;
    weatherAdapted: BrouterRoute;
  } | null>(null);

  /** Shade-preferred route computed on the real bike network (cool scenario). */
  const [coolRoute, setCoolRoute] = useState<CoolRouteResult | null>(null);
  /** Shade metrics for the fastest route (for comparison). */
  const [fastestShade, setFastestShade] = useState<{
    avgShade: number;
    cost: number;
    totalLengthM: number;
  } | null>(null);

  useEffect(() => {
    const origin = state.origin;
    const destination = state.destination;
    if (!origin || !destination) return;

    const originPos: [number, number] = origin.position as [number, number];
    const destPos: [number, number] = destination.position as [number, number];

    let cancelled = false;
    setRouteLoading(true);
    setRouteError(null);

    fetchBothBrouterRoutes(originPos, destPos, state.scenario)
      .then((result) => {
        if (cancelled) return;
        if (result) {
          setBrouterRoutes(result);
          setIsUsingBrouter(true);
        } else {
          setBrouterRoutes(null);
          setIsUsingBrouter(false);
          setRouteError(
            "BRouter server not reachable. Showing illustrative sample routes instead. " +
              "Start the BRouter server for real routing (see README).",
          );
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setBrouterRoutes(null);
        setIsUsingBrouter(false);
        setRouteError(
          "Failed to fetch routes: " +
            (err?.message ?? "unknown error") +
            ". Showing illustrative sample routes.",
        );
      })
      .finally(() => {
        if (!cancelled) setRouteLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [state.origin, state.destination, state.scenario]);

  /* ------------------------------------------------------------------ */
  /* Cool route: shade-weighted routing on the real bike network         */
  /* ------------------------------------------------------------------ */
  useEffect(() => {
    if (state.scenario !== "cool") {
      setCoolRoute(null);
      setFastestShade(null);
      return;
    }
    const origin = state.origin;
    const destination = state.destination;
    if (!origin || !destination) return;

    const originPos = origin.position as [number, number];
    const destPos = destination.position as [number, number];

    let cancelled = false;
    (async () => {
      // Compute the shade-preferred route on the real graph.
      const cool = await computeCoolRoute(originPos, destPos);
      if (cancelled) return;
      setCoolRoute(cool);

      // Also compute shade metrics for the fastest route (if available)
      // so the UI can compare shade coverage.
      if (brouterRoutes?.fastest) {
        const metrics = await routeShadeMetrics(
          brouterRoutes.fastest.geometry.coordinates as [number, number][],
        );
        if (!cancelled) setFastestShade(metrics);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [state.origin, state.destination, state.scenario, brouterRoutes]);

  /* ------------------------------------------------------------------ */
  /* Combine routes (BRouter or mock)                                    */
  /* ------------------------------------------------------------------ */
  const routes = useMemo(() => {
    if (isUsingBrouter && brouterRoutes) {
      const fastest = brouterToRoute(
        brouterRoutes.fastest,
        state.scenario,
        "standard",
      );
      const weatherAdapted = brouterToRoute(
        brouterRoutes.weatherAdapted,
        state.scenario,
        "weather-adapted",
        coolRoute,
      );

      // Attach shade metrics to the fastest route when available (cool scenario).
      if (state.scenario === "cool" && fastestShade) {
        fastest.indicators.shadedPercentage = fastestShade.avgShade;
      }

      const selected =
        state.selectedRouteId === "fastest" ? fastest : weatherAdapted;
      return { fastest, weatherAdapted, selected };
    }

    // Fallback to mock data
    const comparison = getRouteComparison(state.scenario);
    const selected =
      state.selectedRouteId === "fastest"
        ? comparison.fastest
        : comparison.weatherAdapted;
    return {
      fastest: comparison.fastest,
      weatherAdapted: comparison.weatherAdapted,
      selected,
    };
  }, [
    state.scenario,
    state.selectedRouteId,
    isUsingBrouter,
    brouterRoutes,
    coolRoute,
    fastestShade,
  ]);

  /** Origin/destination positions for the map markers. */
  const originPosition = state.origin?.position ?? (DEFAULT_ORIGIN as [number, number]);
  const destinationPosition =
    state.destination?.position ?? (DEFAULT_DESTINATION as [number, number]);

  return {
    state,
    routes,
    originPosition,
    destinationPosition,
    routeLoading,
    routeError,
    isUsingBrouter,
    setOrigin,
    setDestination,
    setScenario,
    setDepartureTime,
    selectRoute,
    swapOriginDestination,
    toggleLayer,
    reset,
  };
}

export type AppApi = ReturnType<typeof useApp>;
