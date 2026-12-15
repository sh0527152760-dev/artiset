// Builds a self-contained, server-free demo of the public site (dist/demo) for a live preview link.
// Usage: node demo/build.mjs  (needs demo/catalog.json: a snapshot of /api/public/catalog)
import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { compile } from "@tailwindcss/node";
import { Scanner } from "@tailwindcss/oxide";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "dist/demo");
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const shim = (f) => path.join(root, "demo/shims", f);

const pagesDir = path.join(root, "src/app/(site)");
await build({
  entryPoints: [path.join(root, "demo/main.tsx")],
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  outfile: path.join(out, "app.js"),
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"', "process.env.ORDERS_ENABLED": '"true"' },
  alias: {
    "next/link": shim("next-link.tsx"),
    "next/image": shim("next-image.tsx"),
    "next/navigation": shim("next-navigation.ts"),
    "@/server/services/site": path.join(root, "demo/site-shim.ts"),
    "server-only": shim("empty.ts"),
  },
  tsconfig: path.join(root, "tsconfig.json"),
  plugins: [
    {
      name: "demo-transform",
      setup(b) {
        // server pages become plain client components; media paths become relative
        b.onLoad({ filter: /\.(tsx|ts)$/ }, async (args) => {
          if (!args.path.startsWith(path.join(root, "src"))) return;
          let src = await fs.promises.readFile(args.path, "utf8");
          if (args.path.startsWith(pagesDir)) {
            src = src
              .replace(/^export const (dynamic|metadata)\b[^\n]*\n/gm, "")
              .replace(/export async function generateMetadata[\s\S]*?\n\}\n/g, "")
              .replace(/\basync function\b/g, "function")
              .replace(/\bawait\s+/g, "")
              .replace(/: Promise<([^>]+)>/g, ": $1");
          }
          src = src.replaceAll("`/media/", "`media/");
          return { contents: src, loader: args.path.endsWith("x") ? "tsx" : "ts" };
        });
      },
    },
  ],
  logLevel: "warning",
});

// Tailwind: same globals.css, scanning the site sources
const css = fs.readFileSync(path.join(root, "src/app/globals.css"), "utf8");
const compiler = await compile(css, { base: path.join(root, "src/app"), onDependency() {} });
const scanner = new Scanner({
  sources: [
    { base: path.join(root, "src"), pattern: "**/*", negated: false },
    { base: path.join(root, "demo"), pattern: "**/*", negated: false },
  ],
});
const font = `@font-face{font-family:"Panorama PM";src:url(fonts/PanoramaPM-Regular.woff2) format("woff2");font-display:swap}
@font-face{font-family:"Nunito Sans";src:url(fonts/NunitoSans-Variable.woff2) format("woff2");font-weight:200 1000;font-style:normal;font-display:swap}
@font-face{font-family:"Nunito Sans";src:url(fonts/NunitoSans-Italic-Variable.woff2) format("woff2");font-weight:200 1000;font-style:italic;font-display:swap}
:root{--font-brand:"Panorama PM";--font-latin:"Nunito Sans"}`;
fs.writeFileSync(path.join(out, "app.css"), font + "\n" + compiler.build(scanner.scan()));

// assets
fs.mkdirSync(path.join(out, "fonts"), { recursive: true });
for (const f of ["PanoramaPM-Regular.woff2", "NunitoSans-Variable.woff2", "NunitoSans-Italic-Variable.woff2"])
  fs.copyFileSync(path.join(root, "src/app/fonts", f), path.join(out, "fonts", f));
fs.mkdirSync(path.join(out, "brand"), { recursive: true });
fs.copyFileSync(path.join(root, "public/brand/logo-framed.png"), path.join(out, "brand/logo-framed.png"));
const catalog = fs.readFileSync(path.join(root, "demo/catalog.json"), "utf8");
const keys = [...catalog.matchAll(/"(?:thumb_)?key":"([^"]+)"/g)].map((m) => m[1]);
for (const k of new Set(keys)) {
  const src = path.join(root, process.env.LOCAL_STORAGE_DIR || "storage", "public", k);
  if (!fs.existsSync(src)) continue;
  fs.mkdirSync(path.dirname(path.join(out, "media", k)), { recursive: true });
  fs.copyFileSync(src, path.join(out, "media", k));
}

fs.writeFileSync(
  path.join(out, "index.html"),
  `<!DOCTYPE html>
<html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="data:,"><title>ARTISET: תצוגה חיה</title>
<meta name="claude:search" content="תצוגה חיה ואינטראקטיבית של אתר ARTISET לערכות יצירה: דף בית, קטלוג, דף ערכה, הרכבה אישית עם מחיר שמתעדכן, סל הזמנה והצעת מחיר. עיצוב באזורים ורודים וכהים עם אנימציות ריחוף. נתוני דוגמה בלבד.">
<link rel="stylesheet" href="app.css"></head>
<body><div id="root"></div><script type="module" src="app.js"></script></body></html>`,
);
console.log("demo built:", fs.readdirSync(out));
