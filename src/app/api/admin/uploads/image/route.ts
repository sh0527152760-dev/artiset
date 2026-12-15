import { requireAdmin } from "@/server/auth";
import { badRequest, handle, json } from "@/server/http";
import { processImage } from "@/server/images";

const FOLDERS = new Set(["components", "kits", "kit-types", "content"]);

export const POST = handle(async (req: Request) => {
  await requireAdmin();
  const form = await req.formData();
  const file = form.get("file");
  const folder = String(form.get("folder") ?? "components");
  if (!FOLDERS.has(folder)) throw badRequest("תיקייה לא מוכרת");
  if (!(file instanceof File)) throw badRequest("לא נשלח קובץ");
  return json(await processImage(Buffer.from(await file.arrayBuffer()), folder), 201);
});
