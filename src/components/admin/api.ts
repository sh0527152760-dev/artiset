"use client";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export async function api<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(url, {
    ...rest,
    headers: json !== undefined ? { "Content-Type": "application/json", ...(rest.headers ?? {}) } : rest.headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const data = await res.json().catch(() => null);
  if (res.status === 401 && typeof window !== "undefined" && !url.includes("/login")) {
    window.location.href = "/admin/login";
  }
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `שגיאה ${res.status}`, data?.details);
  return data as T;
}

export async function uploadImage(file: File, folder = "components") {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("folder", folder);
  return api<import("@/lib/types").ImageRef>("/api/admin/uploads/image", { method: "POST", body: fd });
}

export async function uploadSource(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  return api<import("@/lib/types").FileRef>("/api/admin/uploads/source", { method: "POST", body: fd });
}

export const mediaUrl = (key: string) => `/media/${key}`;

/** shekels string -> agorot integer (null when empty) */
export function toAgorot(v: string): number | null {
  const t = v.trim().replace(/[₪,\s]/g, "");
  if (t === "") return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return NaN;
  return Math.round(n * 100);
}
export const fromAgorot = (a: number | null | undefined) => (a === null || a === undefined ? "" : String(a / 100));

export function describeError(e: unknown): string {
  if (e instanceof ApiError) {
    const d = e.details;
    if (Array.isArray(d) && d.length) {
      const msgs = d.map((x: { message?: string; path?: unknown[] }) => (x.path?.length ? `${x.path.join(".")}: ` : "") + (x.message ?? "")).slice(0, 4);
      return `${e.message} — ${msgs.join("; ")}`;
    }
    return e.message;
  }
  return (e as Error)?.message ?? "שגיאה";
}
