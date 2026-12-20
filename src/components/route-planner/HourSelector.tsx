import { Clock } from "lucide-react";
import { SHADE_HOURS, MIN_SHADE_HOUR, MAX_SHADE_HOUR } from "@/lib/shade";
import { cn } from "@/lib/utils";

interface HourSelectorProps {
  value: number;
  onChange: (hour: number) => void;
}

/** Percentage along the slider track for a given hour (0%–100%). */
const pct = (h: number) => ((h - MIN_SHADE_HOUR) / (MAX_SHADE_HOUR - MIN_SHADE_HOUR)) * 100;

/** Labels are shown every two hours so the track doesn't get crowded. */
const LABEL_HOURS = SHADE_HOURS.filter((h) => (h - MIN_SHADE_HOUR) % 2 === 0);

/**
 * Hour selector for the cool route.
 *
 * Lets the user pick the hour (07:00–19:00) used for the shade weighting.
 * The available hours match the hourly shade rasters integrated into the
 * bike network. Defaults to the current hour (clamped to the range).
 *
 * Uses a single slider with a tick for each hour and a label every two hours.
 */
export function HourSelector({ value, onChange }: HourSelectorProps) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label htmlFor="cool-hour" className="text-xs font-medium text-slate-600">
          Departure hour
        </label>
        <span className="flex items-center gap-1 text-xs font-semibold text-brand-700">
          <Clock className="h-3.5 w-3.5" aria-hidden />
          {String(value).padStart(2, "0")}:00
        </span>
      </div>

      <input
        id="cool-hour"
        type="range"
        min={MIN_SHADE_HOUR}
        max={MAX_SHADE_HOUR}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-brand-600"
        aria-label="Select departure hour"
      />

      {/* Tick marks for each hour, with a label every two hours */}
      <div className="relative mt-1 h-6" aria-hidden>
        {SHADE_HOURS.map((h) => (
          <span
            key={`tick-${h}`}
            className={cn(
              "absolute top-0 h-1.5 w-px -translate-x-1/2",
              h === value ? "bg-brand-500" : "bg-slate-300",
            )}
            style={{ left: `${pct(h)}%` }}
          />
        ))}
        {LABEL_HOURS.map((h) => {
          const pos = pct(h);
          // Keep the first and last labels from spilling past the track edges.
          const align =
            pos <= 0 ? "translate-x-0" : pos >= 100 ? "-translate-x-full" : "-translate-x-1/2";
          return (
            <span
              key={`label-${h}`}
              className={cn("absolute top-1.5 whitespace-nowrap text-[10px] text-slate-400", align)}
              style={{ left: `${pos}%` }}
            >
              {String(h).padStart(2, "0")}
            </span>
          );
        })}
      </div>
    </div>
  );
}
