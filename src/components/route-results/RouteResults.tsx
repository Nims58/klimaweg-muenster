// NOTE: The "Fastest Route" / "Weather-Adapted Route" card interface is
// disabled for now (commented out). The Weather Scenario selector is the
// only route choice; the selected scenario drives the map directly.
// Re-enable this component if the route-comparison cards are needed again.
//
// import type { Route, ScenarioId } from "@/types";
// import type { SelectedRouteId } from "@/types";
// import { RouteCard } from "./RouteCard";
// import { AlertTriangle, Loader2 } from "lucide-react";
//
// interface RouteResultsProps {
//   fastest: Route;
//   weatherAdapted: Route;
//   selectedRouteId: SelectedRouteId;
//   onSelectRoute: (id: SelectedRouteId) => void;
//   scenario: ScenarioId;
//   /** True while routes are being fetched from BRouter. */
//   loading?: boolean;
//   /** Error message if the BRouter server is unreachable. */
//   error?: string | null;
//   /** True when real BRouter routes are in use. */
//   isUsingBrouter?: boolean;
// }
//
// /**
//  * Route comparison section: the two route cards (fastest + weather-adapted).
//  * Selecting a card highlights the corresponding route on the map.
//  *
//  * Shows a loading spinner while BRouter routes are being computed,
//  * and a fallback notice when the server is unreachable.
//  */
// export function RouteResults({
//   fastest,
//   weatherAdapted,
//   selectedRouteId,
//   onSelectRoute,
//   scenario,
//   loading = false,
//   error = null,
//   isUsingBrouter = false,
// }: RouteResultsProps) {
//   return (
//     <div role="radiogroup" aria-label="Route options" className="space-y-3">
//       {/* Loading indicator */}
//       {loading && (
//         <div className="flex items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-sm text-brand-700">
//           <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
//           Computing routes via BRouter…
//         </div>
//       )}
//
//       {/* Fallback notice when BRouter is unreachable */}
//       {error && !loading && (
//         <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
//           <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
//           <span>{error}</span>
//         </div>
//       )}
//
//       <RouteCard
//         route={fastest}
//         selected={selectedRouteId === "fastest"}
//         onSelect={() => onSelectRoute("fastest")}
//         fastestRoute={fastest}
//         scenario={scenario}
//       />
//       <RouteCard
//         route={weatherAdapted}
//         selected={selectedRouteId === "weather"}
//         onSelect={() => onSelectRoute("weather")}
//         fastestRoute={fastest}
//         scenario={scenario}
//       />
//
//       <p className="text-[11px] leading-relaxed text-slate-500">
//         {isUsingBrouter
//           ? "Routes computed by BRouter (OSM-based). Environmental indicators are placeholder — shade, surface and hazard analysis is a future backend feature."
//           : "Illustrative sample data — not a computed or validated bicycle route. Start the BRouter server for real routing."}
//       </p>
//     </div>
//   );
// }
