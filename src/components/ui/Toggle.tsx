import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** Toggle – accessible switch for layer controls. */
export function Toggle({
  checked,
  onChange,
  label,
  id,
  className,
}: HTMLAttributes<HTMLDivElement> & {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Visible label (also used for the accessible name). */
  label?: string;
}) {
  const switchId = id ?? `toggle-${label?.replace(/\s+/g, "-").toLowerCase()}`;
  return (
    <label
      htmlFor={switchId}
      className={cn(
        "flex min-h-10 cursor-pointer items-center justify-between gap-3",
        className,
      )}
    >
      {label && (
        <span className="text-sm text-slate-700 select-none">{label}</span>
      )}
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
          checked ? "bg-brand-600" : "bg-slate-300",
        )}
      >
        <span
          className={cn(
            "inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform",
            checked ? "translate-x-[22px]" : "translate-x-0.5",
          )}
        />
      </button>
    </label>
  );
}
