import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  LayerId,
  Place,
  Route,
  ScenarioId,
} from "@/types";
import { getScenarioRoute } from "@/data/sampleRoutes";
import { fetchBrouterRoute, type BrouterRoute } from "@/lib/brouter";
import { computeCoolRoute, COOL_ROUTE_WEIGHT, type CoolRouteResult } from "@/lib/coolRoute";
import { getDefaultShadeHour } from "@/lib/shade";

/**
 * Default layer visibility.
 *
 * All data layers start off so the first load shows a clean basemap only.
 * Users can turn layers on from the Layers panel when they need them. The
 * bicycle network (the road overlay) also starts off, so the base map reads
 * clearly on first load.
 */
export const DEFAULT_LAYER_VISIBILITY: Record<LayerId, boolean> = {
  "bicycle-network": false,
  "green-infrastructure": false,
  buildings: false,
  wind: false,
};

export interface AppState {
  origin: Place | null;
  destination: Place | null;
  scenario: ScenarioId;
  /** Hour (7–19) used for the cool-route shade weighting. */
  hour: number;
  layerVisibility: Record<LayerId, boolean>;
}

/**
 * Build the initial app state. The default shade hour is computed at call
 * time (not module load) so it reflects the current time — important for
 * both the first render and the "Reset to defaults" action.
 */
function buildInitialState(): AppState {
  return {
    origin: null,
    destination: null,
    scenario: "fastest",
    hour: getDefaultShadeHour(),
    layerVisibility: DEFAULT_LAYER_VISIBILITY,
  };
}

/**
 * Convert a BrouterRoute into the app's Route type for the active scenario.
 * Environmental indicators and explanations are placeholder (the BRouter
 * engine doesn't compute shade/surface/hazard metrics — that's a future
 * backend concern).
 */
