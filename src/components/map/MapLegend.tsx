import { cn } from "@/lib/utils";

/**
 * Small map legend explaining route styling.
 * Distinguishes routes by both colour and dash pattern (not colour alone).
 */
export function MapLegend({
  className,
  showWeatherRoute = true,
}: {
  className?: string;
  showWeatherRoute?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border border-slate-200 bg-white/95 px-3 py-2.5 shadow-panel backdrop-blur-sm",
        className,
      )}
      aria-label="Map legend"
    >
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        Legend
      </p>
      <ul className="space-y-1.5">
        <li className="flex items-center gap-2">
          <svg width="26" height="10" aria-hidden>
            <line x1="1" y1="5" x2="25" y2="5" stroke="#2a7d4f" strokeWidth="4" strokeLinecap="round" />
          </svg>
          <span className="text-xs text-slate-600">Selected route</span>
        </li>
        {showWeatherRoute && (
          <li className="flex items-center gap-2">
            <svg width="26" height="10" aria-hidden>
              <line x1="1" y1="5" x2="25" y2="5" stroke="#64748b" strokeWidth="3" strokeDasharray="6 4" strokeLinecap="round" />
            </svg>
            <span className="text-xs text-slate-600">Alternative route</span>
          </li>
        )}
        <li className="flex items-center gap-2">
          <svg width="14" height="14" aria-hidden>
            <circle cx="7" cy="7" r="5" fill="#059669" stroke="white" strokeWidth="2" />
          </svg>
          <span className="text-xs text-slate-600">Start</span>
        </li>
        <li className="flex items-center gap-2">
          <svg width="14" height="14" aria-hidden>
            <circle cx="7" cy="7" r="5" fill="#1e293b" stroke="white" strokeWidth="2" />
          </svg>
          <span className="text-xs text-slate-600">Destination</span>
        </li>
        <li className="flex items-center gap-2">
          <svg width="26" height="10" aria-hidden>
            <line x1="1" y1="5" x2="25" y2="5" stroke="#0ea5e9" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span className="text-xs text-slate-600">Bicycle network</span>
        </li>
        <li className="flex items-center gap-2">
          <svg width="14" height="14" aria-hidden>
            <rect x="2" y="2" width="10" height="10" rx="1" fill="#86efac" stroke="#22c55e" strokeWidth="1" />
          </svg>
          <span className="text-xs text-slate-600">Tree canopy</span>
        </li>
        <li className="flex items-center gap-2">
          <svg width="14" height="14" aria-hidden>
            <rect x="2" y="2" width="10" height="10" rx="1" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="1" />
          </svg>
          <span className="text-xs text-slate-600">Buildings</span>
        </li>
      </ul>
    </div>
  );
}
