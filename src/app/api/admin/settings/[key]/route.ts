import { requireAdmin } from "@/server/auth";
import { badRequest, handle, json } from "@/server/http";
import { getSetting, setSetting } from "@/server/services/settings";
import { isSettingKey } from "@/lib/settings";

type Ctx = RouteContext<"/api/admin/settings/[key]">;
export const GET = handle(async (_r: Request, ctx: Ctx) => {
  await requireAdmin();
  const { key } = await ctx.params;
  if (!isSettingKey(key)) throw badRequest("מפתח הגדרה לא מוכר");
  return json(await getSetting(key));
});
export const PUT = handle(async (req: Request, ctx: Ctx) => {
  await requireAdmin();
  return json(await setSetting((await ctx.params).key, await req.json()));
});
