import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { createComponent, listComponents, type ListFilters } from "@/server/services/components";
import { uuid } from "@/lib/validation";

type Ctx = RouteContext<"/api/admin/component-types/[id]/components">;
export const GET = handle(async (req: Request, ctx: Ctx) => {
  await requireAdmin();
  const id = uuid.parse((await ctx.params).id);
  const sp = new URL(req.url).searchParams;
  const tag = sp.get("tag_id");
  const f: ListFilters = {
    q: sp.get("q")?.slice(0, 100) || undefined,
    tag_id: tag ? uuid.parse(tag) : undefined,
    availability: (["available", "unavailable", "hidden", "all"] as const).find((a) => a === sp.get("availability")),
  };
  return json(await listComponents(id, f));
});
export const POST = handle(async (req: Request, ctx: Ctx) => {
  await requireAdmin();
  const id = uuid.parse((await ctx.params).id);
  return json(await createComponent({ ...(await req.json()), type_id: id }), 201);
});
