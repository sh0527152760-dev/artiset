import { requireAdmin } from "@/server/auth";
import { badRequest, handle, json } from "@/server/http";
import { savePrivateFile } from "@/server/images";

export const POST = handle(async (req: Request) => {
  await requireAdmin();
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw badRequest("לא נשלח קובץ");
  return json(await savePrivateFile(Buffer.from(await file.arrayBuffer()), file.name, file.type, "sources"), 201);
});
