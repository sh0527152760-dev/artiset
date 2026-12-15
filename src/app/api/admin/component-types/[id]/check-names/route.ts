import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { handle, json, parseBody } from "@/server/http";
import { existingNames } from "@/server/services/components";
import { uuid } from "@/lib/validation";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/admin/component-types/[id]/check-names">) => {
  await requireAdmin();
  const { names } = await parseBody(req, z.object({ names: z.array(z.string().max(300)).max(500) }));
  return json({ duplicates: await existingNames(uuid.parse((await ctx.params).id), names) });
});
