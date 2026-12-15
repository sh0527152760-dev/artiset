import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { deleteKitType, getKitType, updateKitType } from "@/server/services/kits";
import { uuid } from "@/lib/validation";

type Ctx = RouteContext<"/api/admin/kit-types/[id]">;
export const GET = handle(async (_r: Request, ctx: Ctx) => {
  await requireAdmin();
  return json(await getKitType(uuid.parse((await ctx.params).id)));
});
export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  await requireAdmin();
  return json(await updateKitType(uuid.parse((await ctx.params).id), await req.json()));
});
export const DELETE = handle(async (_r: Request, ctx: Ctx) => {
  await requireAdmin();
  await deleteKitType(uuid.parse((await ctx.params).id));
  return json({ ok: true });
});
