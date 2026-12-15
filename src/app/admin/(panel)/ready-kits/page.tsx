"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, describeError } from "@/components/admin/api";
import { Button, Empty, ErrorBox, Field, Loading, Modal, PageHeader, Thumb, cx, inputCls, useToast } from "@/components/admin/ui";
import type { ImageRef } from "@/lib/types";

type RK = { id: string; kit_type_id: string; name: string; images: ImageRef[]; is_active: boolean; featured: boolean; special_price: number | null };
type KT = { id: string; name: string };

export default function ReadyKitsPage() {
  const toast = useToast();
  const router = useRouter();
  const [list, setList] = useState<RK[] | null>(null);
  const [kts, setKts] = useState<KT[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [newKt, setNewKt] = useState<string | null>(null);
  const [series, setSeries] = useState<RK | null>(null);
  const [seriesNames, setSeriesNames] = useState("");
  const [filter, setFilter] = useState("all");

  const load = useCallback(async () => {
    try {
      const [r, k] = await Promise.all([api<RK[]>("/api/admin/ready-kits"), api<KT[]>("/api/admin/kit-types")]);
      setList(r);
      setKts(k);
    } catch (e) {
      setError(describeError(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const publish = async (ids: string[], published: boolean) => {
    try {
      const res = await api<{ id: string; ok: boolean; error?: string }[]>("/api/admin/ready-kits/publish", { method: "POST", json: { ids, published } });
      const bad = res.filter((r) => !r.ok);
      if (bad.length) toast(`${bad.length} ערכות לא עודכנו: ${bad[0].error}`, "error");
      else toast(published ? "פורסם" : "הועבר לטיוטה");
      setSel(new Set());
      load();
    } catch (e) {
      toast(describeError(e), "error");
    }
  };

  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!list) return <Loading />;
  const shown = list.filter((r) => filter === "all" || (filter === "published" ? r.is_active : !r.is_active));

  return (
    <div>
      <PageHeader title="ערכות מוכנות">
        <Button onClick={() => (kts.length ? setNewKt(kts[0].id) : toast("יש ליצור קודם סוג ערכה", "error"))}>+ ערכה חדשה</Button>
      </PageHeader>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select className={cx(inputCls, "max-w-40")} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="סינון">
          <option value="all">הכל</option>
          <option value="published">מפורסמות</option>
          <option value="draft">טיוטות</option>
        </select>
        {sel.size > 0 && (
          <>
            <span className="text-sm">נבחרו {sel.size}</span>
            <Button variant="secondary" onClick={() => publish([...sel], true)}>
              פרסום
            </Button>
            <Button variant="secondary" onClick={() => publish([...sel], false)}>
              העברה לטיוטה
            </Button>
          </>
        )}
      </div>
      {!shown.length ? (
        <Empty>אין ערכות להצגה</Empty>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {shown.map((r) => (
            <li key={r.id} className="rounded-lg border bg-white p-3">
              <div className="flex items-start justify-between">
                <input
                  type="checkbox"
                  aria-label={`בחירת ${r.name}`}
                  checked={sel.has(r.id)}
                  onChange={() =>
                    setSel((s) => {
                      const n = new Set(s);
                      if (n.has(r.id)) n.delete(r.id);
                      else n.add(r.id);
                      return n;
                    })
                  }
                />
                <span className={cx("rounded-full px-2 text-[11px]", r.is_active ? "bg-green-100 text-green-800" : "bg-neutral-100 text-neutral-600")}>
                  {r.is_active ? "מפורסם" : "טיוטה"}
                  {r.featured && " · בדף הבית"}
                </span>
              </div>
              <Link href={`/admin/ready-kits/${r.id}`} className="block">
                <div className="my-2 flex justify-center">
                  <Thumb image={r.images[0]} alt={r.name} size={120} />
                </div>
                <div className="font-medium">{r.name}</div>
                <div className="text-xs text-neutral-500">{kts.find((k) => k.id === r.kit_type_id)?.name}</div>
              </Link>
              <div className="mt-2 flex gap-1">
                <Button
                  variant="ghost"
                  onClick={async () => {
                    try {
                      const [c] = await api<RK[]>(`/api/admin/ready-kits/${r.id}/duplicate`, { method: "POST", json: { copies: [{}] } });
                      router.push(`/admin/ready-kits/${c.id}`);
                    } catch (e) {
                      toast(describeError(e), "error");
                    }
                  }}
                >
                  שכפול
                </Button>
                <Button variant="ghost" onClick={() => setSeries(r)}>
                  יצירת סדרה
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal open={!!newKt} onClose={() => setNewKt(null)} title="ערכה מוכנה חדשה">
        <div className="space-y-3">
          <Field label="סוג ערכה">
            <select className={inputCls} value={newKt ?? ""} onChange={(e) => setNewKt(e.target.value)}>
              {kts.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
          </Field>
          <Button
            onClick={async () => {
              try {
                const r = await api<RK>("/api/admin/ready-kits", { method: "POST", json: { kit_type_id: newKt, name: "ערכה חדשה" } });
                router.push(`/admin/ready-kits/${r.id}`);
              } catch (e) {
                toast(describeError(e), "error");
              }
            }}
          >
            יצירה כטיוטה
          </Button>
        </div>
      </Modal>

      <Modal open={!!series} onClose={() => setSeries(null)} title={`סדרה מתוך "${series?.name}"`}>
        <div className="space-y-3">
          <Field label="שם לכל עותק, שורה לכל עותק" hint="כל עותק נוצר כטיוטה עם אותם רכיבים. אחר כך אפשר להחליף בכל עותק תמונות, שם ורכיבים, ולפרסם מרוכז.">
            <textarea className={inputCls} rows={6} value={seriesNames} onChange={(e) => setSeriesNames(e.target.value)} />
          </Field>
          <Button
            disabled={!seriesNames.trim()}
            onClick={async () => {
              const names = seriesNames.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
              try {
                await api(`/api/admin/ready-kits/${series!.id}/duplicate`, { method: "POST", json: { copies: names.map((name) => ({ name })) } });
                toast(`נוצרו ${names.length} טיוטות`);
                setSeries(null);
                setSeriesNames("");
                setFilter("draft");
                load();
              } catch (e) {
                toast(describeError(e), "error");
              }
            }}
          >
            יצירה
          </Button>
        </div>
      </Modal>
    </div>
  );
}
