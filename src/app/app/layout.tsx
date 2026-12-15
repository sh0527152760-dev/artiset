import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAdmin } from "@/server/auth";
import { AdminShell } from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "ניהול העסק | ARTISET", robots: { index: false, follow: false } };

/** §2 business-management app. Same single admin login as the site admin. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAdmin())) redirect("/admin/login");
  return <AdminShell>{children}</AdminShell>;
}
