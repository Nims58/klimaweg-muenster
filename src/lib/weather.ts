import type { ScenarioId } from "@/types";

/**
 * Live weather client.
 *
 * Currently reads hourly observations from the DWD (Deutscher Wetterdienst)
 * OpenData portal for the Münster/Osnabrück station (ID 10315). DWD does not
 * send CORS headers, so in development the request is proxied through Vite
 * (see the `/dwd` proxy in vite.config.ts).
 *
 * The previous OpenWeather implementation is kept below (commented out) so it
 * can be swapped back in for comparison. Note: the OpenWeather API key is
 * exposed in the browser bundle; for production it must be proxied through a
 * backend.
 */

/** DWD hourly observation CSV for the Münster/Osnabrück station (ID 10315). */
const DWD_URL = "/dwd/weather/weather_reports/poi/10315-BEOB.csv";

/** Live weather conditions for a location. */
export interface CurrentWeather {
  /** Temperature in °C. */
  temperature: number;
  /** "Feels like" temperature in °C. */
  feelsLike: number;
  /** Short condition, e.g. "Clear", "Rain". */
  condition: string;
  /** Longer description, e.g. "clear sky". */
  description: string;
  /** OpenWeather icon code (e.g. "01d"). */
  icon: string;
  /** Relative humidity, 0–100 %. */
  humidity: number;
  /** Wind speed in m/s. */
  windSpeed: number;
  /** Wind direction in degrees (0–360). */
  windDeg: number;
  /** Atmospheric pressure in hPa. */
  pressure: number;
  /** Unix timestamp (seconds) of the observation. */
  updatedAt: number;
}

/**
 * Fetch current weather for Münster.
 * @throws if the request fails.
 */
export async function fetchCurrentWeather(
  signal?: AbortSignal,
): Promise<CurrentWeather> {
  const res = await fetch(DWD_URL, { signal });
  if (!res.ok) {
    throw new Error(`DWD weather request failed (${res.status}).`);
  }

  const text = await res.text();
  return parseDwdCsv(text);
}

/**
 * Parse the DWD hourly observation CSV (station 10315).
 *
 * The file has three header rows (English parameter names, units, German
 * labels) followed by data rows. The first data row is the most recent hour.
 * Values use a comma as the decimal separator and `---` for missing values.
 */
function parseDwdCsv(text: string): CurrentWeather {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  // Skip the three header rows; the first data row is the current hour.
  const row = lines[3];
  if (!row) {
    throw new Error("DWD weather data is empty.");
  }

  const cols = row.split(";");
  const num = (idx: number): number => {
    const raw = cols[idx]?.trim();
    if (!raw || raw === "---") return NaN;
    return parseFloat(raw.replace(",", "."));
  };

  const temperature = num(9);
  const humidity = num(37);
  const windSpeedKmh = num(23);
  const windDeg = num(22);
  const pressure = num(36);
  const wwCode = num(35);

  const { condition, description, icon } = mapWwCode(wwCode);

  return {
    temperature: Number.isFinite(temperature) ? temperature : 0,
    feelsLike: Number.isFinite(temperature) ? temperature : 0,
    condition,
    description,
    icon,
    humidity: Number.isFinite(humidity) ? humidity : 0,
    windSpeed: Number.isFinite(windSpeedKmh) ? windSpeedKmh / 3.6 : 0,
    windDeg: Number.isFinite(windDeg) ? windDeg : 0,
    pressure: Number.isFinite(pressure) ? pressure : 0,
    updatedAt: parseDwdTimestamp(cols[0], cols[1]),
  };
}

/**
 * Parse the DWD date/time columns into a Unix timestamp (seconds).
 * Date format is `DD.MM.YY` and time is `HH:MM` (UTC).
 */
function parseDwdTimestamp(dateStr: string | undefined, timeStr: string | undefined): number {
  if (!dateStr || !timeStr) return Math.floor(Date.now() / 1000);
  const [dd, mm, yy] = dateStr.trim().split(".").map(Number);
  const [hh, mi] = timeStr.trim().split(":").map(Number);
  if (!dd || !mm || !yy || !hh || !mi) return Math.floor(Date.now() / 1000);
  const year = yy < 100 ? 2000 + yy : yy;
  return Math.floor(Date.UTC(year, mm - 1, dd, hh, mi) / 1000);
}

