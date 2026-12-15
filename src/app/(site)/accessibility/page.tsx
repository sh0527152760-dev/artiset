import type { Metadata } from "next";
import { TextPage } from "@/components/site/TextPage";
import { getSite } from "@/server/services/site";
import type { SettingValue } from "@/lib/settings";

export const metadata: Metadata = { title: "הצהרת נגישות | ARTISET" };

export default async function Page() {
  const pages = (await getSite()).settings.pages as SettingValue<"pages">;
  return <TextPage title="הצהרת נגישות" text={pages.accessibility} />;
}
