import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { createManualOrder, listOrders, listRow, orderListQuery } from "@/server/services/orders";

export const GET = handle(async (req: Request) => {
  await requireAdmin();
  const q = orderListQuery.parse(Object.fromEntries(new URL(req.url).searchParams));
  return json(await listOrders(q));
});

export const POST = handle(async (req: Request) => {
  await requireAdmin();
  return json(listRow(await createManualOrder(await req.json())), 201);
});