/**
 * Map a WMO present-weather (ww) code to a condition string, description and
 * icon code. The condition string is chosen so that `suggestScenario()` still
 * recognises thunderstorm / rain / drizzle / clear / clouds.
 */
function mapWwCode(ww: number): { condition: string; description: string; icon: string } {
  if (!Number.isFinite(ww)) {
    return { condition: "Unknown", description: "Unknown", icon: "" };
  }

  // Thunderstorm (ww 95–99)
  if (ww >= 95) {
    return { condition: "Thunderstorm", description: "Thunderstorm", icon: "11d" };
  }
  // Rain (ww 51–67, 80–82)
  if ((ww >= 51 && ww <= 67) || (ww >= 80 && ww <= 82)) {
    return { condition: "Rain", description: "Rain", icon: "10d" };
  }
  // Drizzle (ww 50, 53–57)
  if (ww === 50 || (ww >= 53 && ww <= 57)) {
    return { condition: "Drizzle", description: "Drizzle", icon: "09d" };
  }
  // Snow (ww 70–79, 85–86)
  if ((ww >= 70 && ww <= 79) || (ww >= 85 && ww <= 86)) {
    return { condition: "Snow", description: "Snow", icon: "13d" };
  }
  // Fog / mist (ww 45, 48)
  if (ww === 45 || ww === 48) {
    return { condition: "Fog", description: "Fog", icon: "50d" };
  }
  // Clear sky (ww 0)
  if (ww === 0) {
    return { condition: "Clear", description: "Clear sky", icon: "01d" };
  }
  // Partly cloudy / cloudy (ww 1–3)
  if (ww >= 1 && ww <= 3) {
    return { condition: "Clouds", description: "Partly cloudy", icon: "02d" };
  }
  // Default
  return { condition: "Clouds", description: "Cloudy", icon: "03d" };
}

/*
 * Previous OpenWeather implementation (kept for comparison).
 *
 * export async function fetchCurrentWeather(
 *   signal?: AbortSignal,
 * ): Promise<CurrentWeather> {
 *   const apiKey = import.meta.env.VITE_OPENWEATHER_API_KEY as string | undefined;
 *   if (!apiKey) {
 *     throw new Error("OpenWeather API key is not configured (VITE_OPENWEATHER_API_KEY).");
 *   }
 *
 *   const params = new URLSearchParams({
 *     lat: String(MUNSTER_CENTER.lat),
 *     lon: String(MUNSTER_CENTER.lon),
 *     appid: apiKey,
 *     units: "metric",
 *   });
 *
 *   const res = await fetch(`${OPENWEATHER_URL}?${params.toString()}`, { signal });
 *   if (!res.ok) {
 *     throw new Error(`OpenWeather request failed (${res.status}).`);
 *   }
 *
 *   const data = await res.json();
 *
 *   return {
 *     temperature: data.main?.temp ?? 0,
 *     feelsLike: data.main?.feels_like ?? data.main?.temp ?? 0,
 *     condition: data.weather?.[0]?.main ?? "Unknown",
 *     description: data.weather?.[0]?.description ?? "",
 *     icon: data.weather?.[0]?.icon ?? "",
 *     humidity: data.main?.humidity ?? 0,
 *     windSpeed: data.wind?.speed ?? 0,
 *     windDeg: data.wind?.deg ?? 0,
 *     pressure: data.main?.pressure ?? 0,
 *     updatedAt: data.dt ?? Math.floor(Date.now() / 1000),
 *   };
 * }
 */

/**
 * Suggest a routing scenario based on current conditions.
 *
 * Bridges live weather to the what-if scenario selector so the app can
 * proactively recommend a route:
 *   - Thunderstorm / heavy rain → Flood-Aware
 *   - Rain / drizzle            → Rain-shade (grip)
 *   - Hot & sunny               → Shade-Aware (cool)
 *   - Strong wind               → Wind-Aware
 *   - Otherwise                 → Standard Route
 */
export function suggestScenario(weather: CurrentWeather): ScenarioId {
  const main = weather.condition.toLowerCase();
  const temp = weather.temperature;

  if (main.includes("thunderstorm")) return "flood";
  if (main.includes("rain") || main.includes("drizzle")) return "grip";
  if (temp >= 25 && (main.includes("clear") || main.includes("clouds"))) return "cool";
  if (weather.windSpeed >= 8) return "wind";
  return "fastest";
}
