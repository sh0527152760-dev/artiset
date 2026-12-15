"use client";

import { useState } from "react";
import type { ImageRef } from "@/lib/types";
import { SiteImage } from "./media";

export function Gallery({ images, name }: { images: ImageRef[]; name: string }) {
  const [i, setI] = useState(0);
  const cur = images[i] ?? null;
  return (
    <div>
      <div className="frame bg-white">
        <SiteImage image={cur} alt={name} thumb={false} className="aspect-[4/3] w-full" priority label="תמונות הערכה יתווספו בקרוב" />
      </div>
      {images.length > 1 && (
        <ul className="mt-3 flex gap-2 overflow-x-auto">
          {images.map((img, j) => (
            <li key={img.key}>
              <button
                type="button"
                aria-label={`תמונה ${j + 1}`}
                aria-current={j === i}
                onClick={() => setI(j)}
                className={`block bg-white ${j === i ? "frame" : "frame-thin opacity-70 hover:opacity-100"}`}
              >
                <SiteImage image={img} alt="" className="h-20 w-20" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
