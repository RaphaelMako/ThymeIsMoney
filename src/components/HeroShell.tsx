import { greeting } from "@/lib/greeting";

/**
 * The full-height banner both pages open with: greeting, one large figure,
 * a caption, and then whatever visualisation the page wants underneath.
 *
 * `children` fills the rest of the tinted area — a chart, a row of columns,
 * anything. `footer` sits *below* the tint on the page background, which is
 * where controls belong so they don't compete with the figure.
 *
 * No `"use client"`: this renders on the server wherever its caller does.
 */

export type HeroTone = "neutral" | "good" | "bad";

/**
 * `text-inset*` are the SVG inner-shadow filters from `globals.css`. The
 * caption colours are the same tints the filters resolve to, so the two lines
 * read as one unit.
 */
const TONE: Record<HeroTone, { figure: string; caption: string }> = {
  neutral: { figure: "text-inset", caption: "text-thyme-200" },
  good: { figure: "text-inset-good", caption: "font-bold text-[#b7d6ae]" },
  bad: { figure: "text-inset-bad", caption: "font-bold text-[#e3b0b3]" },
};

export default function HeroShell({
  name,
  figure,
  caption,
  tone = "neutral",
  footer,
  children,
}: {
  /** Shown after the time-of-day greeting. */
  name: string;
  /** The headline number, already formatted. */
  figure: string;
  caption: string;
  tone?: HeroTone;
  /** Controls, rendered under the tinted area. */
  footer?: React.ReactNode;
  /** The visualisation filling the rest of the banner. */
  children?: React.ReactNode;
}) {
  const { figure: figureClass, caption: captionClass } = TONE[tone];

  return (
    <section className="flex h-[90vh] min-h-[560px] flex-col">
      <div className="flex min-h-0 flex-1 flex-col bg-thyme-900">
        <div className="mx-auto w-[85%] pt-14">
          <h1 className="text-inset text-4xl font-extrabold md:text-5xl">
            {greeting()} {name}
          </h1>
          <p className={`mt-4 text-7xl font-extrabold tracking-tight md:text-8xl ${figureClass}`}>
            {figure}
          </p>
          <p className={`mt-2 text-base ${captionClass}`}>{caption}</p>
        </div>
        {children}
      </div>
      {footer}
    </section>
  );
}
