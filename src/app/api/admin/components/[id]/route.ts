import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { deleteComponent, getComponent, updateComponent } from "@/server/services/components";
import { uuid } from "@/lib/validation";

type Ctx = RouteContext<"/api/admin/components/[id]">;
export const GET = handle(async (_r: Request, ctx: Ctx) => {
  await requireAdmin();
  return json(await getComponent(uuid.parse((await ctx.params).id)));
});
export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  await requireAdmin();
  return json(await updateComponent(uuid.parse((await ctx.params).id), await req.json()));
});
export const DELETE = handle(async (_r: Request, ctx: Ctx) => {
  await requireAdmin();
  await deleteComponent(uuid.parse((await ctx.params).id));
  return json({ ok: true });
});
