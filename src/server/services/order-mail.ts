import "server-only";
import { getDb, type DB } from "@/db";
import { formatILS } from "@/lib/pricing/pricing";
import { sendMail } from "@/server/mail";
import { getSetting } from "./catalog";
import type { OrderRow } from "./orders";

const fmtDate = (d: string | null) => (d ? d.split("-").reverse().join("/") : "");

/** Customer-facing summary: never includes costs or the internal tassel base color. */
function customerSummary(o: OrderRow) {
  const lines = o.items.map((l) => {
    const parts = l.components.map((c) => `${c.field_label || c.type_name}: ${c.name}${c.size_label ? ` (${c.size_label})` : ""}`);
    const pers = l.personalization.map((p) => `${p.label}: ${p.value}`);
    return [`• ${l.kit_name} × ${l.quantity} = ${formatILS(l.line_total)}`, ...[...parts, ...pers].map((x) => `   ${x}`)].join("\n");
  });
  const shipping =
    o.shipping_price === null ? `${o.delivery_method.label}: המחיר ייקבע בהמשך` : `${o.delivery_method.label}: ${formatILS(o.shipping_price)}`;
  return [
    ...lines,
    "",
    shipping,
    `סה״כ${o.shipping_price === null ? " (לא סופי)" : ""}: ${formatILS(o.total)}`,
  ].join("\n");
}

/**
 * Confirmation to the customer and notification to the admin after a reliable intake (§5.7, §9).
 * Returns per-recipient results; a failure is logged in the order history but never undoes the order.
 */
export async function sendOrderEmails(o: OrderRow, db: DB = getDb()) {
  const [business, ordersSettings] = await Promise.all([getSetting("business", db), getSetting("orders", db)]);
  const name = business.name || "ARTISET";
  const customerText = [
    `שלום ${o.customer_name},`,
    "",
    `קיבלנו את בקשת ההזמנה שלך. מספר ההזמנה: ${o.order_number}.`,
    `תאריך היעד שביקשת (${fmtDate(o.target_date)}) עדיין לא מאושר. נחזור אלייך לאישור ההזמנה, המחיר ומועד האספקה.`,
    ...(ordersSettings.customer_message ? ["", ordersSettings.customer_message] : []),
    "",
    customerSummary(o),
    "",
    name,
    ...[business.phone, business.email].filter(Boolean),
  ].join("\n");

  const adminTo = ordersSettings.notify_email || business.email || process.env.ADMIN_EMAIL || "";
  const appUrl = process.env.APP_URL ? `${process.env.APP_URL.replace(/\/$/, "")}/app/orders/${o.id}` : `/app/orders/${o.id}`;
  const adminText = [
    `הזמנה חדשה ${o.order_number} מ${o.source === "website" ? "האתר" : "הזנה ידנית"}`,
    `${o.customer_name}${o.organization ? ` · ${o.organization}` : ""}`,
    `${o.email} · ${o.phone}`,
    `תאריך יעד: ${fmtDate(o.target_date)}${o.event_date ? ` · פעילות: ${fmtDate(o.event_date)}` : ""}`,
    `ערכות: ${o.items.reduce((s, l) => s + l.quantity, 0)} · סה״כ: ${formatILS(o.total)}${o.shipping_price === null ? " (משלוח לא נקבע)" : ""}`,
    o.attachments.length ? `קבצים: ${o.attachments.length}` : "",
    o.customer_notes ? `הערות: ${o.customer_notes}` : "",
    "",
    appUrl,
  ]
    .filter((x) => x !== "")
    .join("\n");

  const [customer, admin] = await Promise.all([
    sendMail({ to: o.email, subject: `${name}: קיבלנו את בקשת ההזמנה ${o.order_number}`, text: customerText, replyTo: business.email || undefined }),
    sendMail({ to: adminTo, subject: `הזמנה חדשה ${o.order_number} · ${o.customer_name}`, text: adminText, replyTo: o.email }),
  ]);
  return { customer, admin };
}
