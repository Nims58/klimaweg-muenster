import { useCallback, useState } from "react";
import { AlertTriangle, Loader2, RotateCcw } from "lucide-react";
import type { AppApi } from "@/hooks/useApp";
import type { Place } from "@/types";
import { RoutePlanningPanel } from "./RoutePlanningPanel";
import { WeatherScenarioSelector } from "./WeatherScenarioSelector";
import { HourSelector } from "./HourSelector";
import { RouteExplanation } from "@/components/route-results/RouteExplanation";
import { RouteSummary } from "@/components/route-results/RouteSummary";
import { CurrentWeatherCard } from "@/components/weather/CurrentWeatherCard";
import { useWeather } from "@/hooks/useWeather";
import { Button } from "@/components/ui/Button";
import { reverseGeocode, isWithinStudyArea } from "@/lib/geocode";

/**
 * Composite route-planning panel.
 *
 * Stacks (top to bottom):
 *  1. Current weather (live DWD conditions)
 *  2. Origin / destination inputs (live Nominatim geocoding) + swap
 *  3. Departure hour (cool route shade weighting)
 *  4. Weather scenario selector
 *  5. Route summary (distance + comparison)
 *  6. Route status (with BRouter loading/error states)
 *  7. "Why this route?" explanation
 *  8. Reset action
 *
 * Used in the desktop sidebar and inside the mobile bottom sheet.
 */
export function RoutePlanner({ app }: { app: AppApi }) {
  const {
    state,
    routes,
    standardRoute,
    setOrigin,
    setDestination,
    setScenario,
    setHour,
    swapOriginDestination,
    reset,
    routeLoading,
    routeError,
    coolRouteLoading,
    coolRouteNotFound,
  } = app;

  const { weather, loading: weatherLoading, error: weatherError } = useWeather();

  const [geoStatus, setGeoStatus] = useState<"idle" | "locating" | "error">("idle");

  // Show the route status section only while there is transient feedback
  // (loading / error). Static descriptive text is handled by the
  // "Why this route?" card instead.
  const showRouteStatus = routeLoading || routeError || coolRouteLoading || coolRouteNotFound;

  const handleUseMyLocation = useCallback(async () => {
    if (!navigator.geolocation) {
      setGeoStatus("error");
      alert("Geolocation is not supported by your browser.");
      return;
    }

    setGeoStatus("locating");
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 60000,
        });
      });

      const { latitude, longitude } = pos.coords;
      // Only allow points inside the study area (project scope).
      if (!isWithinStudyArea([longitude, latitude])) {
        setGeoStatus("error");
        alert(
          "Your location is outside the Münster study area. Please enter a point within the study area.",
        );
        setGeoStatus("idle");
        return;
      }
      // Reverse geocode to get a place name
      const place = await reverseGeocode(longitude, latitude);
      const originPlace: Place = place
        ? { id: place.id, name: place.name, position: [longitude, latitude] }
        : { id: "my-location", name: "My location", position: [longitude, latitude] };

      setOrigin(originPlace);
      setGeoStatus("idle");
    } catch {
      setGeoStatus("error");
      alert("Could not determine your location. Please enter it manually.");
      setGeoStatus("idle");
    }
  }, [setOrigin]);

  return (
    <div className="space-y-5">
      {/* 1. Current weather (live conditions) */}
      <section aria-labelledby="planner-weather-heading">
        <h2 id="planner-weather-heading" className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Current weather
        </h2>
        <CurrentWeatherCard
          weather={weather}
          loading={weatherLoading}
          error={weatherError}
        />
      </section>

      {/* 2. Origin / destination */}
      <section aria-labelledby="planner-routes-heading">
        <h2 id="planner-routes-heading" className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Route
        </h2>
        <RoutePlanningPanel
          origin={state.origin}
          destination={state.destination}
          onOriginChange={setOrigin}
          onDestinationChange={setDestination}
          onSwap={swapOriginDestination}
          onUseMyLocation={handleUseMyLocation}
        />
        {geoStatus === "locating" && (
          <p className="mt-1 text-xs text-brand-700" role="status">
            Locating…
          </p>
        )}
      </section>

      {/* 3. Departure hour (cool route shade weighting) */}
      {state.scenario === "cool" && (
        <section aria-labelledby="planner-hour-heading">
          <h2 id="planner-hour-heading" className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Departure hour
          </h2>
          <HourSelector value={state.hour} onChange={setHour} />
        </section>
      )}

      {/* 4. Weather scenario */}
      <section aria-labelledby="planner-scenario-heading">
        <h2 id="planner-scenario-heading" className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Weather scenario
        </h2>
        <WeatherScenarioSelector value={state.scenario} onChange={setScenario} />
      </section>

      {/* 5. Route summary (distance + comparison) */}
      {routes && (
        <section aria-labelledby="planner-summary-heading">
          <h2 id="planner-summary-heading" className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Route summary
          </h2>
          <RouteSummary
            route={routes}
            scenario={state.scenario}
            standardRoute={standardRoute}
          />
        </section>
      )}

      {/* 6. Route status (transient loading/error feedback only) */}
      {showRouteStatus && (
        <section aria-labelledby="planner-results-heading">
          <h2 id="planner-results-heading" className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Route
          </h2>
          <RouteStatus
            loading={routeLoading}
            error={routeError}
            coolLoading={coolRouteLoading}
            coolNotFound={coolRouteNotFound}
          />
        </section>
      )}

      {/* 7. Why this route? */}
      {routes && <RouteExplanation route={routes} scenario={state.scenario} />}

      {/* 8. Reset */}
      <div className="flex justify-center">
        <Button variant="outline" size="sm" onClick={reset}>
          <RotateCcw className="h-4 w-4" aria-hidden />
          Reset to defaults
        </Button>
      </div>
    </div>
  );
}

/**
 * Compact route status line: shows transient loading / error feedback only.
 * Static descriptive text is intentionally omitted — the "Why this route?"
 * card carries the explanation for the active scenario.
 */
function RouteStatus({
  loading,
  error,
  coolLoading,
  coolNotFound,
}: {
  loading: boolean;
  error: string | null;
  coolLoading: boolean;
  coolNotFound: boolean;
}) {
  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-sm text-brand-700">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        Computing route via BRouter…
      </div>
    );
  }

  if (coolLoading) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-sm text-brand-700">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        Optimising route for shade on the real bike network…
      </div>
    );
  }

  if (coolNotFound) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          A shade-optimised route could not be computed for this trip on the
          real bike network. Try a different route or check the network coverage.
        </span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>{error}</span>
      </div>
    );
  }

  return null;
}
