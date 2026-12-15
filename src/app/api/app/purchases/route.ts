import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { createManualPurchase, listPurchases, purchaseListQuery } from "@/server/services/purchasing";

export const GET = handle(async (req: Request) => {
  await requireAdmin();
  return json(await listPurchases(purchaseListQuery.parse(Object.fromEntries(new URL(req.url).searchParams))));
});

export const POST = handle(async (req: Request) => {
  await requireAdmin();
  return json(await createManualPurchase(await req.json()), 201);
});
