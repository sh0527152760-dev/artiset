import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { duplicateKitType } from "@/server/services/kits";
import { uuid } from "@/lib/validation";

export const POST = handle(async (_r: Request, ctx: RouteContext<"/api/admin/kit-types/[id]/duplicate">) => {
  await requireAdmin();
  return json(await duplicateKitType(uuid.parse((await ctx.params).id)), 201);
});
