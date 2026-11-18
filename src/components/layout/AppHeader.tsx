import { Bike, CloudSun, Info } from "lucide-react";
import { APP_NAME, APP_LOCATION_LABEL } from "@/config/map";
import { cn } from "@/lib/utils";

/**
 * Application header: brand mark, name and location label, plus a compact
 * "about" action. On desktop it lives at the top of the sidebar; on mobile
 * it spans the top of the screen above the map.
 */
export function AppHeader({
  onAbout,
  className,
}: {
  onAbout?: () => void;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex items-center justify-between gap-3 px-4 py-3",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <BrandMark />
        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold leading-tight text-slate-900">
            {APP_NAME}
          </h1>
          <p className="truncate text-xs text-slate-500">{APP_LOCATION_LABEL}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={onAbout}
        aria-label="About WeatherWise Cycling"
        title="About"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
      >
        <Info className="h-5 w-5" aria-hidden />
      </button>
    </header>
  );
}

function BrandMark() {
  return (
    <div
      aria-hidden
      className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm"
    >
      <Bike className="h-5 w-5" />
      <CloudSun className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full bg-white p-0.5 text-brand-600" />
    </div>
  );
}
