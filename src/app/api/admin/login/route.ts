import { z } from "zod";
import { createSession, verifyCredentials } from "@/server/auth";
import { handle, json, parseBody, HttpError } from "@/server/http";

export const POST = handle(async (req: Request) => {
  const { email, password } = await parseBody(req, z.object({ email: z.string().max(200), password: z.string().max(200) }));
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (!(await verifyCredentials(email, password, ip))) throw new HttpError(401, "פרטי התחברות שגויים");
  await createSession();
  return json({ ok: true });
});
