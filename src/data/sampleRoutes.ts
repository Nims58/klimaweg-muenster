import type {
  Place,
  Route,
  RouteComparison,
  ScenarioId,
} from "@/types";
import { fastestRouteGeometry, weatherRouteGeometry } from "./sampleLayers";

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

function buildFastestRoute(): Route {
  return {
    id: "route-fastest",
    name: "Fastest Route",
    kind: "standard",
    scenarioId: "fastest",
    geometry: fastestRouteGeometry,
    distanceM: 2350,
    travelTimeMin: 12,
    description: "Standard bicycle routing, optimised for travel time.",
    indicators: {},
    explanation: {
      fastest: {
        title: "Shortest travel time",
        bullets: [
          "Direct path through the Altstadt to the Aasee.",
          // "Uses the most efficient segments of the bicycle network.",
          "No weather considerations applied.",
        ],
      },
      cool: {
        title: "Standard route (not shade-optimised)",
        bullets: [
          "Passes through open streets with limited tree cover.",
          // "About 35% of this route has building or tree shade.",
          "Consider the Cool Route for more shaded segments.",
        ],
      },
      grip: {
        title: "Standard route (not surface-optimised)",
        bullets: [
          "Includes several cobblestone sections in the Altstadt.",
          // "Surface suitability score: 62 / 100 in wet conditions.",
          // "Consider the Grip Route for smoother surfaces.",
        ],
      },
      flood: {
        title: "Standard route (not hazard-avoiding)",
        bullets: [
          // "Passes near two mapped heavy-rain hazard areas.",
          // "About 18% of the route length is within hazard zones.",
          "Consider the Flood-Aware Route to reduce exposure.",
        ],
      },
    },
  };
}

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
          : "Route adapted for heavy rainfall (hazard avoidance).",
  };

  const indicators =
    scenarioId === "cool"
      ? { shadedPercentage: 0.68 }
      : scenarioId === "grip"
        ? { surfaceScore: 87 }
        : scenarioId === "flood"
          ? { hazardExposure: 0.04 }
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
  };

  // Only include the explanation for the current scenario's
  // "weather-adapted" view. The other scenario keys are still
  // present so the model is complete.
  return { ...base, indicators, explanation };
}

/**
 * Get the route comparison for a given scenario.
 *
 * In the prototype this returns the same two geometries with
 * scenario-appropriate metrics. A future backend will compute
 * actual weather-weighted routes.
 */
export function getRouteComparison(scenarioId: ScenarioId): RouteComparison {
  return {
    fastest: buildFastestRoute(),
    weatherAdapted: buildWeatherRoute(scenarioId),
  };
}
