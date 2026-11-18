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

/** Default layer visibility – route alternatives on, others off. */
export const DEFAULT_LAYER_VISIBILITY: Record<LayerId, boolean> = {
  buildings: false,
  "green-infrastructure": false,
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
      title: kind === "standard" ? "Standard route (not shade-optimised)" : "Shade-oriented routing",
      bullets:
        kind === "standard"
          ? ["Standard routing, no shade optimisation applied."]
          : [
              "Uses the trekking profile which prefers shaded, scenic paths.",
              "Tree and building shade analysis is a future backend feature.",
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

  return {
    id: `brouter-${kind}`,
    name: kind === "standard" ? "Fastest Route" : "Weather-Adapted Route",
    kind,
    scenarioId,
    geometry: br.geometry,
    distanceM: br.distanceM,
    travelTimeMin: Math.round(br.travelTimeMin),
    description:
      kind === "standard"
        ? "Standard bicycle routing via BRouter (car-fast profile)."
        : `Route computed by BRouter using the ${br.profile} profile.`,
    indicators: {},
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
      );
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
