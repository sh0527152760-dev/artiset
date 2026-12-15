import { requireAdmin } from "@/server/auth";
import { handle, json, parseBody } from "@/server/http";
import { createTag, listTags } from "@/server/services/tags";
import { tagInput } from "@/lib/validation";

export const GET = handle(async () => {
  await requireAdmin();
  return json(await listTags());
});
export const POST = handle(async (req: Request) => {
  await requireAdmin();
  return json(await createTag(await parseBody(req, tagInput)), 201);
});
