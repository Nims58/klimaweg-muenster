import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { APP_NAME, APP_LOCATION_LABEL, APP_VERSION, STUDY_AREA } from "@/config/map";
import { Button } from "@/components/ui/Button";

/**
 * Lightweight about dialog (accessible, keyboard dismissible).
 * Clearly states this is a research prototype with illustrative data.
 */
export function AboutDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    closeRef.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-title"
        className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-float sm:rounded-2xl"
      >
        <div className="mb-3 flex items-start justify-between gap-4">
          <h2 id="about-title" className="text-lg font-semibold text-slate-900">
            {APP_NAME}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="space-y-3 text-sm leading-relaxed text-slate-600">
          <p>
            {APP_NAME} is a research (prototype) for a weather-adaptive bicycle
            route-planning WebGIS for {APP_LOCATION_LABEL}.
          </p>
          {/* <p>
            <strong className="text-slate-800">Study area:</strong> {STUDY_AREA.label} —
            covering Münster Hauptbahnhof, the Altstadt, the Promenade, the Aasee
            and the University quarter.
          </p> */}
          <p>
            className=0"Prototype note: routes,
            distances, times and environmental indicators shown here are{" "}
            <em>sample data</em>. A Python backend (OSMnx / GeoPandas / Shapely / NetworkX) will
            provide real weather-weighted routing in later stages.
          </p>
          {/* <p className="text-xs text-slate-500">
            Version {APP_VERSION} · MSc Geoinformatics course project
          </p> */}
        </div>

        <div className="mt-5 flex justify-end">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
