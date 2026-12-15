import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { duplicatePurchase } from "@/server/services/purchasing";

export const POST = handle(async (_req: Request, ctx: RouteContext<"/api/app/purchases/[id]/duplicate">) => {
  await requireAdmin();
  return json(await duplicatePurchase((await ctx.params).id), 201);
});
