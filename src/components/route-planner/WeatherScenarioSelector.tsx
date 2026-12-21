import { Check, CloudRain, Route, Sun, Waves, Wind } from "lucide-react";
import type { ScenarioId } from "@/types";
import { WEATHER_SCENARIOS, type WeatherScenario } from "@/data/weatherScenarios";
import { cn } from "@/lib/utils";

const ICONS: Record<WeatherScenario["icon"], typeof Route> = {
  route: Route,
  sun: Sun,
  rain: CloudRain,
  flood: Waves,
  wind: Wind,
};

interface WeatherScenarioSelectorProps {
  value: ScenarioId;
  onChange: (id: ScenarioId) => void;
}

/**
 * Weather scenario selector – a 2×2 grid of selectable scenario cards.
 *
 * The scenarios are what-if conditions the user chooses (not live weather
 * detection). The selected card is highlighted with its accent colour and a
 * check mark.
 */
export function WeatherScenarioSelector({ value, onChange }: WeatherScenarioSelectorProps) {
  return (
    <div role="radiogroup" aria-label="Weather scenario" className="grid grid-cols-2 gap-2.5">
      {WEATHER_SCENARIOS.map((scenario) => {
        const selected = scenario.id === value;
        const Icon = ICONS[scenario.icon];
        // Standard Route spans the full width; the weather-aware routes
        // (Shade-Aware, Wind-Aware) sit in a 2-column row below it.
        const fullWidth = scenario.id === "fastest";
        return (
          <button
            key={scenario.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(scenario.id)}
            className={cn(
              "group relative flex min-h-[92px] flex-col rounded-xl border p-3 text-left transition-all",
              fullWidth && "col-span-2",
              selected
                ? cn(scenario.accent.border, scenario.accent.bg, "shadow-sm ring-1", scenario.accent.border)
                : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
            )}
          >
            <div className="mb-1.5 flex items-center justify-between">
              <span
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-lg",
                  selected ? "bg-white text-brand-700 shadow-sm" : "bg-slate-100 text-slate-500",
                )}
              >
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              {selected && (
                <span
                  aria-hidden
                  className={cn("flex h-5 w-5 items-center justify-center rounded-full text-white", scenario.accent.text, "bg-brand-600")}
                >
                  <Check className="h-3.5 w-3.5" />
                </span>
              )}
            </div>
            <span className="text-sm font-semibold leading-tight text-slate-900">
              {scenario.title}
            </span>
            <span className="mt-0.5 text-xs leading-snug text-slate-500">
              {scenario.description}
            </span>
          </button>
        );
      })}
    </div>
  );
}
