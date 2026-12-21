import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

type SheetState = "collapsed" | "expanded";

/**
 * Mobile bottom sheet for the route-planning panel.
 *
 * - Collapsed: a compact bar showing the current scenario + a chevron.
 * - Expanded: the full planner (inputs, scenarios, results, explanation).
 *
 * The map stays visible above the sheet in both states. Touch targets are
 * large (>= 44px) and the sheet respects the mobile safe area (bottom inset).
 */
export function BottomSheet({
  children,
  summary,
  active,
}: {
  children: React.ReactNode;
  /** Compact summary shown in the collapsed bar. */
  summary?: React.ReactNode;
  /**
   * When true (e.g. once origin and destination are set), the sheet
   * auto-expands to half the screen so the map route stays visible above it.
   */
  active?: boolean;
}) {
  const [state, setState] = useState<SheetState>("collapsed");
  const contentRef = useRef<HTMLDivElement>(null);
  const prevActiveRef = useRef(false);

  const toggle = useCallback(() => {
    setState((s) => (s === "collapsed" ? "expanded" : "collapsed"));
  }, []);

  // Auto-expand to half screen when a route becomes active, so the map stays
  // visible above the sheet and the user can watch the route appear.
  useEffect(() => {
    if (active && !prevActiveRef.current) {
      setState("expanded");
    }
    prevActiveRef.current = !!active;
  }, [active]);

  // Close on Escape when expanded (keyboard accessibility).
  useEffect(() => {
    if (state !== "expanded") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setState("collapsed");
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [state]);

  const expanded = state === "expanded";

  return (
    <section
      aria-label="Route planning panel"
      className={cn(
        "absolute inset-x-0 bottom-0 z-20 flex flex-col",
        // Respect mobile safe area (notch / home indicator).
        "pb-[env(safe-area-inset-bottom)]",
      )}
    >
      {/* Sheet surface — expanded caps at half the screen so the map stays visible */}
      <div
        className={cn(
          "flex max-h-[50dvh] flex-col rounded-t-2xl border border-slate-200 bg-white shadow-float transition-[max-height] duration-300 ease-out",
          expanded ? "max-h-[50dvh]" : "max-h-[76px]",
        )}
      >
        {/* Drag handle / toggle bar */}
        <button
          type="button"
          onClick={toggle}
          aria-expanded={expanded}
          aria-controls="bottom-sheet-content"
          className="flex min-h-12 w-full items-center justify-between gap-3 rounded-t-2xl px-4 py-2.5 text-left hover:bg-slate-50"
        >
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <span
              aria-hidden
              className="h-1.5 w-10 shrink-0 rounded-full bg-slate-300"
            />
            {summary ?? (
              <span className="truncate text-sm font-medium text-slate-700">
                Route planner
              </span>
            )}
          </span>
          <span
            aria-hidden
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500"
          >
            {expanded ? (
              <ChevronDown className="h-5 w-5" />
            ) : (
              <ChevronUp className="h-5 w-5" />
            )}
          </span>
        </button>

        {/* Content */}
        <div
          id="bottom-sheet-content"
          ref={contentRef}
          className={cn(
            "wis-scroll min-h-0 flex-1 overflow-y-auto",
            !expanded && "hidden",
          )}
        >
          <div className="p-4">{children}</div>
        </div>
      </div>
    </section>
  );
}
