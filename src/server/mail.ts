import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";

/**
 * Outgoing email (§5.7, §9). MAIL_DRIVER=smtp sends through SMTP_* settings.
 * Anything else ("log", the default) writes each message to storage/mail-outbox as JSON,
 * so development never sends real email. A failure never throws to the caller:
 * an order that was received stays received even if an email fails.
 */
export type Mail = { to: string; subject: string; text: string; html?: string; replyTo?: string };

export type MailResult = { ok: true } | { ok: false; error: string };

export async function sendMail(m: Mail): Promise<MailResult> {
  try {
    if (!m.to) return { ok: false, error: "no recipient" };
    if (process.env.MAIL_DRIVER === "smtp") {
      const t = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === "true",
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
      });
      await t.sendMail({ from: process.env.MAIL_FROM, to: m.to, subject: m.subject, text: m.text, html: m.html, replyTo: m.replyTo });
    } else {
      const dir = path.resolve(process.env.LOCAL_STORAGE_DIR || "./storage", "mail-outbox");
      await fs.mkdir(dir, { recursive: true });
      const file = `${new Date().toISOString().replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 8)}.json`;
      await fs.writeFile(path.join(dir, file), JSON.stringify({ ...m, logged_at: new Date().toISOString() }, null, 2));
    }
    return { ok: true };
  } catch (e) {
    console.error("[mail] failed", e);
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
