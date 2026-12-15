import { handle, json } from "@/server/http";
import { publicCatalog } from "@/server/services/catalog";

export const GET = handle(async () => json(await publicCatalog()));
