import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { getOrder, updateOrder } from "@/server/services/orders";

export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/app/orders/[id]">) => {
  await requireAdmin();
  return json(await getOrder((await ctx.params).id));
});

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/app/orders/[id]">) => {
  await requireAdmin();
  return json(await updateOrder((await ctx.params).id, await req.json()));
});
