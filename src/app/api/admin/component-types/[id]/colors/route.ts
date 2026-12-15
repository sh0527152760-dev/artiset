import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { saveColorPool } from "@/server/services/components";
import { uuid } from "@/lib/validation";

export const PUT = handle(async (req: Request, ctx: RouteContext<"/api/admin/component-types/[id]/colors">) => {
  await requireAdmin();
  return json(await saveColorPool(uuid.parse((await ctx.params).id), await req.json()));
});
