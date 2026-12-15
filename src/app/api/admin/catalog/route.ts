import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { publicCatalog } from "@/server/services/catalog";

export const GET = handle(async () => {
  await requireAdmin();
  return json(await publicCatalog(undefined, { admin: true }));
});
