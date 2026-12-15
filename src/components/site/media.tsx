import type { ImageRef } from "@/lib/types";

/**
 * Image with a clear branded placeholder when no photo was uploaded yet.
 * Real photos are added later by the admin.
 */
export function SiteImage({
  image,
  alt,
  className = "",
  thumb = true,
  label = "תמונה תתווסף בקרוב",
  priority,
}: {
  image: ImageRef | null | undefined;
  alt: string;
  className?: string;
  thumb?: boolean;
  label?: string;
  priority?: boolean;
}) {
  if (!image)
    return (
      <div role="img" aria-label={alt ? `${alt} — ${label}` : label} className={`img-placeholder flex items-center justify-center ${className}`}>
        <span className="frame-thin bg-white/85 px-3 py-1 text-xs text-brand-ink">{label}</span>
      </div>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/media/${thumb ? image.thumb_key : image.key}`}
      alt={alt}
      width={image.width}
      height={image.height}
      loading={priority ? "eager" : "lazy"}
      className={`object-contain ${className}`}
    />
  );
}

export const ils = (a: number | null | undefined) =>
  a === null || a === undefined ? "" : `₪${(a / 100).toLocaleString("he-IL", { maximumFractionDigits: 2 })}`;
