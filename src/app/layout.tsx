import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const panorama = localFont({
  src: "./fonts/PanoramaPM-Regular.woff2",
  variable: "--font-brand",
  display: "swap",
});

// English/Latin text: Nunito Sans (SIL OFL, supplied by the owner). It has no Hebrew glyphs,
// so it goes first in the font stacks and Hebrew falls through to the next font.
const nunito = localFont({
  src: [
    { path: "./fonts/NunitoSans-Variable.woff2", weight: "200 1000", style: "normal" },
    { path: "./fonts/NunitoSans-Italic-Variable.woff2", weight: "200 1000", style: "italic" },
  ],
  variable: "--font-latin",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ARTISET | ארטיסט",
  description: "ערכות יצירה לבתי ספר, קבוצות ומוסדות",
  robots: { index: false }, // development only — remove before launch
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="he" dir="rtl" className={`${panorama.variable} ${nunito.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
