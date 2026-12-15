import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { importFromOrders } from "@/server/services/purchasing";

export const POST = handle(async (req: Request) => {
  await requireAdmin();
  return json(await importFromOrders(await req.json()));
});
