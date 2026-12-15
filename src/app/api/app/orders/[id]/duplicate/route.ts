import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { duplicateOrder } from "@/server/services/orders";

export const POST = handle(async (_req: Request, ctx: RouteContext<"/api/app/orders/[id]/duplicate">) => {
  await requireAdmin();
  const o = await duplicateOrder((await ctx.params).id);
  return json({ id: o.id, order_number: o.order_number }, 201);
});
