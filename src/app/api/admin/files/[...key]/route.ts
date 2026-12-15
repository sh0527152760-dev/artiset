import { requireAdmin } from "@/server/auth";
import { handle } from "@/server/http";
import { storage, assertSafeKey } from "@/server/storage";

/** Private files (source graphics, later order attachments): admin only, download. */
export const GET = handle(async (req: Request, ctx: RouteContext<"/api/admin/files/[...key]">) => {
  await requireAdmin();
  const key = (await ctx.params).key.join("/");
  assertSafeKey(key);
  const buf = await storage().get("private", key);
  if (!buf) return new Response("Not found", { status: 404 });
  const name = new URL(req.url).searchParams.get("name") ?? key.split("/").pop()!;
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
