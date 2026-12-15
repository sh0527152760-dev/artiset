import { HttpError, badRequest, handle, json } from "@/server/http";
import { clientIp, rateLimit } from "@/server/rate-limit";
import { addOrderNote, getOrder, submitWebsiteOrder } from "@/server/services/orders";
import { sendOrderEmails } from "@/server/services/order-mail";

/**
 * §5.6 / §9 order intake. multipart/form-data: "payload" (JSON) + files "file_0".."file_n".
 * Closed unless ORDERS_ENABLED=true. A honeypot field and a per-IP limit block spam.
 */
export const POST = handle(async (req: Request) => {
  if (process.env.ORDERS_ENABLED !== "true") throw new HttpError(503, "שליחת הזמנות עדיין לא פתוחה");
  if (!rateLimit(`order:${clientIp(req)}`, 8, 10 * 60_000)) throw new HttpError(429, "נשלחו יותר מדי בקשות. נסו שוב בעוד כמה דקות");
  let fd: FormData;
  try {
    fd = await req.formData();
  } catch {
    throw badRequest("הבקשה אינה תקינה");
  }
  if (String(fd.get("website") ?? "")) throw badRequest("הבקשה נחסמה");
  let payload: unknown;
  try {
    payload = JSON.parse(String(fd.get("payload") ?? ""));
  } catch {
    throw badRequest("פרטי ההזמנה אינם תקינים");
  }
  const files: { name: string; type: string; buf: Buffer }[] = [];
  for (let i = 0; i < 10; i++) {
    const f = fd.get(`file_${i}`);
    if (!f) break;
    if (typeof f === "string") throw badRequest("קובץ לא תקין");
    files.push({ name: f.name, type: f.type, buf: Buffer.from(await f.arrayBuffer()) });
  }
  const result = await submitWebsiteOrder(payload, files);
  if (!result.duplicate) {
    // the order is stored; an email failure is recorded but never reported as an order failure
    const order = await getOrder(result.order_id);
    const mail = await sendOrderEmails(order);
    const failed = [!mail.customer.ok && "ללקוח", !mail.admin.ok && "למנהלת"].filter(Boolean);
    if (failed.length) await addOrderNote(order.id, `שליחת מייל ${failed.join(" ו")} נכשלה`);
  }
  return json({ order_number: result.order_number, summary: result.summary }, result.duplicate ? 200 : 201);
});
