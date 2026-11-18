import { Clock } from "lucide-react";
import type { DepartureTime } from "@/types";
import { cn } from "@/lib/utils";

interface DepartureTimeSelectorProps {
  value: DepartureTime;
  onChange: (value: DepartureTime) => void;
}

/**
 * Departure time selector. Defaults to "Leave now" with an option to pick a
 * specific time. (Times are not used by the mock routing yet, but the state
 * is captured for the future backend.)
 */
export function DepartureTimeSelector({ value, onChange }: DepartureTimeSelectorProps) {
  const isNow = value.kind === "now";

  return (
    <div>
      <label htmlFor="departure-time" className="mb-1.5 block text-xs font-medium text-slate-600">
        Departure time
      </label>
      <div className="flex items-center gap-2">
        <div
          className={cn(
            "flex h-11 flex-1 items-center gap-2 rounded-lg border bg-white px-3",
            isNow ? "border-slate-300" : "border-brand-500 ring-1 ring-brand-500",
          )}
        >
          <Clock className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
          {isNow ? (
            <span className="text-sm font-medium text-slate-800">Leave now</span>
          ) : (
            <span className="text-sm font-medium text-slate-800">{value.time}</span>
          )}
        </div>
        {!isNow && (
          <input
            id="departure-time"
            type="time"
            value={value.time}
            onChange={(e) => onChange({ kind: "time", time: e.target.value })}
            className="h-11 w-[6.5rem] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none focus-visible:border-brand-500 focus-visible:ring-1 focus-visible:ring-brand-500"
            aria-label="Select departure time"
          />
        )}
        <button
          type="button"
          onClick={() => onChange({ kind: "now" })}
          className={cn(
            "h-11 rounded-lg border px-3 text-sm font-medium transition-colors",
            isNow
              ? "border-brand-500 bg-brand-50 text-brand-700"
              : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50",
          )}
          aria-pressed={isNow}
        >
          Now
        </button>
      </div>
    </div>
  );
}
