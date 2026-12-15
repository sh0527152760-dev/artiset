import { requireAdmin } from "@/server/auth";
import { badRequest, handle, json } from "@/server/http";
import { addAdminAttachment } from "@/server/services/orders";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/app/orders/[id]/attachments">) => {
  await requireAdmin();
  const fd = await req.formData();
  const f = fd.get("file");
  if (!f || typeof f === "string") throw badRequest("לא נבחר קובץ");
  const item = String(fd.get("item_id") ?? "") || null;
  return json(await addAdminAttachment((await ctx.params).id, { name: f.name, buf: Buffer.from(await f.arrayBuffer()) }, item));
});
