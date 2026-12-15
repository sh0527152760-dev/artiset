import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what = "לא נמצא") => new HttpError(404, what);
export const badRequest = (msg: string, details?: unknown) => new HttpError(400, msg, details);
export const conflict = (msg: string, details?: unknown) => new HttpError(409, msg, details);

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

/** Wrap a route handler: maps HttpError / ZodError to JSON responses, hides internal errors. */
export function handle<Args extends unknown[]>(fn: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message, details: e.details }, e.status);
      if (e instanceof ZodError)
        return json({ error: "נתונים לא תקינים", details: e.issues.map((i) => ({ path: i.path, message: i.message })) }, 400);
      const pgCode = (e as { code?: string; cause?: { code?: string } })?.cause?.code ?? (e as { code?: string })?.code;
      if (pgCode === "23505") return json({ error: "רשומה כפולה" }, 409);
      if (pgCode === "23503") return json({ error: "הרשומה בשימוש או מפנה לרשומה שאינה קיימת" }, 409);
      if (pgCode === "23514") return json({ error: "ערך לא תקין" }, 400);
      console.error(e);
      return json({ error: "שגיאת שרת" }, 500);
    }
  };
}

export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw badRequest("גוף הבקשה אינו JSON תקין");
  }
  return schema.parse(body);
}
