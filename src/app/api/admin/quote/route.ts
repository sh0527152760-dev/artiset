import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { computeQuote } from "@/server/services/quote";

export const POST = handle(async (req: Request) => {
  await requireAdmin();
  return json(await computeQuote(await req.json(), { admin: true }));
});
