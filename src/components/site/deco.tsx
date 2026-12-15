/** Decorative, aria-hidden SVG bits for the lively site look (v3). No content, no brand assets. */

export function Sparkle({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={`sparkle pointer-events-none absolute ${className}`} style={style}>
      <path d="M12 0c.9 6.2 5.8 11.1 12 12-6.2.9-11.1 5.8-12 12-.9-6.2-5.8-11.1-12-12C6.2 11.1 11.1 6.2 12 0z" fill="currentColor" />
    </svg>
  );
}

/** A wavy edge between two bands. `flip` puts it at the bottom of a band (wave points down). */
export function Wave({ color, flip = false, className = "" }: { color: string; flip?: boolean; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 1440 60"
      preserveAspectRatio="none"
      className={`pointer-events-none block h-8 w-full md:h-12 ${flip ? "rotate-180" : ""} ${className}`}
    >
      <path d="M0 60V30C120 0 240 0 360 22s240 38 360 16S960 0 1080 12s240 34 360 18v30z" fill={color} />
    </svg>
  );
}

/** A slowly spinning round badge with text on a circle. */
export function SpinBadge({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div aria-hidden className={`spin-badge pointer-events-none absolute ${className}`}>
      <svg viewBox="0 0 120 120" className="spin h-full w-full">
        <defs>
          <path id="spin-circle" d="M60 60m-46 0a46 46 0 1 1 92 0a46 46 0 1 1-92 0" />
        </defs>
        <circle cx="60" cy="60" r="59" fill="currentColor" />
        <text className="font-brand" fontSize="13.5" letterSpacing="1.5" fill="#3c3c3b">
          <textPath href="#spin-circle">{text}</textPath>
        </text>
      </svg>
      <svg viewBox="0 0 24 24" className="absolute inset-0 m-auto h-1/3 w-1/3 text-[var(--ink)]">
        <path d="M12 0c.9 6.2 5.8 11.1 12 12-6.2.9-11.1 5.8-12 12-.9-6.2-5.8-11.1-12-12C6.2 11.1 11.1 6.2 12 0z" fill="currentColor" />
      </svg>
    </div>
  );
}

/** Hand-drawn underline that draws itself in. */
export function Squiggle({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 300 20" preserveAspectRatio="none" className={`squiggle pointer-events-none ${className}`}>
      <path d="M3 14C40 4 70 4 100 11s60 8 92 0 70-8 105 2" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}
