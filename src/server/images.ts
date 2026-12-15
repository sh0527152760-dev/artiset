import "server-only";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { storage } from "./storage";
import { badRequest } from "./http";
import type { FileRef, ImageRef } from "@/lib/types";

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
export const MAX_SOURCE_BYTES = 50 * 1024 * 1024;
const IMAGE_FORMATS = new Set(["jpeg", "png", "webp", "gif", "avif", "tiff"]);

/**
 * Validate by real content (not by extension/MIME header), then create web-optimized
 * WebP versions. WebP keeps alpha, so PNG transparency is preserved (§6.2).
 */
export async function processImage(buf: Buffer, folder: string): Promise<ImageRef> {
  if (buf.length === 0) throw badRequest("קובץ ריק");
  if (buf.length > MAX_IMAGE_BYTES) throw badRequest("התמונה גדולה מ-15MB");
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    meta = await sharp(buf).metadata();
  } catch {
    throw badRequest("הקובץ אינו תמונה תקינה");
  }
  if (!meta.format || !IMAGE_FORMATS.has(meta.format)) throw badRequest("סוג תמונה לא נתמך");
  if ((meta.width ?? 0) * (meta.height ?? 0) > 80_000_000) throw badRequest("מידות התמונה גדולות מדי");

  const id = randomUUID();
  const base = sharp(buf, { animated: false }).rotate(); // apply EXIF orientation
  const main = await base
    .clone()
    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 85, alphaQuality: 100 })
    .toBuffer({ resolveWithObject: true });
  const thumb = await base
    .clone()
    .resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80, alphaQuality: 100 })
    .toBuffer();
  const key = `${folder}/${id}.webp`;
  const thumb_key = `${folder}/${id}.thumb.webp`;
  await storage().put("public", key, main.data, "image/webp");
  await storage().put("public", thumb_key, thumb, "image/webp");
  return { key, thumb_key, width: main.info.width, height: main.info.height };
}

/** Private file (e.g. graphic source). Never exposed publicly. */
export async function savePrivateFile(buf: Buffer, name: string, mime: string, folder: string): Promise<FileRef> {
  if (buf.length === 0) throw badRequest("קובץ ריק");
  if (buf.length > MAX_SOURCE_BYTES) throw badRequest("הקובץ גדול מ-50MB");
  const safeName = name.replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(0, 120) || "file";
  const ext = (safeName.match(/\.[a-zA-Z0-9]{1,8}$/)?.[0] ?? "").toLowerCase();
  const key = `${folder}/${randomUUID()}${ext}`;
  await storage().put("private", key, buf, "application/octet-stream");
  return { key, name: safeName, mime: mime || "application/octet-stream", size: buf.length };
}
