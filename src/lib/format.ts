/**
 * Small formatting helpers used across the UI.
 */

/** Format metres as "2.4 km" or "850 m". */
export function formatDistance(metres: number): string {
  if (metres >= 1000) {
    return `${(metres / 1000).toFixed(1).replace(/\.0$/, "")} km`;
  }
  return `${Math.round(metres)} m`;
}

/** Format minutes as "12 min". */
export function formatMinutes(min: number): string {
  return `${Math.round(min)} min`;
}

/**
 * Format a duration delta as "+3 min" or "-1 min" or "±0 min".
 * Used for the detour indicator on route cards.
 */
export function formatDelta(min: number): string {
  const rounded = Math.round(min);
  if (rounded === 0) return "±0 min";
  return `${rounded > 0 ? "+" : "−"}${Math.abs(rounded)} min`;
}

/** Format a 0–1 ratio as a percentage string. */
export function formatPercent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
}

/** Format a 0–100 score. */
export function formatScore(score: number): string {
  return `${Math.round(score)} / 100`;
}
