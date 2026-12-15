import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { updatePurchase } from "@/server/services/purchasing";

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/app/purchases/[id]">) => {
  await requireAdmin();
  return json(await updatePurchase((await ctx.params).id, await req.json()));
});
