import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { createKitType, listKitTypes } from "@/server/services/kits";

export const GET = handle(async () => {
  await requireAdmin();
  return json(await listKitTypes());
});
export const POST = handle(async (req: Request) => {
  await requireAdmin();
  return json(await createKitType(await req.json()), 201);
});
