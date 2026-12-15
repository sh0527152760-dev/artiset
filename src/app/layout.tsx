import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const panorama = localFont({
  src: "./fonts/PanoramaPM-Regular.woff2",
  variable: "--font-brand",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ARTISET | ארטיסט",
  description: "ערכות יצירה לבתי ספר, קבוצות ומוסדות",
  robots: { index: false }, // development only — remove before launch
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="he" dir="rtl" className={`${panorama.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
