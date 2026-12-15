import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { createComponentType, listComponentTypes } from "@/server/services/components";

export const GET = handle(async () => {
  await requireAdmin();
  return json(await listComponentTypes());
});
export const POST = handle(async (req: Request) => {
  await requireAdmin();
  return json(await createComponentType(await req.json()), 201);
});
