import type { ScenarioId } from "@/types";

/**
 * Weather scenario definitions.
 *
 * The scenarios are user-selected what-if conditions — the prototype
 * does NOT detect live weather. Each scenario drives both the routing
 * preferences (future backend) and the route cards / explanations
 * shown in the UI.
 */
export interface WeatherScenario {
  id: ScenarioId;
  title: string;
  subtitle: string;
  /** Short one-line description shown on the scenario card. */
  description: string;
  /** Icon name (lucide-react) rendered by the UI. */
  icon: "route" | "sun" | "rain" | "flood" | "wind";
  /** Tailwind classes for the selected state accent. */
  accent: {
    bg: string;
    border: string;
    text: string;
  };
}

export const WEATHER_SCENARIOS: WeatherScenario[] = [
  {
    id: "fastest",
    title: "Standard Route",
    subtitle: "Standard routing",
    description: "Normal Bike Routing Network",
    icon: "route",
    accent: {
      bg: "bg-emerald-50",
      border: "border-emerald-500",
      text: "text-emerald-700",
    },
  },
  {
    id: "cool",
    title: "Shade-Aware Route",
    subtitle: "Hot & sunny",
    description: "Prefers routes with more shade from buildings and trees.",
    icon: "sun",
    accent: {
      bg: "bg-amber-50",
      border: "border-amber-500",
      text: "text-amber-700",
    },
  },
  {
    id: "wind",
    title: "Wind-Aware Route",
    subtitle: "Windy",
    description: "Prefers sheltered routes that reduce wind exposure.",
    icon: "wind",
    accent: {
      bg: "bg-teal-50",
      border: "border-teal-500",
      text: "text-teal-700",
    },
  },
  // Rain-shade (grip) and Flood-Aware (flood) scenarios are not implemented
  // yet. They are commented out so they don't appear in the selector; the
  // types and routing logic remain in place for easy re-enabling later.
  // {
  //   id: "grip",
  //   title: "Rain-shade Route",
  //   subtitle: "Rainy",
  //   description: "Prefers smooth, suitable surfaces; avoids slippery cobbles and potholes.",
  //   icon: "rain",
  //   accent: {
  //     bg: "bg-sky-50",
  //     border: "border-sky-500",
  //     text: "text-sky-700",
  //   },
  // },
  // {
  //   id: "flood",
  //   title: "Flood-Aware Route",
  //   subtitle: "Heavy rainfall",
  //   description: "Avoids bicycle segments intersecting mapped heavy-rain hazards.",
  //   icon: "flood",
  //   accent: {
  //     bg: "bg-blue-50",
  //     border: "border-blue-600",
  //     text: "text-blue-700",
  //   },
  // },
];

export function getScenario(id: ScenarioId): WeatherScenario {
  return WEATHER_SCENARIOS.find((s) => s.id === id) ?? WEATHER_SCENARIOS[0];
}
