import { handle, json } from "@/server/http";
import { computeQuote } from "@/server/services/quote";

export const POST = handle(async (req: Request) => json(await computeQuote(await req.json())));
