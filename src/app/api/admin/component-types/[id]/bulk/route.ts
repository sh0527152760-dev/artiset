import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { bulkCreateComponents } from "@/server/services/components";
import { uuid } from "@/lib/validation";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/admin/component-types/[id]/bulk">) => {
  await requireAdmin();
  const body = await req.json();
  return json(await bulkCreateComponents({ ...body, type_id: uuid.parse((await ctx.params).id) }));
});
