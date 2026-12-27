/**
 * The app's buttons. Every filled, tinted or outlined button goes through
 * here, so "what does a button look like in Thyme" has one answer.
 *
 * Variants say how loud the button is, not what it does:
 * - `primary` — the one action a screen wants you to take
 * - `outline` — a secondary action standing next to a primary one
 * - `subtle`  — neutral, sits in a toolbar
 * - `quiet`   — tinted, for links into another screen ("edit", "organise")
 *
 * Sizes are a ladder of prominence, not just of pixels:
 * - `sm` — the pill used in toolbars and section headers
 * - `md` — a real action on a page full of content
 * - `lg` — the standalone call to action on an otherwise empty screen
 */

export type ButtonVariant = "primary" | "outline" | "subtle" | "quiet";
export type ButtonSize = "sm" | "md" | "lg";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-thyme-800 text-white hover:bg-thyme-700",
  outline: "border border-thyme-800 text-thyme-800 hover:bg-thyme-50",
  subtle: "bg-zinc-100 text-zinc-700 hover:bg-zinc-200",
  quiet: "bg-thyme-100 text-thyme-800 hover:bg-thyme-200",
};

const SIZE: Record<ButtonSize, string> = {
  sm: "rounded-full px-4 py-1.5 text-xs",
  md: "rounded-lg px-4 py-2 text-sm",
  lg: "rounded-xl px-5 py-3 text-base",
};

const BASE =
  "font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-thyme-700 focus-visible:ring-offset-1";

/**
 * The same recipe as a bare class string, for controls that have to be a
 * `<Link>` or `<a>` rather than a `<button>` — "edit", "organise these", and
 * anything else that navigates instead of acting.
 */
export function buttonClass(variant: ButtonVariant = "subtle", size: ButtonSize = "sm"): string {
  return `${BASE} ${SIZE[size]} ${VARIANT[variant]}`;
}

export default function Button({
  variant = "subtle",
  size = "sm",
  busy = false,
  busyLabel,
  className = "",
  children,
  ...props
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Disables the button and swaps in `busyLabel` while an action is in flight. */
  busy?: boolean;
  busyLabel?: string;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      disabled={props.disabled || busy}
      className={`${buttonClass(variant, size)} ${className}`}
    >
      {busy && busyLabel ? busyLabel : children}
    </button>
  );
}
