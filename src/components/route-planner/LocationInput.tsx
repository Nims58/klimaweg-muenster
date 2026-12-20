import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, LocateFixed, MapPin, Navigation, Search, X } from "lucide-react";
import type { Place } from "@/types";
import { cn } from "@/lib/utils";
import { geocodeSearch, isWithinStudyArea, type GeocodeResult } from "@/lib/geocode";

interface LocationInputProps {
  label: string;
  value: Place | null;
  onChange: (place: Place | null) => void;
  /** Placeholder shown when no place is selected. */
  placeholder: string;
  /** Optional "use my location" action. */
  onUseMyLocation?: () => void;
  variant: "origin" | "destination";
}

/**
 * Location input with live Nominatim (OSM) geocoding.
 *
 * As the user types (debounced 400 ms), results are fetched from
 * Nominatim biased to Münster. Selecting a result sets the place.
 * A "Use my location" button (if provided) triggers browser
 * geolocation + reverse geocoding.
 */
export function LocationInput({
  label,
  value,
  onChange,
  placeholder,
  onUseMyLocation,
  variant,
}: LocationInputProps) {
  const [query, setQuery] = useState(value?.name ?? "");
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const wrapRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const Icon = variant === "origin" ? MapPin : Navigation;

  // Keep the text in sync when the value is set externally (e.g. swap/reset).
  useEffect(() => {
    setQuery(value?.name ?? "");
  }, [value?.name]);

  /** Perform a geocoding search (debounced). */
  const doSearch = useCallback(
    (q: string) => {
      // Abort any in-flight request
      abortRef.current?.abort();
      if (q.trim().length < 2) {
        setResults([]);
        setSearching(false);
        return;
      }

      setSearching(true);
      const controller = new AbortController();
      abortRef.current = controller;

      geocodeSearch(q, 6, controller.signal)
        .then((res) => {
          setResults(res);
          setSearching(false);
        })
        .catch((err) => {
          if (err?.name === "AbortError") return;
          setResults([]);
          setSearching(false);
        });
    },
    [],
  );

  /** Debounced search on query change. */
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => doSearch(query), 400);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, doSearch]);

  // Close on outside click.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  // Cleanup abort on unmount.
  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const handleSelect = (result: GeocodeResult) => {
    // Only allow points inside the study area (project scope).
    if (!isWithinStudyArea(result.position)) {
      alert(
        "This point is outside the Münster study area. Please choose a point within the study area.",
      );
      return;
    }
    const place: Place = {
      id: result.id,
      name: result.name,
      position: result.position,
    };
    onChange(place);
    setQuery(result.name);
    setOpen(false);
  };

  return (
    <div ref={wrapRef} className="relative">
      <label className="mb-1.5 block text-xs font-medium text-slate-600">
        {label}
      </label>

      <div
        className={cn(
          "flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 transition-colors",
          "focus-within:border-brand-500 focus-within:ring-1 focus-within:ring-brand-500",
        )}
      >
        <Icon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder={placeholder}
          aria-label={label}
          role="combobox"
          aria-expanded={open && (results.length > 0 || searching)}
          aria-autocomplete="list"
          className="h-11 w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
        />
        {searching ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-slate-400" aria-label="Searching" />
        ) : value ? (
          <button
            type="button"
            onClick={() => {
              onChange(null);
              setQuery("");
            }}
            aria-label={`Clear ${label.toLowerCase()}`}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
      </div>

      {/* "Use my location" */}
      {onUseMyLocation && (
        <button
          type="button"
          onClick={onUseMyLocation}
          className="mt-1.5 inline-flex items-center gap-1.5 rounded-md px-1 py-1 text-xs text-brand-700 hover:bg-brand-50"
        >
          <LocateFixed className="h-3.5 w-3.5" aria-hidden />
          Use my location
        </button>
      )}

      {/* Suggestions dropdown */}
      {open && (searching || results.length > 0) && (
        <ul
          role="listbox"
          aria-label={`${label} suggestions`}
          className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-float"
        >
          {searching && results.length === 0 && (
            <li className="flex items-center gap-2 px-3 py-3 text-sm text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              Searching…
            </li>
          )}
          {!searching && results.length === 0 && query.trim().length >= 2 && (
            <li className="flex items-center gap-2 px-3 py-3 text-sm text-slate-400">
              <Search className="h-4 w-4" aria-hidden />
              No results found
            </li>
          )}
          {results.map((r) => (
            <li key={r.id} role="option" aria-selected={value?.id === r.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleSelect(r)}
                className="flex w-full items-start gap-2 px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50"
              >
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{r.name}</span>
                  <span className="block truncate text-xs text-slate-500">
                    {r.displayName}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
