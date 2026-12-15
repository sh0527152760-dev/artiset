import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { deleteReadyKit, evaluateReadyKit, getReadyKit, updateReadyKit } from "@/server/services/kits";
import { uuid } from "@/lib/validation";

type Ctx = RouteContext<"/api/admin/ready-kits/[id]">;
export const GET = handle(async (_r: Request, ctx: Ctx) => {
  await requireAdmin();
  const rk = await getReadyKit(uuid.parse((await ctx.params).id));
  const { quote } = await evaluateReadyKit(rk);
  return json({ ...rk, price_at_min_quantity: quote.unit_price_after_discount, orderable: quote.errors.length === 0 });
});
export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  await requireAdmin();
  return json(await updateReadyKit(uuid.parse((await ctx.params).id), await req.json()));
});
export const DELETE = handle(async (_r: Request, ctx: Ctx) => {
  await requireAdmin();
  await deleteReadyKit(uuid.parse((await ctx.params).id));
  return json({ ok: true });
});
