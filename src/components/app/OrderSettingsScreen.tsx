"use client";

import { useEffect, useState } from "react";
import { api, describeError } from "@/components/admin/api";
import { Button, ErrorBox, Field, Loading, PageHeader, inputCls, useToast } from "@/components/admin/ui";

type S = { notify_email: string; number_prefix: string; customer_message: string };

/** §7.5 business-app settings: notifications and order numbering. Secrets stay in env vars. */
export function OrderSettingsScreen() {
  const toast = useToast();
  const [s, setS] = useState<S | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<S>("/api/admin/settings/orders").then(setS).catch((e) => setError(describeError(e)));
  }, []);
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!s) return <Loading />;
  return (
    <div className="max-w-2xl">
      <PageHeader title="הגדרות הזמנות" />
      <div className="space-y-4 rounded-lg border bg-white p-4">
        <Field label="מייל להתראות על הזמנות חדשות" hint="ריק = מייל העסק מתוך תוכן האתר">
          <input className={inputCls} dir="ltr" value={s.notify_email} onChange={(e) => setS({ ...s, notify_email: e.target.value })} />
        </Field>
        <Field label="קידומת למספרי הזמנה" hint="אופציונלי, למשל A-. המספור עצמו רץ ברצף ואינו חוזר על עצמו">
          <input className={`${inputCls} w-32`} dir="ltr" value={s.number_prefix} onChange={(e) => setS({ ...s, number_prefix: e.target.value })} />
        </Field>
        <Field label="פסקה נוספת במייל האישור ללקוח" hint="למשל תנאי תשלום או זמני טיפול, לאחר שאושרו">
          <textarea className={inputCls} rows={4} value={s.customer_message} onChange={(e) => setS({ ...s, customer_message: e.target.value })} />
        </Field>
        <Button
          onClick={async () => {
            try {
              setS(await api<S>("/api/admin/settings/orders", { method: "PUT", json: s }));
              toast("נשמר");
            } catch (e) {
              toast(describeError(e), "error");
            }
          }}
        >
          שמירה
        </Button>
      </div>
    </div>
  );
}
