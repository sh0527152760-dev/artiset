"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PURCHASE_STATUSES, consolidate, purchaseStatusLabel, type PurchaseAttributes } from "@/lib/orders";
import type { BuilderCatalog } from "@/components/builder/Builder";
import type { ImageRef } from "@/lib/types";
import { api, describeError } from "@/components/admin/api";
import { Button, Empty, ErrorBox, Field, Loading, Modal, PageHeader, Thumb, cx, inputCls, useToast } from "@/components/admin/ui";
import { addDays, fmtDate, today, type OrderListRow } from "./common";

type Row = {
  id: string;
  component_id: string | null;
  size_id: string | null;
  name: string;
  attributes: PurchaseAttributes;
  image: ImageRef | null;
  source_order_id: string | null;
  source_item_id: string | null;
  source_component_id: string | null;
  required_quantity: number | null;
  quantity: number;
  required_date: string;
  purchase_url: string | null;
  status: string;
  notes: string | null;
  needs_review: boolean;
  order_number: string | null;
  order_status: string | null;
};

const attrText = (a: PurchaseAttributes) =>
  Object.entries(a)
    .map(([k, v]) => `${k}: ${v}`)
    .join(" · ");

/** §8.8 business shopping list: one screen for all purchase rows, from orders and manual. */
export function PurchasingScreen() {
  const sp = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const [status, setStatus] = useState("to_buy");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [type, setType] = useState("");
  const [grouped, setGrouped] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Row | null>(null);
  const [manual, setManual] = useState(false);
  const [importIds, setImportIds] = useState<string[] | null>(sp.get("import") ? [sp.get("import")!] : null);
  const [openGroup, setOpenGroup] = useState<string | null>(null);

  const load = useCallback(async () => {
    const p = new URLSearchParams({ status });
    if (q.trim()) p.set("q", q.trim());
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    if (type) p.set("type", type);
    try {
      const list = await api<Row[]>(`/api/app/purchases?${p}`);
      setRows(list);
      setPicked((cur) => new Set([...cur].filter((id) => list.some((r) => r.id === id))));
      setError(null);
    } catch (e) {
      setError(describeError(e));
    }
  }, [status, q, from, to, type]);
  useEffect(() => {
    const t = setTimeout(() => void load(), 200);
    return () => clearTimeout(t);
  }, [load]);

  const types = useMemo(() => [...new Set((rows ?? []).map((r) => r.attributes["סוג"]).filter(Boolean))].sort(), [rows]);
  const groups = useMemo(() => (rows ? consolidate(rows) : []), [rows]);
  const t0 = today();

  const patch = async (id: string, p: Partial<Row>) => {
    try {
      const r = await api<Row>(`/api/app/purchases/${id}`, { method: "PATCH", json: p });
      setRows((rs) => rs?.map((x) => (x.id === id ? { ...x, ...r } : x)) ?? null);
    } catch (e) {
      toast(describeError(e), "error");
    }
  };
  const bulk = async (s: string) => {
    try {
      const r = await api<{ updated: number }>("/api/app/purchases/bulk-status", { method: "POST", json: { ids: [...picked], status: s } });
      toast(`${r.updated} שורות סומנו "${purchaseStatusLabel(s)}"`);
      setPicked(new Set());
      void load();
    } catch (e) {
      toast(describeError(e), "error");
    }
  };
  const duplicate = async (id: string) => {
    try {
      await api(`/api/app/purchases/${id}/duplicate`, { method: "POST" });
      toast("נוצרה שורה ידנית חדשה");
      void load();
    } catch (e) {
      toast(describeError(e), "error");
    }
  };
  const exportText = (sep: "," | "\t") => {
    const list = rows ?? [];
    const head = ["רכיב", "מאפיינים", "נדרש בהזמנה", "לרכישה", "תאריך נדרש", "הזמנה", "קישור", "סטטוס", "הערות"];
    const body = list.map((r) => [
      r.name,
      attrText(r.attributes),
      r.required_quantity?.toString() ?? "",
      String(r.quantity),
      fmtDate(r.required_date),
      r.order_number ?? "",
      r.purchase_url ?? "",
      purchaseStatusLabel(r.status),
      r.notes ?? "",
    ]);
    return [head, ...body].map((x) => x.map((c) => (sep === "," ? `"${c.replace(/"/g, '""')}"` : c.replace(/\s+/g, " "))).join(sep)).join("\n");
  };

  return (
    <div>
      <PageHeader title="רכש">
        <Button variant="secondary" onClick={() => setImportIds([])}>
          ייבוא מהזמנות
        </Button>
        <Button onClick={() => setManual(true)}>+ שורה ידנית</Button>
      </PageHeader>
      <p className="mb-3 text-sm text-neutral-500">רשימת קניות לעסק. סימון &quot;התקבל&quot; אינו מעדכן מלאי, והרכש אינו נרשם כהוצאה.</p>

      <div className="no-print mb-3 space-y-3 rounded-lg border bg-white p-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-48 flex-1 text-sm">
            <span className="mb-1 block text-neutral-600">חיפוש</span>
            <input className={inputCls} value={q} onChange={(e) => setQ(e.target.value)} placeholder="רכיב, מאפיין, הערה" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-neutral-600">סוג רכיב</span>
            <select className={inputCls} value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">הכל</option>
              {types.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-neutral-600">נדרש מ־</span>
            <input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-neutral-600">עד</span>
            <input type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-sm">
          {[...PURCHASE_STATUSES, { id: "all", label: "הכל" }].map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={status === s.id}
              onClick={() => setStatus(s.id)}
              className={cx("rounded-full border px-3 py-1", status === s.id ? "border-neutral-800 bg-neutral-800 text-white" : "bg-white")}
            >
              {s.label}
            </button>
          ))}
          <label className="mr-auto flex items-center gap-2">
            <input type="checkbox" checked={grouped} onChange={(e) => setGrouped(e.target.checked)} />
            תצוגה מאוחדת
          </label>
          <Button variant="ghost" onClick={() => void navigator.clipboard.writeText(exportText("\t")).then(() => toast("הרשימה הועתקה"))}>
            העתקה
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              const url = URL.createObjectURL(new Blob(["﻿" + exportText(",")], { type: "text/csv;charset=utf-8" }));
              Object.assign(document.createElement("a"), { href: url, download: `purchasing-${t0}.csv` }).click();
              URL.revokeObjectURL(url);
            }}
          >
            ייצוא
          </Button>
          <Button variant="ghost" onClick={() => window.print()}>
            הדפסה
          </Button>
        </div>
      </div>

      {picked.size > 0 && !grouped && (
        <div role="group" aria-label="פעולה על השורות שנבחרו" className="no-print mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-50 p-2 text-sm">
          <span>{picked.size} נבחרו:</span>
          {PURCHASE_STATUSES.map((s) => (
            <Button key={s.id} variant="secondary" onClick={() => void bulk(s.id)}>
              {s.label}
            </Button>
          ))}
        </div>
      )}

      {error && <ErrorBox>{error}</ErrorBox>}
      {!rows && !error && <Loading />}
      {rows?.length === 0 && <Empty>אין שורות רכש בסינון הזה.</Empty>}

      {rows && rows.length > 0 && !grouped && (
        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-right text-xs text-neutral-500">
              <tr>
                <th className="no-print p-2">
                  <input
                    type="checkbox"
                    aria-label="בחירת הכל"
                    checked={picked.size === rows.length}
                    onChange={(e) => setPicked(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())}
                  />
                </th>
                <th className="p-2">רכיב ומאפיינים</th>
                <th className="p-2">נדרש בהזמנה</th>
                <th className="p-2">לרכישה</th>
                <th className="p-2">תאריך נדרש</th>
                <th className="p-2">הזמנה</th>
                <th className="p-2">קישור</th>
                <th className="p-2">סטטוס</th>
                <th className="no-print p-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const late = r.status === "to_buy" && r.required_date < t0;
                const soon = r.status === "to_buy" && !late && r.required_date <= addDays(t0, 5);
                return (
                  <tr key={r.id} className={cx("border-t align-top", r.status === "canceled" && "text-neutral-400")}>
                    <td className="no-print p-2">
                      <input
                        type="checkbox"
                        aria-label={`בחירת ${r.name}`}
                        checked={picked.has(r.id)}
                        onChange={(e) => {
                          const n = new Set(picked);
                          if (e.target.checked) n.add(r.id);
                          else n.delete(r.id);
                          setPicked(n);
                        }}
                      />
                    </td>
                    <td className="p-2">
                      <div className="flex gap-2">
                        <Thumb image={r.image} alt={r.name} size={36} />
                        <div>
                          <span className="font-medium">{r.name}</span>
                          <span className="block text-xs text-neutral-500">{attrText(r.attributes)}</span>
                          {r.notes && <span className="block text-xs">{r.notes}</span>}
                          {r.needs_review && (
                            <button
                              type="button"
                              className="mt-1 rounded bg-amber-100 px-1.5 text-xs text-amber-900"
                              title="ההזמנה השתנתה או בוטלה אחרי הייבוא. לחיצה מסמנת שנבדק"
                              onClick={() => void patch(r.id, { needs_review: false })}
                            >
                              ההזמנה השתנתה · לבדיקה ✓
                            </button>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="p-2">{r.required_quantity ?? "—"}</td>
                    <td className="p-2">
                      <input
                        type="number"
                        min={1}
                        aria-label={`כמות לרכישה ${r.name}`}
                        className={cx(inputCls, "w-20")}
                        defaultValue={r.quantity}
                        onBlur={(e) => {
                          const v = Math.floor(Number(e.target.value));
                          if (v >= 1 && v !== r.quantity) void patch(r.id, { quantity: v });
                          else e.target.value = String(r.quantity);
                        }}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="date"
                        aria-label={`תאריך נדרש ${r.name}`}
                        className={cx(inputCls, "w-36", late && "border-red-400 text-red-700", soon && "border-amber-400")}
                        value={r.required_date}
                        onChange={(e) => e.target.value && void patch(r.id, { required_date: e.target.value })}
                      />
                      {late && <span className="block text-xs text-red-700">באיחור</span>}
                    </td>
                    <td className="p-2">
                      {r.source_order_id ? (
                        <Link className="underline" href={`/app/orders/${r.source_order_id}`}>
                          {r.order_number}
                        </Link>
                      ) : (
                        <span className="text-xs text-neutral-500">ידני</span>
                      )}
                    </td>
                    <td className="p-2">
                      {r.purchase_url ? (
                        <a href={r.purchase_url} target="_blank" rel="noreferrer" className="underline">
                          לרכישה
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="p-2">
                      <select
                        aria-label={`סטטוס ${r.name}`}
                        className={cx(inputCls, "w-auto")}
                        value={r.status}
                        onChange={(e) => void patch(r.id, { status: e.target.value })}
                      >
                        {PURCHASE_STATUSES.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="no-print whitespace-nowrap p-2 text-xs">
                      <button type="button" className="underline" onClick={() => setEditing(r)}>
                        עריכה
                      </button>{" "}
                      <button type="button" className="underline" onClick={() => void duplicate(r.id)}>
                        שכפול
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {rows && rows.length > 0 && grouped && (
        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-right text-xs text-neutral-500">
              <tr>
                <th className="p-2">רכיב ומאפיינים</th>
                <th className="p-2">סה״כ לרכישה</th>
                <th className="p-2">נדרש לכל המוקדם</th>
                <th className="p-2">סטטוס</th>
                <th className="p-2">מקורות</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.key} className="border-t align-top">
                  <td className="p-2">
                    <span className="font-medium">{g.name}</span>
                    <span className="block text-xs text-neutral-500">{attrText(g.attributes)}</span>
                  </td>
                  <td className="p-2 text-lg font-semibold">{g.quantity}</td>
                  <td className="p-2">{fmtDate(g.earliest)}</td>
                  <td className="p-2">{purchaseStatusLabel(g.status)}</td>
                  <td className="p-2">
                    <button type="button" className="text-xs underline" onClick={() => setOpenGroup(openGroup === g.key ? null : g.key)}>
                      {g.rows.length} שורות {openGroup === g.key ? "▲" : "▼"}
                    </button>
                    {openGroup === g.key && (
                      <ul className="mt-1 space-y-0.5 text-xs">
                        {g.rows.map((r) => (
                          <li key={r.id}>
                            {r.order_number ? `הזמנה ${r.order_number}` : "ידני"}: {r.quantity} · {fmtDate(r.required_date)}{" "}
                            <button type="button" className="underline" onClick={() => setEditing(r)}>
                              עריכה
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="p-2 text-xs text-neutral-500">האיחוד הוא תצוגה בלבד: עריכת כמות או תאריך נעשית בשורות המקור.</p>
        </div>
      )}

      {editing && (
        <EditModal
          row={editing}
          onClose={() => setEditing(null)}
          onSave={async (p) => {
            await patch(editing.id, p);
            setEditing(null);
          }}
        />
      )}
      {manual && (
        <ManualModal
          onClose={() => setManual(false)}
          onCreated={() => {
            setManual(false);
            void load();
          }}
        />
      )}
      {importIds && (
        <ImportModal
          initial={importIds}
          onClose={() => {
            setImportIds(null);
            if (sp.get("import")) router.replace("/app/purchasing");
          }}
          onDone={() => {
            setImportIds(null);
            if (sp.get("import")) router.replace("/app/purchasing");
            void load();
          }}
        />
      )}
    </div>
  );
}

/** A labelled group for controls that must not sit inside a <label> (buttons, several inputs). */
function Group({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="text-sm">
      <legend className="mb-1 font-medium text-neutral-700">{label}</legend>
      {children}
      {hint && <span className="mt-1 block text-xs text-neutral-500">{hint}</span>}
    </fieldset>
  );
}

function AttributesEditor({ value, onChange }: { value: PurchaseAttributes; onChange: (a: PurchaseAttributes) => void }) {
  const entries = Object.entries(value);
  const setAt = (i: number, k: string, v: string) => {
    onChange(Object.fromEntries(entries.map((e, j) => (j === i ? [k, v] : e))));
  };
  return (
    <div className="space-y-1 text-sm">
      {entries.map(([k, v], i) => (
        <div key={i} className="flex gap-2">
          <input aria-label="מאפיין" className={cx(inputCls, "w-28")} value={k} onChange={(e) => setAt(i, e.target.value, v)} />
          <input aria-label={`ערך ${k}`} className={inputCls} value={v} onChange={(e) => setAt(i, k, e.target.value)} />
          <button type="button" className="text-xs text-red-700" onClick={() => onChange(Object.fromEntries(entries.filter((_, j) => j !== i)))} aria-label="הסרת מאפיין">
            ✕
          </button>
        </div>
      ))}
      <button type="button" className="text-xs underline" onClick={() => onChange({ ...value, [`מאפיין ${entries.length + 1}`]: "" })}>
        + מאפיין (צבע, צבע בסיס, צורה, מידה, דגם…)
      </button>
    </div>
  );
}

const cleanAttrs = (a: PurchaseAttributes) => Object.fromEntries(Object.entries(a).filter(([k, v]) => k.trim() && v.trim()));

function EditModal({ row, onClose, onSave }: { row: Row; onClose: () => void; onSave: (p: Partial<Row>) => Promise<void> }) {
  const [d, setD] = useState({ ...row, purchase_url: row.purchase_url ?? "", notes: row.notes ?? "" });
  return (
    <Modal open title={`עריכת שורת רכש`} onClose={onClose}>
      <div className="space-y-3">
        {row.source_order_id && (
          <p className="text-xs text-neutral-500">
            מקור: הזמנה {row.order_number} · נדרש בהזמנה {row.required_quantity}. שינוי כאן אינו משנה את ההזמנה.
          </p>
        )}
        <Field label="שם">
          <input className={inputCls} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
        </Field>
        <Group label="מאפיינים">
          <AttributesEditor value={d.attributes} onChange={(a) => setD({ ...d, attributes: a })} />
        </Group>
        <div className="grid grid-cols-2 gap-3">
          <Field label="כמות לרכישה">
            <input type="number" min={1} className={inputCls} value={d.quantity} onChange={(e) => setD({ ...d, quantity: Math.max(1, Math.floor(Number(e.target.value)) || 1) })} />
          </Field>
          <Field label="תאריך נדרש">
            <input type="date" className={inputCls} value={d.required_date} onChange={(e) => setD({ ...d, required_date: e.target.value })} />
          </Field>
        </div>
        <Field label="קישור לרכישה">
          <input className={inputCls} dir="ltr" value={d.purchase_url} onChange={(e) => setD({ ...d, purchase_url: e.target.value })} />
        </Field>
        <Field label="הערות">
          <textarea className={inputCls} rows={2} value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} />
        </Field>
        <Button
          onClick={() =>
            void onSave({
              name: d.name,
              attributes: cleanAttrs(d.attributes),
              quantity: d.quantity,
              required_date: d.required_date,
              purchase_url: d.purchase_url,
              notes: d.notes,
            })
          }
        >
          שמירה
        </Button>
      </div>
    </Modal>
  );
}

function ManualModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const toast = useToast();
  const [catalog, setCatalog] = useState<BuilderCatalog | null>(null);
  const [mode, setMode] = useState<"catalog" | "free">("catalog");
  const [poolId, setPoolId] = useState("");
  const [compId, setCompId] = useState("");
  const [sizeId, setSizeId] = useState("");
  const [d, setD] = useState({ name: "", attributes: {} as PurchaseAttributes, quantity: 1, required_date: addDays(today(), 7), purchase_url: "", notes: "" });
  useEffect(() => {
    api<BuilderCatalog>("/api/admin/catalog").then(setCatalog).catch(() => setMode("free"));
  }, []);
  const pool = catalog?.component_types.find((t) => t.id === poolId);
  const comps = catalog?.components.filter((c) => c.type_id === poolId) ?? [];
  const comp = comps.find((c) => c.id === compId);
  const isTassel = !!pool && /גדיל/.test(pool.name);

  const choose = (id: string) => {
    setCompId(id);
    setSizeId("");
    const c = comps.find((x) => x.id === id);
    if (c && pool) {
      const color = catalog!.tags.find((t) => t.id === c.color_tag_id)?.name;
      setD({ ...d, name: c.name, attributes: { "סוג": pool.name, ...(color ? { "צבע": color } : {}), ...(isTassel ? { "צבע בסיס": "" } : {}) } });
    }
  };
  const save = async () => {
    const attrs = cleanAttrs(d.attributes);
    if (mode === "catalog" && comp?.sizes.length && !sizeId) return toast("יש לבחור מידה", "error");
    if (isTassel && (!attrs["צבע"] || !attrs["צבע בסיס"])) return toast("לגדיל יש להזין צבע וצבע בסיס (זהב/כסף)", "error");
    try {
      await api("/api/app/purchases", {
        method: "POST",
        json: {
          component_id: mode === "catalog" ? compId || null : null,
          size_id: mode === "catalog" ? sizeId || null : null,
          ...d,
          attributes: attrs,
        },
      });
      toast("השורה נוספה");
      onCreated();
    } catch (e) {
      toast(describeError(e), "error");
    }
  };
  return (
    <Modal open title="שורת רכש ידנית" onClose={onClose}>
      <div className="space-y-3">
        <div className="flex gap-2 text-sm" role="group">
          <Button variant={mode === "catalog" ? "primary" : "secondary"} onClick={() => setMode("catalog")}>
            מתוך הקטלוג
          </Button>
          <Button variant={mode === "free" ? "primary" : "secondary"} onClick={() => setMode("free")}>
            רכיב שאינו בקטלוג
          </Button>
        </div>
        {mode === "catalog" && catalog && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="מאגר">
              <select className={inputCls} value={poolId} onChange={(e) => (setPoolId(e.target.value), setCompId(""), setSizeId(""))}>
                <option value="">בחירה…</option>
                {catalog.component_types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="רכיב">
              <select className={inputCls} value={compId} onChange={(e) => choose(e.target.value)} disabled={!poolId}>
                <option value="">בחירה…</option>
                {comps.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            {comp && comp.sizes.length > 0 && (
              <Field label="מידה">
                <select
                  className={inputCls}
                  value={sizeId}
                  onChange={(e) => {
                    setSizeId(e.target.value);
                    const s = comp.sizes.find((x) => x.id === e.target.value);
                    setD({ ...d, attributes: { ...d.attributes, "מידה": s?.label ?? "" } });
                  }}
                >
                  <option value="">בחירה…</option>
                  {comp.sizes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </div>
        )}
        <Field label="שם">
          <input className={inputCls} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
        </Field>
        <Group label="מאפיינים" hint={mode === "free" ? "אפשר לרשום מידה, צבע, צורה או דגם ידנית" : undefined}>
          <AttributesEditor value={d.attributes} onChange={(a) => setD({ ...d, attributes: a })} />
        </Group>
        <div className="grid grid-cols-2 gap-3">
          <Field label="כמות">
            <input type="number" min={1} className={inputCls} value={d.quantity} onChange={(e) => setD({ ...d, quantity: Math.max(1, Math.floor(Number(e.target.value)) || 1) })} />
          </Field>
          <Field label="תאריך נדרש">
            <input type="date" className={inputCls} value={d.required_date} onChange={(e) => setD({ ...d, required_date: e.target.value })} />
          </Field>
        </div>
        <Field label="קישור לרכישה">
          <input className={inputCls} dir="ltr" value={d.purchase_url} onChange={(e) => setD({ ...d, purchase_url: e.target.value })} />
        </Field>
        <Field label="הערות">
          <textarea className={inputCls} rows={2} value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} />
        </Field>
        <Button onClick={() => void save()} disabled={!d.name.trim()}>
          הוספה
        </Button>
      </div>
    </Modal>
  );
}

type Preview = {
  order_id: string;
  order_number: string;
  customer_name: string;
  status: string;
  reference_date: string;
  reference_is_confirmed: boolean;
  candidates: {
    source_item_id: string;
    source_component_id: string;
    kit_name: string;
    name: string;
    image: ImageRef | null;
    attributes: PurchaseAttributes;
    required_quantity: number;
    blocked_reason: string | null;
    existing: { id: string; quantity: number; status: string; required_date: string } | null;
  }[];
};

type Choice = { on: boolean; quantity: number; date: string; name: string; attributes: PurchaseAttributes };

/** Preview window: choose components, change quantity, attributes and date before saving (§8.8). */
function ImportModal({ initial, onClose, onDone }: { initial: string[]; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [orderIds, setOrderIds] = useState<string[]>(initial);
  const [openOrders, setOpenOrders] = useState<OrderListRow[]>([]);
  const [preview, setPreview] = useState<Preview[] | null>(null);
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [batchDate, setBatchDate] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<OrderListRow[]>("/api/app/orders?status=new,in_progress,approved,preparing&sort=target").then(setOpenOrders).catch(() => {});
  }, []);
  useEffect(() => {
    if (!orderIds.length) {
      setPreview(null);
      return;
    }
    api<Preview[]>("/api/app/purchases/import-preview", { method: "POST", json: { order_ids: orderIds } })
      .then((p) => {
        setPreview(p);
        const c: Record<string, Choice> = {};
        for (const o of p)
          for (const x of o.candidates)
            c[`${o.order_id}|${x.source_item_id}|${x.source_component_id}`] = {
              on: !x.existing && !x.blocked_reason,
              quantity: x.existing?.quantity ?? x.required_quantity,
              date: x.existing?.required_date ?? "",
              name: x.name,
              attributes: x.attributes,
            };
        setChoices(c);
      })
      .catch((e) => toast(describeError(e), "error"));
  }, [orderIds, toast]);

  const save = async () => {
    const rows = Object.entries(choices)
      .filter(([, c]) => c.on && c.quantity > 0)
      .map(([k, c]) => {
        const [order_id, source_item_id, source_component_id] = k.split("|");
        return { order_id, source_item_id, source_component_id, quantity: c.quantity, name: c.name, attributes: c.attributes, required_date: c.date || batchDate };
      });
    if (!rows.length) return toast("לא נבחרו רכיבים (כמות אפס אינה יוצרת שורה)", "error");
    if (rows.some((r) => !r.required_date)) return toast("יש לבחור תאריך נדרש לכל השורות שנבחרו", "error");
    setBusy(true);
    try {
      const r = await api<{ created: number; updated: number }>("/api/app/purchases/import", { method: "POST", json: { rows } });
      toast(`נוספו ${r.created} שורות${r.updated ? `, עודכנו ${r.updated}` : ""}`);
      onDone();
    } catch (e) {
      toast(describeError(e), "error");
      setBusy(false);
    }
  };

  return (
    <Modal open title="הוספת רכיבים לרכש" onClose={onClose} wide>
      <div className="space-y-4 text-sm">
        <div>
          <p className="mb-1 font-medium">הזמנות</p>
          <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
            {openOrders.map((o) => (
              <label key={o.id} className={cx("cursor-pointer rounded-full border px-2.5 py-1 text-xs", orderIds.includes(o.id) && "border-neutral-800 bg-neutral-800 text-white")}>
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={orderIds.includes(o.id)}
                  onChange={(e) => setOrderIds(e.target.checked ? [...orderIds, o.id] : orderIds.filter((x) => x !== o.id))}
                />
                {o.order_number} · {o.customer_name} · יעד {fmtDate(o.confirmed_delivery_date ?? o.target_date)}
              </label>
            ))}
            {openOrders.length === 0 && <span className="text-neutral-500">אין הזמנות פתוחות</span>}
          </div>
        </div>
        {preview && (
          <>
            <div className="flex flex-wrap items-end gap-3 rounded-md bg-neutral-50 p-3">
              <Field label="תאריך נדרש לשורות שנבחרו" hint="תאריך קבלת חומר הגלם אצלך, לפני האספקה. לא מחושב אוטומטית">
                <input type="date" className={inputCls} value={batchDate} onChange={(e) => setBatchDate(e.target.value)} />
              </Field>
            </div>
            {preview.map((o) => (
              <div key={o.order_id}>
                <p className="mb-1 font-semibold">
                  הזמנה {o.order_number} · {o.customer_name} ·{" "}
                  <span className="font-normal text-neutral-600">
                    {o.reference_is_confirmed ? "אספקה מאושרת" : "יעד מבוקש"} {fmtDate(o.reference_date)} (לייחוס בלבד)
                  </span>
                </p>
                <div className="overflow-x-auto rounded border">
                  <table className="w-full">
                    <thead className="bg-neutral-50 text-right text-xs text-neutral-500">
                      <tr>
                        <th className="p-1.5" />
                        <th className="p-1.5">רכיב</th>
                        <th className="p-1.5">נדרש</th>
                        <th className="p-1.5">לרכישה</th>
                        <th className="p-1.5">תאריך (אם שונה)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {o.candidates.map((x) => {
                        const k = `${o.order_id}|${x.source_item_id}|${x.source_component_id}`;
                        const c = choices[k];
                        if (!c) return null;
                        const setC = (p: Partial<Choice>) => setChoices({ ...choices, [k]: { ...c, ...p } });
                        return (
                          <tr key={k} className={cx("border-t align-top", x.blocked_reason && "bg-amber-50")}>
                            <td className="p-1.5">
                              <input type="checkbox" aria-label={`בחירת ${x.name}`} disabled={!!x.blocked_reason} checked={c.on} onChange={(e) => setC({ on: e.target.checked })} />
                            </td>
                            <td className="p-1.5">
                              <span className="font-medium">{x.name}</span>
                              <span className="block text-xs text-neutral-500">
                                {x.kit_name} · {attrText(x.attributes)}
                              </span>
                              {x.blocked_reason && <span className="block text-xs text-amber-800">{x.blocked_reason}</span>}
                              {x.existing && (
                                <span className="block text-xs text-emerald-700">
                                  כבר ברכש ({x.existing.quantity}, {purchaseStatusLabel(x.existing.status)}). סימון יעדכן את השורה הקיימת
                                </span>
                              )}
                            </td>
                            <td className="p-1.5">{x.required_quantity}</td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min={0}
                                aria-label={`כמות לרכישה ${x.name}`}
                                className={cx(inputCls, "w-20")}
                                value={c.quantity}
                                onChange={(e) => setC({ quantity: Math.max(0, Math.floor(Number(e.target.value)) || 0) })}
                              />
                            </td>
                            <td className="p-1.5">
                              <input type="date" aria-label={`תאריך נדרש ${x.name}`} className={cx(inputCls, "w-36")} value={c.date} onChange={(e) => setC({ date: e.target.value })} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
            <Button onClick={() => void save()} disabled={busy}>
              שמירה לרכש
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}
