import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { setOrderStatus } from "@/server/services/orders";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/app/orders/[id]/status">) => {
  await requireAdmin();
  return json(await setOrderStatus((await ctx.params).id, await req.json()));
});
