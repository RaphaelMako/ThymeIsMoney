"use client";

/**
 * Two shapes of "pick one of these", which the app had been hand-rolling in
 * six places.
 *
 * `ToggleGroup` is a free-standing row of pills — tabs, view switchers, date
 * ranges. Each option is its own button on the page background.
 *
 * `SegmentedControl` is the tighter one that lives inside a tinted track, for
 * a binary unit switch ($ / %) that shouldn't read as navigation.
 */

export type ToggleOption<T extends string> = {
  key: T;
  label: React.ReactNode;
  /** Tooltip, and the accessible name when `label` is a bare symbol. */
  title?: string;
  disabled?: boolean;
};

const TOGGLE_SIZE = {
  /** Dense — date ranges tucked beside a heading. */
  xs: "px-3 py-1 text-xs",
  /** Default — view switchers and filters. */
  sm: "px-4 py-1.5 text-xs",
  /** Page-level tabs, which need to outrank the switchers below them. */
  md: "px-5 py-2 text-sm",
} as const;

export default function ToggleGroup<T extends string>({
  options,
  value,
  onChange,
  size = "sm",
  className = "",
}: {
  options: readonly ToggleOption<T>[];
  value: T;
  onChange: (key: T) => void;
  size?: keyof typeof TOGGLE_SIZE;
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {options.map((option) => (
        <button
          key={option.key}
          onClick={() => onChange(option.key)}
          disabled={option.disabled}
          title={option.title}
          aria-pressed={value === option.key}
          className={`rounded-full font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-thyme-700 focus-visible:ring-offset-1 ${
            TOGGLE_SIZE[size]
          } ${
            value === option.key
              ? "bg-thyme-800 text-white"
              : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className = "",
}: {
  options: readonly ToggleOption<T>[];
  value: T;
  onChange: (key: T) => void;
  className?: string;
}) {
  return (
    <div className={`flex items-center rounded-full bg-zinc-100 p-0.5 ${className}`}>
      {options.map((option) => (
        <button
          key={option.key}
          onClick={() => onChange(option.key)}
          disabled={option.disabled}
          title={option.title}
          aria-pressed={value === option.key}
          className={`rounded-full px-3 py-1 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-thyme-700 ${
            value === option.key
              ? "bg-thyme-800 text-white"
              : "text-zinc-500 hover:text-zinc-800"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
