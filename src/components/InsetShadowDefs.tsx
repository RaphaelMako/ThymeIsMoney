/**
 * Inner-shadow filter for hero text. Lives in the root layout so every page
 * that uses .text-inset (dashboard, budget) renders it identically: invert the
 * glyph alpha, blur and push it down, tint it, then keep only the part inside
 * the glyphs and draw it over the original.
 */
export default function InsetShadowDefs() {
  return (
    <svg aria-hidden="true" className="absolute h-0 w-0">
      <defs>
        <filter id="textInnerShadow" x="-20%" y="-20%" width="140%" height="140%">
          <feComponentTransfer in="SourceAlpha" result="invAlpha">
            <feFuncA type="table" tableValues="1 0" />
          </feComponentTransfer>
          <feGaussianBlur in="invAlpha" stdDeviation="4" result="blur" />
          <feOffset in="blur" dy="4" result="offsetBlur" />
          <feFlood floodColor="#03211f" floodOpacity="0.55" result="color" />
          <feComposite in="color" in2="offsetBlur" operator="in" result="shadowShape" />
          <feComposite in="shadowShape" in2="SourceAlpha" operator="in" result="innerShadow" />
          <feMerge>
            <feMergeNode in="SourceGraphic" />
            <feMergeNode in="innerShadow" />
          </feMerge>
        </filter>
      </defs>
    </svg>
  );
}
