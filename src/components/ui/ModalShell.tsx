"use client";

import { useEffect, useRef } from "react";

/**
 * Everything a dialog has to get right, in one place: the scrim, escape to
 * close, click-outside to close, locking the page behind it, moving focus into
 * the panel, and the close button.
 *
 * The shell owns *behaviour*; the caller owns the panel's size and padding via
 * `panelClassName`, because those genuinely differ — the income dialog is a
 * narrow form, the category detail is nearly full-bleed.
 */
export default function ModalShell({
  label,
  onClose,
  panelClassName = "max-w-xl p-8",
  children,
}: {
  /** Accessible name for the dialog. */
  label: string;
  onClose: () => void;
  panelClassName?: string;
  children: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    // Restore rather than clear, so nested or sequential dialogs don't
    // release the page early.
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full overflow-hidden rounded-3xl bg-surface shadow-2xl outline-none ${panelClassName}`}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute right-5 top-5 z-10 flex h-9 w-9 items-center justify-center rounded-full text-2xl text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
        >
          ×
        </button>
        {children}
      </div>
    </div>
  );
}
