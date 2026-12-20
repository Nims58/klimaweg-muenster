import { Route, ScenarioId } from "@/types";
import { formatDistance } from "@/lib/format";
import { cn } from "@/lib/utils";

interface RouteSummaryProps {
  route: Route;
  scenario: ScenarioId;
  /** Standard (fastest) route, used as a baseline for distance comparison. */
  standardRoute?: { distanceM: number } | null;
}

/**
 * Compact route summary: shows the distance of the active route. When a
 * standard (fastest) baseline is available and the active route is not the
 * standard one, it also shows how much longer/shorter the route is compared
 * with the standard route.
 */
export function RouteSummary({ route, scenario, standardRoute }: RouteSummaryProps) {
  const isStandard = scenario === "fastest";
  const deltaM = standardRoute ? route.distanceM - standardRoute.distanceM : null;
  const showDelta = !isStandard && deltaM != null && Math.abs(deltaM) >= 1;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
      <div className="flex items-baseline gap-2">
        <span className="text-2xl font-semibold tracking-tight text-slate-900">
          {formatDistance(route.distanceM)}
        </span>
        <span className="text-sm text-slate-500">distance</span>
      </div>

      {showDelta && (
        <p
          className={cn(
            "mt-2 border-t border-slate-100 pt-2 text-xs font-medium",
            deltaM! > 0 ? "text-amber-700" : "text-emerald-700",
          )}
        >
          {deltaM! > 0 ? "+" : "−"}
          {formatDistance(Math.abs(deltaM))} vs Standard Route
        </p>
      )}
    </div>
  );
}
