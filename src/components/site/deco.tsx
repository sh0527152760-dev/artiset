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

/** A slowly spinning round badge with text around the edge (letters placed one by one, RTL = counter-clockwise). */
export function SpinBadge({ text = "", className = "" }: { text?: string; className?: string }) {
  const chars = [...text];
  const step = 360 / Math.max(chars.length, 1);
  return (
    <div aria-hidden className={`spin-badge pointer-events-none absolute rounded-full bg-current ${className}`}>
      <div className="spin absolute inset-0">
        {chars.map((ch, i) => (
          <span
            key={i}
            className="font-brand absolute left-1/2 top-0 h-1/2 origin-bottom -translate-x-1/2 pt-[7%] text-[0.8rem] leading-none text-[#3c3c3b]"
            style={{ transform: `translateX(-50%) rotate(${-i * step}deg)` }}
          >
            {ch}
          </span>
        ))}
      </div>
      <svg viewBox="0 0 24 24" className="absolute inset-0 m-auto h-1/3 w-1/3 text-[#3c3c3b]">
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
