import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { listCustomers } from "@/server/services/orders";

export const GET = handle(async (req: Request) => {
  await requireAdmin();
  return json(await listCustomers(new URL(req.url).searchParams.get("q")?.slice(0, 100) || undefined));
});
