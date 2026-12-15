import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { deleteComponentType, getComponentType, updateComponentType } from "@/server/services/components";
import { uuid } from "@/lib/validation";

type Ctx = RouteContext<"/api/admin/component-types/[id]">;
export const GET = handle(async (_r: Request, ctx: Ctx) => {
  await requireAdmin();
  return json(await getComponentType(uuid.parse((await ctx.params).id)));
});
export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  await requireAdmin();
  return json(await updateComponentType(uuid.parse((await ctx.params).id), await req.json()));
});
export const DELETE = handle(async (_r: Request, ctx: Ctx) => {
  await requireAdmin();
  await deleteComponentType(uuid.parse((await ctx.params).id));
  return json({ ok: true });
});
