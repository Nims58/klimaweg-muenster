import { useEffect, useState } from "react";
import { fetchCurrentWeather, suggestScenario, type CurrentWeather } from "@/lib/weather";
import type { ScenarioId } from "@/types";

export interface WeatherState {
  weather: CurrentWeather | null;
  loading: boolean;
  error: string | null;
  /** Scenario suggested from the current conditions. */
  suggestedScenario: ScenarioId | null;
}

/**
 * Fetch live weather for Münster and derive a suggested routing scenario.
 *
 * Refreshes on mount and every `refreshMs` (default 10 minutes). The
 * suggested scenario is only meaningful once weather has loaded.
 */
export function useWeather(refreshMs = 10 * 60 * 1000): WeatherState {
  const [weather, setWeather] = useState<CurrentWeather | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchCurrentWeather(controller.signal);
        if (cancelled) return;
        setWeather(data);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Could not load weather.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    const interval = setInterval(load, refreshMs);

    return () => {
      cancelled = true;
      controller.abort();
      clearInterval(interval);
    };
  }, [refreshMs]);

  return {
    weather,
    loading,
    error,
    suggestedScenario: weather ? suggestScenario(weather) : null,
  };
}
