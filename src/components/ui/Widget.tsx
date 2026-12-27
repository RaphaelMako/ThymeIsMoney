"use client";

import { useState } from "react";
import ModalShell from "./ModalShell";

/**
 * A card that knows it has a bigger self.
 *
 * `children` is the compact view that sits on the page. `expanded` is the
 * full-size version, shown over `ModalShell` when the expand control is used.
 * Pass `expanded` as a **function** when building it is expensive — it isn't
 * called until the widget is actually opened.
 *
 * The expand control is an explicit button rather than a click anywhere on the
 * card, because most compact views already contain things worth clicking:
 * chart segments, category names, their own toggles.
 */
export default function Widget({
  title,
  subtitle,
  actions,
  expanded,
  expandLabel,
  className = "",
  children,
}: {
  title: string;
  subtitle?: React.ReactNode;
  /** Controls belonging to the compact view — a view switcher, a link. */
  actions?: React.ReactNode;
  /** The full-size view. A function defers building it until it's opened. */
  expanded?: React.ReactNode | (() => React.ReactNode);
  /** Overrides the expand button's tooltip and accessible name. */
  expandLabel?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const canExpand = expanded !== undefined;
  const label = expandLabel ?? `Expand ${title}`;

  return (
    <>
      <section className={`rounded-2xl bg-white p-6 shadow-sm ${className}`}>
        <header className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h3 className="text-xl font-bold text-zinc-900">{title}</h3>
          {subtitle && <p className="text-sm text-zinc-500">{subtitle}</p>}
          <div className="ml-auto flex items-center gap-2 self-center">
            {actions}
            {canExpand && (
              <button
                onClick={() => setOpen(true)}
                title={label}
                aria-label={label}
                className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-thyme-700"
              >
                <ExpandIcon />
              </button>
            )}
          </div>
        </header>
        {children}
      </section>

      {open && canExpand && (
        <ModalShell
          label={title}
          onClose={() => setOpen(false)}
          panelClassName="flex max-h-[92vh] max-w-[80rem] flex-col p-8"
        >
          <h3 className="mb-5 pr-10 text-3xl font-bold text-thyme-900">{title}</h3>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {typeof expanded === "function" ? expanded() : expanded}
          </div>
        </ModalShell>
      )}
    </>
  );
}

/** Four corners pushing outward — the usual "make this bigger". */
function ExpandIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
    >
      <path d="M9 3H3v6M15 3h6v6M9 21H3v-6M15 21h6v-6" />
    </svg>
  );
}
