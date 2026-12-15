import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { handle, json, parseBody } from "@/server/http";
import { setReadyKitsPublished } from "@/server/services/kits";
import { uuid } from "@/lib/validation";

export const POST = handle(async (req: Request) => {
  await requireAdmin();
  const { ids, published } = await parseBody(req, z.object({ ids: z.array(uuid).min(1).max(500), published: z.boolean() }));
  return json(await setReadyKitsPublished(ids, published));
});
