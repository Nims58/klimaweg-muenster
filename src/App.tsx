import { useEffect, useState } from "react";
import { AppHeader } from "@/components/layout/AppHeader";
import { AboutDialog } from "@/components/layout/AboutDialog";
import { BottomSheet } from "@/components/layout/BottomSheet";
import { RoutePlanner } from "@/components/route-planner/RoutePlanner";
import { WeatherWiseMap } from "@/components/map/WeatherWiseMap";
import { getScenario } from "@/data/weatherScenarios";
import { useApp } from "@/hooks/useApp";
import { DEFAULT_BASEMAP_ID, type BasemapId } from "@/config/map";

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
  const [basemap, setBasemap] = useState<BasemapId>(DEFAULT_BASEMAP_ID);

  const { state, routes, originPosition, destinationPosition, toggleLayer, routeLoading, coolRouteLoading } =
    app;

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
            selectedRouteGeometry={routes?.geometry ?? null}
            originPosition={originPosition}
            destinationPosition={destinationPosition}
            layerVisibility={state.layerVisibility}
            onToggleLayer={toggleLayer}
            basemap={basemap}
            onBasemapChange={setBasemap}
            routeLoading={routeLoading || coolRouteLoading}
          />
        </main>

        {/* ---------------------------------------------------------- */}
        {/* Mobile bottom sheet (hidden on desktop)                     */}
        {/* ---------------------------------------------------------- */}
        <div className="md:hidden">
          <BottomSheet
            active={!!originPosition && !!destinationPosition}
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
