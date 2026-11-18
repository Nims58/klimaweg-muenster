import { ArrowUpDown } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { Place } from "@/types";
import { LocationInput } from "./LocationInput";

interface RoutePlanningPanelProps {
  origin: Place | null;
  destination: Place | null;
  onOriginChange: (p: Place | null) => void;
  onDestinationChange: (p: Place | null) => void;
  onSwap: () => void;
  onUseMyLocation: () => void;
}

/**
 * Origin/destination inputs with a swap control.
 * Uses live Nominatim (OSM) geocoding for place suggestions.
 */
export function RoutePlanningPanel({
  origin,
  destination,
  onOriginChange,
  onDestinationChange,
  onSwap,
  onUseMyLocation,
}: RoutePlanningPanelProps) {
  return (
    <div>
      <div className="space-y-3">
        <LocationInput
          label="Starting point"
          value={origin}
          onChange={onOriginChange}
          placeholder="Enter starting point"
          variant="origin"
          onUseMyLocation={onUseMyLocation}
        />
        <LocationInput
          label="Destination"
          value={destination}
          onChange={onDestinationChange}
          placeholder="Where do you want to go?"
          variant="destination"
        />
      </div>

      <div className="mt-2 flex items-center justify-end">
        <Button
          variant="ghost"
          size="sm"
          onClick={onSwap}
          aria-label="Swap starting point and destination"
          title="Swap origin and destination"
        >
          <ArrowUpDown className="h-4 w-4" aria-hidden />
          Swap
        </Button>
      </div>
    </div>
  );
}
