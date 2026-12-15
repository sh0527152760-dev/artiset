import { PageBand } from "@/components/site/PageBand";
import type { Metadata } from "next";
import { getSite } from "@/server/services/site";
import type { SettingValue } from "@/lib/settings";

export const metadata: Metadata = { title: "צור קשר | ARTISET" };

/** Contact details from settings. A contact form that emails the business comes with phase 4 (email provider). */
export default async function ContactPage() {
  const b = (await getSite()).settings.business as SettingValue<"business">;
  const wa = b.whatsapp.replace(/[^\d]/g, "").replace(/^0/, "972");
  return (
    <>
      <PageBand title="צור קשר" />
      <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="frame-offset grid gap-3 bg-white p-8 text-lg">
        {b.phone && (
          <p>
            טלפון: <a className="underline" dir="ltr" href={`tel:${b.phone}`}>{b.phone}</a>
          </p>
        )}
        {wa && (
          <p>
            <a className="underline" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer">
              שליחת הודעת WhatsApp
            </a>
          </p>
        )}
        {b.email && (
          <p>
            מייל: <a className="underline" href={`mailto:${b.email}`}>{b.email}</a>
          </p>
        )}
        {b.address && <p>{b.address}</p>}
        {b.hours && <p className="text-base text-neutral-600">{b.hours}</p>}
        {!b.phone && !b.email && !wa && <p className="text-base text-neutral-500">פרטי הקשר יתווספו בקרוב.</p>}
      </div>
    </div>
    </>
  );
}
