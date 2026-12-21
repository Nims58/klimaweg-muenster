import type {
  Place,
  Route,
  ScenarioId,
} from "@/types";
import { weatherRouteGeometry } from "./sampleLayers";

/**
 * Sample route data for the prototype.
 *
 * All distances, times and environmental indicators are ILLUSTRATIVE.
 * They are not computed from a real bicycle network. The structure
 * mirrors what a future OSMnx/Python backend will return.
 */

/* ------------------------------------------------------------------ */
/* Sample places (mock geocoding)                                      */
/* ------------------------------------------------------------------ */

export const SAMPLE_PLACES: Place[] = [
  { id: "hbf", name: "Münster Hauptbahnhof", position: [7.6221, 51.9556] },
  { id: "aasee", name: "Aasee (east bank)", position: [7.6352, 51.9462] },
  { id: "promenade", name: "Promenade", position: [7.641, 51.9508] },
  { id: "uni", name: "University of Münster (Campus) ", position: [7.6285, 51.9498] },
  { id: "altstadt", name: "Altstadt (Marketplace)", position: [7.6245, 51.9522] },
  { id: "coesfelder-kreuz", name: "Coesfelder Kreuz / UKM", position: [7.621, 51.9538] },
  { id: "domplatz", name: "Domplatz", position: [7.6255, 51.9515] },
  { id: "seestadt", name: "Seestadt / Hafen", position: [7.645, 51.9505] },
];

/* ------------------------------------------------------------------ */
/* Route builders                                                      */
/* ------------------------------------------------------------------ */

function buildWeatherRoute(scenarioId: ScenarioId): Route {
  // Illustrative metrics vary slightly by scenario.
  const base = {
    id: "route-weather",
    name: "Weather-Adapted Route",
    kind: "weather-adapted" as const,
    scenarioId,
    geometry: weatherRouteGeometry,
    distanceM: 2780,
    travelTimeMin: 15,
    description:
      scenarioId === "cool"
        ? "Route adapted for hot & sunny conditions (shade)."
        : scenarioId === "grip"
          ? "Route adapted for rainy conditions (surface suitability)."
          : scenarioId === "flood"
            ? "Route adapted for heavy rainfall (hazard avoidance)."
            : scenarioId === "wind"
              ? "Route adapted for windy conditions (wind exposure)."
              : "Route adapted for weather conditions.",
  };

  const indicators =
    scenarioId === "cool"
      ? { shadedPercentage: 0.68 }
      : scenarioId === "grip"
        ? { surfaceScore: 87 }
        : scenarioId === "flood"
          ? { hazardExposure: 0.04 }
          : scenarioId === "wind"
            ? { windExposure: 0.22 }
            : {};

  const explanation: Route["explanation"] = {
    fastest: {
      title: "Weather-adapted detour",
      bullets: [
        // "Takes a longer path to prioritise weather-related factors.",
        "Adds roughly 3 minutes compared with the fastest route.",
        "Use the Fastest Route if weather is not a concern.",
      ],
    },
    cool: {
      title: "More shade along the way",
      bullets: [
        "About 68% of this route passes through shaded streets.",
        "Follows the tree-lined Promenade along the Aasee.",
        "Reduces sun exposure compared with the direct route.",
      ],
    },
    grip: {
      title: "Smoother, more suitable surfaces",
      bullets: [
        // "Surface suitability score: 87 / 100 for wet conditions.",
        "Avoids several cobblestone sections in the Altstadt.",
        "Prefers asphalt and well-maintained cycle paths.",
      ],
    },
    flood: {
      title: "Reduced hazard exposure",
      bullets: [
        // "Only about 4% of this route intersects mapped hazard areas.",
        "Stays on higher ground where possible.",
        "Avoids the low-lying section near the Aasee south bank.",
      ],
    },
    wind: {
      title: "Reduced wind exposure",
      bullets: [
        "Prefers sheltered streets and tree-lined sections.",
        "Reduces headwind exposure compared with the direct route.",
      ],
    },
  };

  // Only include the explanation for the current scenario's
  // "weather-adapted" view. The other scenario keys are still
  // present so the model is complete.
  return { ...base, indicators, explanation };
}

/**
 * Get the single route for a given scenario.
 *
 * In the prototype this returns the weather-adapted geometry with
 * scenario-appropriate metrics. A future backend will compute
 * actual weather-weighted routes.
 */
export function getScenarioRoute(scenarioId: ScenarioId): Route {
  return buildWeatherRoute(scenarioId);
}
