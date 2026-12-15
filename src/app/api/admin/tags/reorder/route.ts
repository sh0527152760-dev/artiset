import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { handle, json, parseBody } from "@/server/http";
import { reorderTags } from "@/server/services/tags";
import { uuid } from "@/lib/validation";

export const POST = handle(async (req: Request) => {
  await requireAdmin();
  const { ids } = await parseBody(req, z.object({ ids: z.array(uuid).max(1000) }));
  await reorderTags(ids);
  return json({ ok: true });
});
