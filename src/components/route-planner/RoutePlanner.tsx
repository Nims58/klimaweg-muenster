import { useCallback, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { AppApi } from "@/hooks/useApp";
import type { Place } from "@/types";
import { RoutePlanningPanel } from "./RoutePlanningPanel";
import { DepartureTimeSelector } from "./DepartureTimeSelector";
import { WeatherScenarioSelector } from "./WeatherScenarioSelector";
import { RouteResults } from "@/components/route-results/RouteResults";
import { RouteExplanation } from "@/components/route-results/RouteExplanation";
import { Button } from "@/components/ui/Button";
import { reverseGeocode } from "@/lib/geocode";

/**
 * Composite route-planning panel.
 *
 * Stacks (top to bottom):
 *  1. Origin / destination inputs (live Nominatim geocoding) + swap
 *  2. Departure time
 *  3. Weather scenario selector
 *  4. Route comparison results (with BRouter loading/error states)
 *  5. "Why this route?" explanation
 *  6. Reset action
 *
 * Used in the desktop sidebar and inside the mobile bottom sheet.
 */
export function RoutePlanner({ app }: { app: AppApi }) {
  const {
    state,
    routes,
    setOrigin,
    setDestination,
    setScenario,
    setDepartureTime,
    selectRoute,
    swapOriginDestination,
    reset,
    routeLoading,
    routeError,
    isUsingBrouter,
  } = app;

  const [geoStatus, setGeoStatus] = useState<"idle" | "locating" | "error">("idle");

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
      {/* 1. Origin / destination */}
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

      {/* 2. Departure time */}
      {/* <section aria-labelledby="planner-time-heading">
        <h2 id="planner-time-heading" className="sr-only">
          Departure time
        </h2>
        <DepartureTimeSelector value={state.departureTime} onChange={setDepartureTime} />
      </section> */}

      {/* 3. Weather scenario */}
      <section aria-labelledby="planner-scenario-heading">
        <h2 id="planner-scenario-heading" className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Weather scenario
        </h2>
        <WeatherScenarioSelector value={state.scenario} onChange={setScenario} />
      </section>

      {/* 4. Route results (with BRouter status) */}
      <section aria-labelledby="planner-results-heading">
        <h2 id="planner-results-heading" className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Compare routes
        </h2>
        <RouteResults
          fastest={routes.fastest}
          weatherAdapted={routes.weatherAdapted}
          selectedRouteId={state.selectedRouteId}
          onSelectRoute={selectRoute}
          scenario={state.scenario}
          loading={routeLoading}
          error={routeError}
          isUsingBrouter={isUsingBrouter}
        />
      </section>

      {/* 5. Why this route? */}
      <RouteExplanation route={routes.selected} scenario={state.scenario} />

      {/* 6. Reset */}
      <div className="flex justify-center">
        <Button variant="outline" size="sm" onClick={reset}>
          <RotateCcw className="h-4 w-4" aria-hidden />
          Reset to defaults
        </Button>
      </div>
    </div>
  );
}
