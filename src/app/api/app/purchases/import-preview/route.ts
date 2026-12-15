import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { importPreview } from "@/server/services/purchasing";

export const POST = handle(async (req: Request) => {
  await requireAdmin();
  const body = (await req.json()) as { order_ids?: unknown };
  return json(await importPreview(body.order_ids as string[]));
});