function brouterToRoute(
  br: BrouterRoute | null,
  scenarioId: ScenarioId,
  coolResult?: CoolRouteResult | null,
): Route {
  const explanation: Route["explanation"] = {
    fastest: {
      title: "Standard route",
      bullets: [
        "Computed by BRouter using the fastbike profile - favours fast, bike-friendly roads.",
        "No weather considerations - a general-purpose cycling route, not the absolute fastest between two points.",
      ],
    },
    cool: {
      title: coolResult
        ? `Shade-optimised (${Math.round(coolResult.avgShade * 100)}% shaded)`
        : "Shade-optimised routing",
      bullets: coolResult
        ? [
            `Route re-optimised on the real bike network to prefer shaded edges.`,
            `Length-weighted shade at ${String(coolResult.hour).padStart(2, "0")}:00 along the route: ${Math.round(coolResult.avgShade * 100)}%.`,
          ]
        : [
            "The shade-optimised route could not be computed on the real bike network.",
          ],
    },
    grip: {
      title: "Surface-oriented routing",
      bullets: [
        "Uses the fastbike profile which prefers smooth surfaces.",
        "Surface suitability scoring is a future backend feature.",
      ],
    },
    flood: {
      title: "Hazard-avoiding routing",
      bullets: [
        "Uses the safety profile which avoids exposed sections.",
        "Flood hazard mapping is a future backend feature.",
      ],
    },
    wind: {
      title: "Wind-aware routing",
      bullets: [
        "Uses the fastbike profile as a placeholder for wind-aware routing.",
        "Wind exposure analysis is a future backend feature.",
      ],
    },
  };

  // For the cool scenario, we use only the real shade-graph result (never a
  // BRouter trekking fallback). For every other scenario, `br` must be present.
  const useCool = scenarioId === "cool" && coolResult != null;

  const geometry = useCool ? coolResult!.geometry : br!.geometry;
  const distanceM = useCool ? coolResult!.distanceM : br!.distanceM;
  // Estimate travel time from distance at a typical city-cycling speed.
  const travelTimeMin = Math.round((distanceM / 1000 / 15) * 60);

  const indicators: Route["indicators"] = {};
  if (useCool) {
    indicators.shadedPercentage = coolResult!.avgShade;
  }

  return {
    id: `brouter-${scenarioId}`,
    name: "Weather-Adapted Route",
    kind: "weather-adapted",
    scenarioId,
    geometry,
    distanceM,
    travelTimeMin,
    description: useCool
      ? "Shade-optimised route computed on the real bike network."
      : `Route computed by BRouter using the ${br!.profile} profile.`,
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
  const [state, setState] = useState<AppState>(buildInitialState);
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

  const setHour = useCallback((hour: number) => {
    setState((s) => ({ ...s, hour }));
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
    setState(buildInitialState());
  }, []);

  /* ------------------------------------------------------------------ */
  /* Route fetching: BRouter with mock fallback                         */
  /* ------------------------------------------------------------------ */
  const [brouterRoute, setBrouterRoute] = useState<BrouterRoute | null>(null);

  /** Standard (fastest) route, used as a baseline for distance comparison. */
  const [standardRoute, setStandardRoute] = useState<BrouterRoute | null>(null);

  /** Shade-preferred route computed on the real bike network (cool scenario). */
  const [coolRoute, setCoolRoute] = useState<CoolRouteResult | null>(null);

  /** True while the real shade graph is being loaded / routed (cool scenario). */
  const [coolRouteLoading, setCoolRouteLoading] = useState(false);

  /** True once a cool-route computation has finished (found or not). */
  const [coolComputed, setCoolComputed] = useState(false);

  useEffect(() => {
    const origin = state.origin;
    const destination = state.destination;
    if (!origin || !destination) return;

    const originPos: [number, number] = origin.position as [number, number];
    const destPos: [number, number] = destination.position as [number, number];

    let cancelled = false;

    // The cool scenario is computed only from the real shade graph. The
    // BRouter trekking profile is never used as a fallback, so skip the fetch.
    if (state.scenario === "cool") {
      setRouteLoading(false);
      setRouteError(null);
      return;
    }

    setRouteLoading(true);
    setRouteError(null);

    fetchBrouterRoute(originPos, destPos, state.scenario)
      .then((result) => {
        if (cancelled) return;
        setBrouterRoute(result);
        setIsUsingBrouter(true);
      })
      .catch((err) => {
        if (cancelled) return;
        setBrouterRoute(null);
        setIsUsingBrouter(false);
        setRouteError(
          "Failed to fetch route: " +
            (err?.message ?? "unknown error") +
            ". Showing illustrative sample route.",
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
  /* Standard (fastest) route: baseline for distance comparison          */
  /* ------------------------------------------------------------------ */
  useEffect(() => {
    const origin = state.origin;
    const destination = state.destination;
    if (!origin || !destination) return;

    const originPos: [number, number] = origin.position as [number, number];
    const destPos: [number, number] = destination.position as [number, number];

    let cancelled = false;
    fetchBrouterRoute(originPos, destPos, "fastest")
      .then((result) => {
        if (cancelled) return;
        setStandardRoute(result);
      })
      .catch(() => {
        if (cancelled) return;
        setStandardRoute(null);
      });

    return () => {
      cancelled = true;
    };
  }, [state.origin, state.destination]);

  /* ------------------------------------------------------------------ */
  /* Cool route: shade-weighted routing on the real bike network         */
  /* ------------------------------------------------------------------ */
  useEffect(() => {
    if (state.scenario !== "cool") {
      setCoolRoute(null);
      setCoolRouteLoading(false);
      setCoolComputed(false);
      return;
    }
    const origin = state.origin;
    const destination = state.destination;
    if (!origin || !destination) {
      setCoolRouteLoading(false);
      setCoolComputed(false);
      return;
    }

    const originPos = origin.position as [number, number];
    const destPos = destination.position as [number, number];

    let cancelled = false;
    setCoolRouteLoading(true);
    setCoolComputed(false);
    (async () => {
      // Compute the shade-preferred route on the real graph for the hour.
      const cool = await computeCoolRoute(originPos, destPos, COOL_ROUTE_WEIGHT, state.hour);
      if (cancelled) return;
      setCoolRoute(cool);
      setCoolRouteLoading(false);
      setCoolComputed(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [state.origin, state.destination, state.scenario, state.hour]);

  /* ------------------------------------------------------------------ */
  /* Combine routes (BRouter or mock)                                    */
  /* ------------------------------------------------------------------ */
  const routes = useMemo(() => {
    // No route until both origin and destination are set.
    if (!state.origin || !state.destination) return null;

    // Cool scenario: use only the real shade-graph route — never the BRouter
    // trekking fallback. While it's being computed, show nothing (the loading
    // indicator gives feedback); if no route could be computed, the UI shows a
    // clear message instead.
    if (state.scenario === "cool") {
      if (coolRouteLoading || !coolRoute) return null;
      return brouterToRoute(null, "cool", coolRoute);
    }

    if (isUsingBrouter && brouterRoute) {
      return brouterToRoute(brouterRoute, state.scenario, null);
    }

    // Fallback to mock data
    return getScenarioRoute(state.scenario);
  }, [state.origin, state.destination, state.scenario, isUsingBrouter, brouterRoute, coolRoute, coolRouteLoading]);

  /** Origin/destination positions for the map markers (null when unset). */
  const originPosition = state.origin?.position ?? null;
  const destinationPosition = state.destination?.position ?? null;

  /**
   * True when the cool scenario is active, origin/destination are set, the
   * shade graph has finished computing, but no shade-optimised route was found.
   */
  const coolRouteNotFound =
    state.scenario === "cool" &&
    !!state.origin &&
    !!state.destination &&
    coolComputed &&
    !coolRoute;

  return {
    state,
    routes,
    standardRoute,
    originPosition,
    destinationPosition,
    routeLoading,
    routeError,
    isUsingBrouter,
    coolRouteLoading,
    coolRouteNotFound,
    setOrigin,
    setDestination,
    setScenario,
    setHour,
    swapOriginDestination,
    toggleLayer,
    reset,
  };
}

export type AppApi = ReturnType<typeof useApp>;
