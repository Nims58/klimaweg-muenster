import { Lightbulb, ShieldAlert } from "lucide-react";
import type { Route, ScenarioId } from "@/types";
import { getScenario } from "@/data/weatherScenarios";
import { cn } from "@/lib/utils";

interface RouteExplanationProps {
  route: Route;
  scenario: ScenarioId;
}

/**
 * "Why this route?" – explains the selected route for the active scenario.
 * Updates with both the selected route and the scenario, and always reminds
 * the user these are model-based comparisons, not safety guarantees.
 */
export function RouteExplanation({ route, scenario }: RouteExplanationProps) {
  const explanation = route.explanation[scenario];
  const scenarioInfo = getScenario(scenario);

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="mb-2 flex items-center gap-2">
        <Lightbulb className="h-4 w-4 text-brand-600" aria-hidden />
        <h3 className="text-sm font-semibold text-slate-800">Why this route?</h3>
      </div>

      <p className={cn("mb-2 text-sm font-medium", scenarioInfo.accent.text)}>
        {explanation.title}
      </p>

      <ul className="space-y-1.5">
        {explanation.bullets.map((bullet, i) => (
          <li key={i} className="flex gap-2 text-sm leading-relaxed text-slate-600">
            <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400" />
            {bullet}
          </li>
        ))}
      </ul>

      <p className="mt-3 flex items-start gap-1.5 border-t border-slate-200 pt-3 text-[11px] leading-relaxed text-slate-500">
        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        Model-based comparison, not a guarantee of safety. Always check current
        road conditions.
      </p>
    </div>
  );
}
