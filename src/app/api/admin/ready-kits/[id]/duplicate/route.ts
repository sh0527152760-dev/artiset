import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { duplicateReadyKit } from "@/server/services/kits";
import { uuid } from "@/lib/validation";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/admin/ready-kits/[id]/duplicate">) => {
  await requireAdmin();
  const body = await req.json().catch(() => undefined);
  return json(await duplicateReadyKit(uuid.parse((await ctx.params).id), body), 201);
});
