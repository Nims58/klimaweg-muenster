import { Check } from "lucide-react";
import type { Route, ScenarioId } from "@/types";
import { formatDelta, formatDistance, formatMinutes, formatPercent, formatScore } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Chip } from "@/components/ui/Chip";

interface RouteCardProps {
  route: Route;
  selected: boolean;
  onSelect: () => void;
  /** The fastest route, used to compute the detour delta. */
  fastestRoute: Route;
  scenario: ScenarioId;
}

/** Environmental indicator badge for the weather-adapted route. */
function IndicatorBadge({ route, scenario }: { route: Route; scenario: ScenarioId }) {
  if (route.kind !== "weather-adapted") {
    return <Chip tone="neutral">Standard routing</Chip>;
  }
  const { indicators } = route;
  if (scenario === "cool" && indicators.shadedPercentage != null) {
    return (
      <Chip tone="brand" className="bg-amber-50 text-amber-700 border-amber-200">
        ☀ {formatPercent(indicators.shadedPercentage)} shaded
      </Chip>
    );
  }
  if (scenario === "grip" && indicators.surfaceScore != null) {
    return <Chip tone="info">Surface {formatScore(indicators.surfaceScore)}</Chip>;
  }
  if (scenario === "flood" && indicators.hazardExposure != null) {
    return (
      <Chip tone="info" className="bg-blue-50 text-blue-700 border-blue-200">
        ~{formatPercent(indicators.hazardExposure)} hazard exposure
      </Chip>
    );
  }
  return <Chip tone="brand">Weather-adapted</Chip>;
}

/**
 * A single route result card. Selectable; the selected card is highlighted.
 * Shows distance, travel time, detour indicator and the scenario-specific
 * environmental indicator.
 */
export function RouteCard({
  route,
  selected,
  onSelect,
  fastestRoute,
  scenario,
}: RouteCardProps) {
  const isFastest = route.kind === "standard";
  const delta = route.travelTimeMin - fastestRoute.travelTimeMin;

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "relative w-full rounded-xl border p-3.5 text-left transition-all",
        selected
          ? "border-brand-500 bg-brand-50 shadow-sm ring-1 ring-brand-500"
          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
      )}
    >
      {/* Selected indicator */}
      {selected && (
        <span
          aria-hidden
          className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-brand-600 text-white"
        >
          <Check className="h-3.5 w-3.5" />
        </span>
      )}

      <div className="mb-2 flex items-center gap-2">
        <span
          className={cn(
            "text-sm font-semibold",
            isFastest ? "text-slate-900" : "text-brand-800",
          )}
        >
          {isFastest ? "Fastest Route" : "Weather-Adapted Route"}
        </span>
        <IndicatorBadge route={route} scenario={scenario} />
      </div>

      <div className="flex items-center gap-4 text-sm">
        <div>
          <span className="font-semibold text-slate-900">{formatMinutes(route.travelTimeMin)}</span>
          <span className="ml-1 text-slate-500">travel time</span>
        </div>
        <div>
          <span className="font-semibold text-slate-900">{formatDistance(route.distanceM)}</span>
          <span className="ml-1 text-slate-500">distance</span>
        </div>
      </div>

      {/* Detour indicator (only for the weather-adapted route) */}
      {!isFastest && delta !== 0 && (
        <p className="mt-2 text-xs font-medium text-amber-700">
          {formatDelta(delta)} compared with fastest route
        </p>
      )}

      <p className="mt-2 text-xs leading-relaxed text-slate-500">{route.description}</p>
    </button>
  );
}
