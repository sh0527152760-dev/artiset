import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { deleteTag, updateTag } from "@/server/services/tags";
import { uuid } from "@/lib/validation";

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/admin/tags/[id]">) => {
  await requireAdmin();
  const id = uuid.parse((await ctx.params).id);
  return json(await updateTag(id, await req.json()));
});
export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/admin/tags/[id]">) => {
  await requireAdmin();
  await deleteTag(uuid.parse((await ctx.params).id));
  return json({ ok: true });
});
