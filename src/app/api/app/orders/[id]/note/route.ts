import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { addOrderNote } from "@/server/services/orders";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/app/orders/[id]/note">) => {
  await requireAdmin();
  const body = (await req.json()) as { note?: unknown };
  return json(await addOrderNote((await ctx.params).id, String(body.note ?? "")));
});
