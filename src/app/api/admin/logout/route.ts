import { destroySession } from "@/server/auth";
import { handle, json } from "@/server/http";

export const POST = handle(async () => {
  await destroySession();
  return json({ ok: true });
});
