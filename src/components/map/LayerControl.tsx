import { useState } from "react";
import { Layers, X } from "lucide-react";
import type { LayerId, MapLayer } from "@/types";
import { MAP_LAYERS } from "@/data/sampleData";
import { Chip } from "@/components/ui/Chip";
import { cn } from "@/lib/utils";

interface LayerControlProps {
  visibility: Record<LayerId, boolean>;
  onToggle: (id: LayerId) => void;
  className?: string;
}

/**
 * Small legend swatch for a layer, matching how it is rendered on the map
 * (line / point / polygon) using the layer's configured colour.
 */
function LegendSwatch({ layer }: { layer: MapLayer }) {
  const legend = layer.legend;
  if (!legend) return null;
  const color = legend.color;

  if (legend.type === "line") {
    return (
      <svg width="26" height="10" aria-hidden className="shrink-0">
        <line x1="1" y1="5" x2="25" y2="5" stroke={color} strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }
  if (legend.type === "point") {
    return (
      <svg width="14" height="14" aria-hidden className="shrink-0">
        <circle cx="7" cy="7" r="5" fill={color} stroke="white" strokeWidth="1.5" />
      </svg>
    );
  }
  // polygon
  return (
    <svg width="14" height="14" aria-hidden className="shrink-0">
      <rect x="2" y="2" width="10" height="10" rx="1" fill={color} stroke="#94a3b8" strokeWidth="1" />
    </svg>
  );
}

/**
 * Collapsible map layer control panel.
 *
 * Collapsed: a single layer-stacked icon button in the top-left corner.
 * Expanded: a panel listing each layer with a toggle to show/hide it on the
 * map. Placeholder layers are clearly labelled.
 */
export function LayerControl({ visibility, onToggle, className }: LayerControlProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className={cn("relative", className)}>
      {/* Collapsed trigger: layer-stacked icon button */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="map-layers-panel"
        aria-label={open ? "Hide map layers" : "Show map layers"}
        title="Layers"
        className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-panel hover:bg-slate-50"
      >
        <Layers className="h-5 w-5" aria-hidden />
      </button>

      {/* Expanded panel */}
      {open && (
        <div
          id="map-layers-panel"
          className="absolute left-0 top-12 w-64 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-float backdrop-blur-sm"
          role="group"
          aria-label="Map layers"
        >
          <div className="mb-1 flex items-center justify-end">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close layers panel"
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>

          <div className="space-y-2">
            {MAP_LAYERS.map((layer) => (
              <div key={layer.id}>
                <label className="flex cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={visibility[layer.id]}
                    onChange={() => onToggle(layer.id)}
                    className="h-4 w-4 shrink-0 rounded border-slate-300 accent-brand-600 focus:ring-2 focus:ring-brand-500 focus:ring-offset-0"
                  />
                  <span className="text-sm text-slate-700">{layer.label}</span>
                  <span className="ml-auto">
                    <LegendSwatch layer={layer} />
                  </span>
                </label>
                <p className="mt-0.5 flex items-center gap-1.5 pl-6 text-[11px] leading-tight text-slate-500">
                  {layer.description}
                  {layer.isPlaceholder && (
                    <Chip tone="neutral" className="px-1.5 py-0 text-[10px]">
                      sample
                    </Chip>
                  )}
                </p>
              </div>
            ))}
          </div>

          {/* Route / marker legend (not tied to a toggleable layer) */}
          <div className="mt-2 border-t border-slate-100 pt-2">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Route
            </p>
            <ul className="space-y-1.5">
              <li className="flex items-center gap-2">
                <svg width="26" height="10" aria-hidden className="shrink-0">
                  <line x1="1" y1="5" x2="25" y2="5" stroke="#2a7d4f" strokeWidth="4" strokeLinecap="round" />
                </svg>
                <span className="text-xs text-slate-600">Selected route</span>
              </li>
              <li className="flex items-center gap-2">
                <svg width="14" height="14" aria-hidden className="shrink-0">
                  <circle cx="7" cy="7" r="5" fill="#059669" stroke="white" strokeWidth="2" />
                </svg>
                <span className="text-xs text-slate-600">Start</span>
              </li>
              <li className="flex items-center gap-2">
                <svg width="14" height="14" aria-hidden className="shrink-0">
                  <circle cx="7" cy="7" r="5" fill="#1e293b" stroke="white" strokeWidth="2" />
                </svg>
                <span className="text-xs text-slate-600">Destination</span>
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
