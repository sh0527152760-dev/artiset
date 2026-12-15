"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, describeError } from "@/components/admin/api";
import { Button, Empty, ErrorBox, Loading, PageHeader, Thumb, ils, useToast } from "@/components/admin/ui";
import type { ImageRef, KitField } from "@/lib/types";

type KitType = { id: string; name: string; image: ImageRef | null; fields: KitField[]; base_price: number; min_quantity: number; is_active: boolean };

export default function KitTypesPage() {
  const toast = useToast();
  const router = useRouter();
  const [list, setList] = useState<KitType[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => api<KitType[]>("/api/admin/kit-types").then(setList).catch((e) => setError(describeError(e))), []);
  useEffect(() => {
    load();
  }, [load]);
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!list) return <Loading />;
  return (
    <div>
      <PageHeader title="סוגי ערכות">
        <Button
          onClick={async () => {
            try {
              const k = await api<KitType>("/api/admin/kit-types", { method: "POST", json: { name: "סוג ערכה חדש", is_active: false } });
              router.push(`/admin/kit-types/${k.id}`);
            } catch (e) {
              toast(describeError(e), "error");
            }
          }}
        >
          + סוג ערכה חדש
        </Button>
      </PageHeader>
      {!list.length ? (
        <Empty>עוד אין סוגי ערכות. סוג ערכה מגדיר אילו בחירות יוצגו, למשל מחזיק מפתחות, סימנייה או מגנט.</Empty>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((k) => (
            <li key={k.id} className="flex gap-3 rounded-lg border bg-white p-3">
              <Thumb image={k.image} alt={k.name} size={64} />
              <div className="min-w-0 flex-1">
                <Link href={`/admin/kit-types/${k.id}`} className="font-semibold hover:underline">
                  {k.name}
                </Link>
                <p className="text-xs text-neutral-500">
                  {k.fields.length} שדות · בסיס {ils(k.base_price)} · מינימום {k.min_quantity} · {k.is_active ? "פעיל" : "מוסתר"}
                </p>
                <div className="mt-1 flex gap-1">
                  <Link href={`/admin/kit-types/${k.id}`} className="rounded px-2 py-1 text-sm hover:bg-neutral-100">
                    עריכה
                  </Link>
                  <Button
                    variant="ghost"
                    onClick={async () => {
                      try {
                        await api(`/api/admin/kit-types/${k.id}/duplicate`, { method: "POST" });
                        toast("שוכפל (מוסתר עד פרסום)");
                        load();
                      } catch (e) {
                        toast(describeError(e), "error");
                      }
                    }}
                  >
                    שכפול
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
