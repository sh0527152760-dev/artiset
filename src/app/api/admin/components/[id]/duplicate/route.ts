import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { duplicateComponent } from "@/server/services/components";
import { uuid } from "@/lib/validation";

export const POST = handle(async (_r: Request, ctx: RouteContext<"/api/admin/components/[id]/duplicate">) => {
  await requireAdmin();
  return json(await duplicateComponent(uuid.parse((await ctx.params).id)), 201);
});
