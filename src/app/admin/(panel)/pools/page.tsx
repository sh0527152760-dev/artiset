"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, describeError } from "@/components/admin/api";
import { Button, Empty, ErrorBox, Field, Loading, Modal, PageHeader, TextInput, Toggle, inputCls, useToast } from "@/components/admin/ui";
import { DISPLAY_TYPES, type DisplayType } from "@/lib/types";

type Pool = { id: string; name: string; selection_label: string; display_type: DisplayType; is_active: boolean; sort_order: number; item_count: number };

export default function PoolsPage() {
  const toast = useToast();
  const [pools, setPools] = useState<Pool[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<Partial<Pool> | null>(null);

  const load = useCallback(async () => {
    try {
      setPools(await api<Pool[]>("/api/admin/component-types"));
    } catch (e) {
      setError(describeError(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    if (!edit) return;
    try {
      const body = { name: edit.name, selection_label: edit.selection_label ?? "", display_type: edit.display_type ?? "gallery", is_active: edit.is_active ?? true };
      if (edit.id) await api(`/api/admin/component-types/${edit.id}`, { method: "PATCH", json: body });
      else await api("/api/admin/component-types", { method: "POST", json: body });
      toast("נשמר");
      setEdit(null);
      load();
    } catch (e) {
      toast(describeError(e), "error");
    }
  };

  const move = async (i: number, dir: -1 | 1) => {
    const list = [...(pools ?? [])];
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    setPools(list);
    await api("/api/admin/component-types/reorder", { method: "POST", json: { ids: list.map((p) => p.id) } }).catch((e) => toast(describeError(e), "error"));
  };

  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!pools) return <Loading />;
  return (
    <div>
      <PageHeader title="מאגרים">
        <Button onClick={() => setEdit({ display_type: "gallery", is_active: true, name: "", selection_label: "" })}>+ מאגר חדש</Button>
      </PageHeader>
      {!pools.length ? (
        <Empty>עוד אין מאגרים. מאגר הוא רשימת פריטים לבחירה, למשל משטחים, מדבקות או גדילים.</Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-right text-xs text-neutral-500">
              <tr>
                <th className="p-2">שם</th>
                <th className="p-2">סוג תצוגה</th>
                <th className="p-2">פריטים</th>
                <th className="p-2">מצב</th>
                <th className="p-2" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {pools.map((p, i) => (
                <tr key={p.id}>
                  <td className="p-2">
                    <Link href={`/admin/pools/${p.id}`} className="font-medium hover:underline">
                      {p.name}
                    </Link>
                    {p.selection_label && <div className="text-xs text-neutral-500">{p.selection_label}</div>}
                  </td>
                  <td className="p-2">{DISPLAY_TYPES.find((d) => d.id === p.display_type)?.label}</td>
                  <td className="p-2">{p.item_count}</td>
                  <td className="p-2">{p.is_active ? "פעיל" : <span className="text-neutral-400">מוסתר</span>}</td>
                  <td className="whitespace-nowrap p-2 text-left">
                    <Button variant="ghost" aria-label="למעלה" disabled={i === 0} onClick={() => move(i, -1)}>
                      ↑
                    </Button>
                    <Button variant="ghost" aria-label="למטה" disabled={i === pools.length - 1} onClick={() => move(i, 1)}>
                      ↓
                    </Button>
                    <Button variant="ghost" onClick={() => setEdit(p)}>
                      הגדרות
                    </Button>
                    <Link href={`/admin/pools/${p.id}`} className="mr-1 rounded-md px-3 py-1.5 text-sm hover:bg-neutral-100">
                      פריטים ←
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "הגדרות מאגר" : "מאגר חדש"}>
        {edit && (
          <div className="space-y-3">
            <Field label="שם המאגר">
              <TextInput value={edit.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            </Field>
            <Field label="כותרת בחירה ללקוח" hint='למשל "בחרי צבע גדיל"'>
              <TextInput value={edit.selection_label ?? ""} onChange={(e) => setEdit({ ...edit, selection_label: e.target.value })} />
            </Field>
            <Field label="סוג תצוגה" hint="סמלי צבע = רשימת צבעים כלליים לבחירה (גדילים, לולאות). לא ניתן להמיר מאגר עם פריטים מ/אל סוג זה.">
              <select className={inputCls} value={edit.display_type} onChange={(e) => setEdit({ ...edit, display_type: e.target.value as DisplayType })}>
                {DISPLAY_TYPES.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </Field>
            <Toggle label="פעיל" checked={edit.is_active ?? true} onChange={(v) => setEdit({ ...edit, is_active: v })} />
            <div className="flex justify-between border-t pt-3">
              {edit.id ? (
                <Button
                  variant="danger"
                  onClick={async () => {
                    if (!confirm("למחוק את המאגר? אפשר למחוק רק מאגר ריק")) return;
                    try {
                      await api(`/api/admin/component-types/${edit.id}`, { method: "DELETE" });
                      setEdit(null);
                      load();
                    } catch (e) {
                      toast(describeError(e), "error");
                    }
                  }}
                >
                  מחיקה
                </Button>
              ) : (
                <span />
              )}
              <Button onClick={save} disabled={!edit.name?.trim()}>
                שמירה
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
