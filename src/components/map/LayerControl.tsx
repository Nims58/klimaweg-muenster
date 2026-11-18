import { Layers } from "lucide-react";
import type { LayerId } from "@/types";
import { MAP_LAYERS } from "@/data/sampleData";
import { Toggle } from "@/components/ui/Toggle";
import { Chip } from "@/components/ui/Chip";
import { cn } from "@/lib/utils";

interface LayerControlProps {
  visibility: Record<LayerId, boolean>;
  onToggle: (id: LayerId) => void;
  className?: string;
}

/**
 * Compact map layer control panel.
 *
 * Toggles each sample layer's visibility on the map. Placeholder layers are
 * clearly labelled. Rendered as a floating panel over the map (desktop) or
 * inside a collapsed control (mobile).
 */
export function LayerControl({ visibility, onToggle, className }: LayerControlProps) {
  return (
    <div
      className={cn(
        "w-56 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-float backdrop-blur-sm",
        className,
      )}
      role="group"
      aria-label="Map layers"
    >
      <div className="mb-2 flex items-center gap-2">
        <Layers className="h-4 w-4 text-slate-500" aria-hidden />
        <h3 className="text-sm font-semibold text-slate-800">Layers</h3>
      </div>

      <div className="space-y-1">
        {MAP_LAYERS.map((layer) => (
          <div key={layer.id} className="py-0.5">
            <Toggle
              checked={visibility[layer.id]}
              onChange={() => onToggle(layer.id)}
              label={layer.label}
            />
            <p className="mt-0.5 mb-1 flex items-center gap-1.5 pl-0 text-[11px] leading-tight text-slate-500">
              {layer.description}
              {layer.isPlaceholder && (
                <Chip tone="neutral" className="px-1.5 py-0 text-[10px]">
                  {/* sample */}
                </Chip>
              )}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
