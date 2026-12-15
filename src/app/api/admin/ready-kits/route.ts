import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { createReadyKit, listReadyKits } from "@/server/services/kits";

export const GET = handle(async () => {
  await requireAdmin();
  return json(await listReadyKits());
});
export const POST = handle(async (req: Request) => {
  await requireAdmin();
  return json(await createReadyKit(await req.json()), 201);
});
