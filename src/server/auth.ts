import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { HttpError } from "./http";

/**
 * Single-administrator auth (§10). Credentials come from environment variables
 * (ADMIN_EMAIL, ADMIN_PASSWORD_HASH); the session is a signed, httpOnly cookie.
 */
export const SESSION_COOKIE = "artiset_admin";
const SESSION_HOURS = 12;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (32+ chars)");
  return new TextEncoder().encode(s);
}

// naive in-memory throttle against password guessing (per server instance)
const attempts = new Map<string, { n: number; until: number }>();

export async function verifyCredentials(email: string, password: string, ip: string): Promise<boolean> {
  const now = Date.now();
  const a = attempts.get(ip);
  if (a && a.until > now && a.n >= 5) throw new HttpError(429, "יותר מדי ניסיונות. נסי שוב בעוד כמה דקות");
  const hash = process.env.ADMIN_PASSWORD_HASH;
  // ADMIN_PASSWORD (plain, set in the host's secret settings) is accepted only when no hash is set
  const plain = hash ? null : process.env.ADMIN_PASSWORD;
  const adminEmail = process.env.ADMIN_EMAIL;
  const emailOk = !!adminEmail && email.trim().toLowerCase() === adminEmail.trim().toLowerCase();
  const ok =
    emailOk &&
    (hash
      ? await bcrypt.compare(password, hash)
      : !!plain && plain.length >= 8 && timingSafeEqual(createHash("sha256").update(password).digest(), createHash("sha256").update(plain).digest()));
  if (!ok) {
    const cur = a && a.until > now ? a : { n: 0, until: now + 10 * 60_000 };
    attempts.set(ip, { n: cur.n + 1, until: cur.until });
  } else attempts.delete(ip);
  return ok;
}

export async function createSession() {
  const token = await new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_HOURS}h`)
    .sign(secret());
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  });
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function isAdmin(): Promise<boolean> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload.role === "admin";
  } catch {
    return false;
  }
}

/** Call at the top of every admin route handler (server-side permission per action). */
export async function requireAdmin() {
  if (!(await isAdmin())) throw new HttpError(401, "נדרשת התחברות מנהלת");
}
