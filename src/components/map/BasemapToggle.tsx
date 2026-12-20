import { Map, Satellite } from "lucide-react";
import type { BasemapId } from "@/config/map";
import { cn } from "@/lib/utils";

interface BasemapToggleProps {
  /** The currently active basemap. */
  basemap: BasemapId;
  /** Called when the user clicks the toggle to switch basemaps. */
  onToggle: () => void;
  className?: string;
}

/** Order the single toggle cycles through when clicked. */
const CYCLE: BasemapId[] = ["osm", "satellite"];

/**
 * Compact basemap switcher button.
 *
 * Matches the size and styling of the zoom in / zoom out / return-to-study-area
 * controls (40×40px). Instead of the native `arcgis-basemap-toggle` mini-map
 * thumbnails, it shows a single icon representing the basemap you'll switch to
 * (OSM ↔ satellite).
 */
export function BasemapToggle({ basemap, onToggle, className }: BasemapToggleProps) {
  const next = CYCLE[(CYCLE.indexOf(basemap) + 1) % CYCLE.length];
  const Icon = next === "satellite" ? Satellite : Map;
  const label =
    next === "satellite"
      ? "Switch to satellite basemap"
      : "Switch to OSM basemap";

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      title={label}
      className={cn(
        "flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-panel hover:bg-slate-50",
        className,
      )}
    >
      <Icon className="h-5 w-5" aria-hidden />
    </button>
  );
}
