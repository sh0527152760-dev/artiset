import type { Metadata } from "next";
import { TextPage } from "@/components/site/TextPage";
import { getSite } from "@/server/services/site";
import type { SettingValue } from "@/lib/settings";

export const metadata: Metadata = { title: "אודות | ARTISET" };

export default async function Page() {
  const pages = (await getSite()).settings.pages as SettingValue<"pages">;
  return <TextPage title="אודות" text={pages.about} />;
}
