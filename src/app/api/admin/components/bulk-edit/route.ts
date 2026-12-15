import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { bulkEditComponents } from "@/server/services/components";

export const POST = handle(async (req: Request) => {
  await requireAdmin();
  return json({ updated: await bulkEditComponents(await req.json()) });
});
