"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GROUP_META } from "@/lib/categories";

export type Split = { needs: number; wants: number; savings: number };

const MIN = 0.05;
const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/**
 * Three segments summing to 1, adjusted by dragging the two boundaries.
 * Dragging a boundary moves value between its two neighbours only, so the
 * third segment stays put and the total is always exactly 100%.
 */
export default function SplitSlider({
  split,
  income,
  showAmounts,
  onChange,
  onCommit,
}: {
  split: Split;
  income: number;
  showAmounts: boolean;
  onChange: (next: Split) => void;
  onCommit: (next: Split) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<0 | 1 | null>(null);
  // Mirrored in a ref so the pointer listeners always see the current split
  // without being torn down and re-attached on every move.
  const latest = useRef(split);
  useEffect(() => {
    latest.current = split;
  }, [split]);

  const applyFromPointer = useCallback(
    (boundary: 0 | 1, clientX: number) => {
      const track = trackRef.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      const ratio = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1);
      const { needs, wants, savings } = latest.current;

      if (boundary === 0) {
        // Boundary between Needs and Wants; Savings untouched
        const room = needs + wants;
        const nextNeeds = Math.min(Math.max(ratio, MIN), room - MIN);
        onChange({ needs: round(nextNeeds), wants: round(room - nextNeeds), savings });
      } else {
        // Boundary between Wants and Savings; Needs untouched
        const room = wants + savings;
        const nextWants = Math.min(Math.max(ratio - needs, MIN), room - MIN);
        onChange({ needs, wants: round(nextWants), savings: round(room - nextWants) });
      }
    },
    [onChange]
  );

  useEffect(() => {
    if (dragging === null) return;
    const move = (e: PointerEvent) => applyFromPointer(dragging, e.clientX);
    const up = () => {
      setDragging(null);
      onCommit(latest.current);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [dragging, applyFromPointer, onCommit]);

  const nudge = (boundary: 0 | 1, delta: number) => {
    const { needs, wants, savings } = latest.current;
    if (boundary === 0) {
      const nextNeeds = Math.min(Math.max(needs + delta, MIN), needs + wants - MIN);
      const next = { needs: round(nextNeeds), wants: round(needs + wants - nextNeeds), savings };
      onChange(next);
      onCommit(next);
    } else {
      const nextWants = Math.min(Math.max(wants + delta, MIN), wants + savings - MIN);
      const next = { needs, wants: round(nextWants), savings: round(wants + savings - nextWants) };
      onChange(next);
      onCommit(next);
    }
  };

  const segments = [
    { ...GROUP_META[0], value: split.needs },
    { ...GROUP_META[1], value: split.wants },
    { ...GROUP_META[2], value: split.savings },
  ];
  const boundaries = [split.needs, split.needs + split.wants];

  return (
    <div
      ref={trackRef}
      className="relative flex h-20 w-full select-none overflow-hidden rounded-2xl border-4 border-thyme-950 bg-white"
    >
      {segments.map((s) => (
        <div
          key={s.key}
          className="flex items-center justify-center overflow-hidden text-white transition-[width] duration-75"
          style={{ width: `${s.value * 100}%`, backgroundColor: s.color }}
        >
          <span className="truncate px-2 text-center text-sm font-bold [text-shadow:0_1px_3px_rgba(0,0,0,0.4)]">
            {s.label} —{" "}
            {showAmounts ? currency.format(income * s.value) : `${Math.round(s.value * 100)}%`}
          </span>
        </div>
      ))}

      {boundaries.map((position, i) => (
        <div
          key={i}
          role="slider"
          tabIndex={0}
          aria-label={i === 0 ? "Needs and Wants boundary" : "Wants and Savings boundary"}
          aria-valuemin={5}
          aria-valuemax={95}
          aria-valuenow={Math.round(position * 100)}
          onPointerDown={(e) => {
            e.preventDefault();
            setDragging(i as 0 | 1);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") nudge(i as 0 | 1, -0.01);
            if (e.key === "ArrowRight") nudge(i as 0 | 1, 0.01);
          }}
          className="absolute inset-y-0 z-10 flex w-6 -translate-x-1/2 cursor-col-resize items-center justify-center focus:outline-none"
          style={{ left: `${position * 100}%` }}
        >
          <span className="h-12 w-1.5 rounded-full bg-white/80 shadow" />
        </div>
      ))}
    </div>
  );
}

const round = (n: number) => Math.round(n * 100) / 100;
