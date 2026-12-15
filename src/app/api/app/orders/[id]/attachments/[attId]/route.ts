import { requireAdmin } from "@/server/auth";
import { handle, json } from "@/server/http";
import { setAttachmentApproval } from "@/server/services/orders";

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/app/orders/[id]/attachments/[attId]">) => {
  await requireAdmin();
  const { id, attId } = await ctx.params;
  const body = (await req.json()) as { approval?: unknown };
  return json(await setAttachmentApproval(id, attId, body.approval ?? null));
});
