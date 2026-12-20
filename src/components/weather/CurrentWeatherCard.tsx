import { Cloud, CloudRain, CloudSun, Loader2, Sun, Thermometer, Wind } from "lucide-react";
import type { CurrentWeather } from "@/lib/weather";

interface CurrentWeatherCardProps {
  weather: CurrentWeather | null;
  loading: boolean;
  error: string | null;
}

/** Map an OpenWeather icon code to a lucide icon. */
function weatherIcon(code: string) {
  const c = code.toLowerCase();
  if (c.startsWith("01")) return Sun;
  if (c.startsWith("02") || c.startsWith("03") || c.startsWith("04")) return CloudSun;
  if (c.startsWith("09") || c.startsWith("10")) return CloudRain;
  if (c.startsWith("11")) return CloudRain;
  if (c.startsWith("13")) return Cloud;
  return Cloud;
}

/** Convert a wind direction in degrees to a compass point (e.g. 315 → "NW"). */
function windDirection(deg: number): string {
  if (!Number.isFinite(deg)) return "—";
  const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const idx = Math.round(deg / 45) % 8;
  return points[idx];
}

/**
 * Live current-weather card for the sidebar.
 *
 * Shows temperature, condition, wind and humidity for Münster.
 */
export function CurrentWeatherCard({
  weather,
  loading,
  error,
}: CurrentWeatherCardProps) {
  if (loading && !weather) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        Loading current weather…
      </div>
    );
  }

  if (error && !weather) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-800">
        Could not load current weather.
      </div>
    );
  }

  if (!weather) return null;

  const Icon = weatherIcon(weather.icon);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
            <Icon className="h-6 w-6" aria-hidden />
          </span>
          <div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-semibold tracking-tight text-slate-900">
                {Math.round(weather.temperature)}°
              </span>
              <span className="text-sm text-slate-500">C</span>
            </div>
            <p className="text-xs capitalize text-slate-500">
              {weather.description || weather.condition}
            </p>
          </div>
        </div>

        <div className="text-right text-xs text-slate-500">
          <p className="flex items-center justify-end gap-1">
            <Thermometer className="h-3.5 w-3.5" aria-hidden />
            Feels like {Math.round(weather.feelsLike)}°
          </p>
          <p className="mt-1 flex items-center justify-end gap-1">
            <Wind className="h-3.5 w-3.5" aria-hidden />
            {Math.round(weather.windSpeed * 3.6)} km/h {windDirection(weather.windDeg)}
          </p>
        </div>
      </div>
    </div>
  );
}
