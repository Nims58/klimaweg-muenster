import { useEffect, useState } from "react";
import { AppHeader } from "@/components/layout/AppHeader";
import { AboutDialog } from "@/components/layout/AboutDialog";
import { BottomSheet } from "@/components/layout/BottomSheet";
import { RoutePlanner } from "@/components/route-planner/RoutePlanner";
import { WeatherWiseMap } from "@/components/map/WeatherWiseMap";
import { LayerControl } from "@/components/map/LayerControl";
import { MapLegend } from "@/components/map/MapLegend";
import { getScenario } from "@/data/weatherScenarios";
import { useApp } from "@/hooks/useApp";

/**
 * WeatherWise Cycling — single-page, map-centred WebGIS.
 *
 * Desktop (>= md): fixed left sidebar (planner) + full-bleed map on the right.
 * Mobile (< md):   full-bleed map + collapsible bottom sheet (planner).
 *
 * All state lives in `useApp()` so both layouts share the same data and
 * interactions. The map is rendered once and never rebuilt on state changes.
 */
export default function App() {
  const app = useApp();
  const [aboutOpen, setAboutOpen] = useState(false);

  const { state, routes, originPosition, destinationPosition, toggleLayer } = app;

  const scenarioInfo = getScenario(state.scenario);

  // Keep the map's layer visibility in sync (no-op helper for clarity).
  useEffect(() => {
    // The map reads layerVisibility from state; nothing to do here.
  }, [state.layerVisibility]);

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-surface">
      {/* Mobile top header */}
      <div className="border-b border-slate-200 bg-white md:hidden">
        <AppHeader onAbout={() => setAboutOpen(true)} />
      </div>

      <div className="relative flex min-h-0 flex-1">
        {/* ---------------------------------------------------------- */}
        {/* Desktop sidebar (hidden on mobile)                          */}
        {/* ---------------------------------------------------------- */}
        <aside
          className="hidden w-[380px] shrink-0 flex-col border-r border-slate-200 bg-white md:flex"
          aria-label="Route planning panel"
        >
          <div className="border-b border-slate-200">
            <AppHeader onAbout={() => setAboutOpen(true)} />
          </div>
          <div className="wis-scroll min-h-0 flex-1 overflow-y-auto p-4">
            <RoutePlanner app={app} />
          </div>
        </aside>

        {/* ---------------------------------------------------------- */}
        {/* Map (full-bleed on mobile, fills remaining space on desktop)*/}
        {/* ---------------------------------------------------------- */}
        <main className="relative min-w-0 flex-1">
          <WeatherWiseMap
            selectedRouteGeometry={routes.selected.geometry}
            alternativeRouteGeometry={
              routes.selected.kind === "standard"
                ? routes.weatherAdapted.geometry
                : routes.fastest.geometry
            }
            originPosition={originPosition}
            destinationPosition={destinationPosition}
            layerVisibility={state.layerVisibility}
          />

          {/* Floating map UI (desktop): legend bottom-left, layers top-left */}
          <div className="absolute bottom-4 left-4 z-10 hidden md:block">
            <MapLegend />
          </div>
          <div className="absolute left-4 top-4 z-10 hidden md:block">
            <LayerControl
              visibility={state.layerVisibility}
              onToggle={toggleLayer}
            />
          </div>

          {/* Mobile: a compact "layers" button toggles a sheet of controls */}
          <MobileMapControls
            layerVisibility={state.layerVisibility}
            onToggle={toggleLayer}
          />
        </main>

        {/* ---------------------------------------------------------- */}
        {/* Mobile bottom sheet (hidden on desktop)                     */}
        {/* ---------------------------------------------------------- */}
        <div className="md:hidden">
          <BottomSheet
            summary={
              <span className="flex items-center gap-2">
                <span className="text-xs text-slate-500">Scenario</span>
                <span className="truncate text-sm font-semibold text-brand-700">
                  {scenarioInfo.title}
                </span>
              </span>
            }
          >
            <RoutePlanner app={app} />
          </BottomSheet>
        </div>
      </div>

      <AboutDialog open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  );
}

/**
 * Mobile-only map controls: a layers toggle button + a mini layer panel.
 * Keeps the map usable while the bottom sheet is collapsed.
 */
function MobileMapControls({
  layerVisibility,
  onToggle,
}: {
  layerVisibility: Record<import("@/types").LayerId, boolean>;
  onToggle: (id: import("@/types").LayerId) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="absolute left-4 top-4 z-10 md:hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="mobile-layers"
        className="flex h-11 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 shadow-panel"
      >
        <LayersIcon />
        Layers
      </button>
      {open && (
        <div id="mobile-layers" className="mt-2 w-64">
          <LayerControl visibility={layerVisibility} onToggle={onToggle} />
        </div>
      )}
    </div>
  );
}

function LayersIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 2 2 7l10 5 10-5-10-5Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="m2 17 10 5 10-5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="m2 12 10 5 10-5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
