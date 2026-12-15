"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, describeError } from "./api";
import { BulkUpload } from "./BulkUpload";
import { ComponentForm, type AdminComponent } from "./ComponentForm";
import {
  Button,
  ColorSymbol,
  Empty,
  ErrorBox,
  Field,
  Loading,
  Modal,
  MoneyInput,
  PageHeader,
  TagPicker,
  TextInput,
  Thumb,
  Toggle,
  cx,
  ils,
  inputCls,
  useToast,
} from "./ui";
import type { DisplayType, PublicTag } from "@/lib/types";

type PoolType = { id: string; name: string; display_type: DisplayType; selection_label: string };

export function PoolScreen({ id }: { id: string }) {
  const [type, setType] = useState<PoolType | null>(null);
  const [tags, setTags] = useState<PublicTag[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    Promise.all([api<PoolType>(`/api/admin/component-types/${id}`), api<PublicTag[]>("/api/admin/tags")])
      .then(([t, tg]) => {
        setType(t);
        setTags(tg);
      })
      .catch((e) => setError(describeError(e)));
  }, [id]);
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!type) return <Loading />;
  return (
    <div>
      <Link href="/admin/pools" className="text-sm text-neutral-500 hover:underline">
        → כל המאגרים
      </Link>
      {type.display_type === "color_symbol" ? (
        <ColorPoolEditor type={type} tags={tags} />
      ) : (
        <ItemsManager type={type} tags={tags} setTags={setTags} />
      )}
    </div>
  );
}

// ------------------------------------------------------------------ regular pools

function ItemsManager({ type, tags, setTags }: { type: PoolType; tags: PublicTag[]; setTags: (t: PublicTag[]) => void }) {
  const toast = useToast();
  const [items, setItems] = useState<AdminComponent[] | null>(null);
  const [q, setQ] = useState("");
  const [tagId, setTagId] = useState("");
  const [avail, setAvail] = useState("all");
  const [view, setView] = useState<"grid" | "table">("grid");
  const [editing, setEditing] = useState<AdminComponent | "new" | null>(null);
  const [bulk, setBulk] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkEdit, setBulkEdit] = useState(false);
  const isText = type.display_type === "text";

  const load = useCallback(async () => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (tagId) sp.set("tag_id", tagId);
    if (avail !== "all") sp.set("availability", avail);
    try {
      setItems(await api<AdminComponent[]>(`/api/admin/component-types/${type.id}/components?${sp}`));
    } catch (e) {
      toast(describeError(e), "error");
    }
  }, [type.id, q, tagId, avail, toast]);
  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast(ok);
      load();
    } catch (e) {
      toast(describeError(e), "error");
    }
  };

  const move = async (i: number, dir: -1 | 1) => {
    if (!items || q || tagId || avail !== "all") return toast("שינוי סדר זמין רק בתצוגה ללא סינון", "error");
    const list = [...items];
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    setItems(list);
    await api("/api/admin/components/reorder", { method: "POST", json: { ids: list.map((c) => c.id) } }).catch((e) => toast(describeError(e), "error"));
  };

  const label = (c: AdminComponent) => (isText ? c.text || c.name : c.name) || "ללא שם";
  const toggleSel = (cid: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(cid)) n.delete(cid);
      else n.add(cid);
      return n;
    });

  return (
    <>
      <PageHeader title={type.name}>
        <Button variant="secondary" onClick={() => setBulk(true)}>
          {isText ? "הוספה מרוכזת של משפטים" : "העלאה מרוכזת"}
        </Button>
        <Button onClick={() => setEditing("new")}>+ פריט חדש</Button>
      </PageHeader>

      <div className="mb-3 flex flex-wrap items-end gap-2">
        <TextInput className="max-w-56" placeholder="חיפוש" value={q} onChange={(e) => setQ(e.target.value)} aria-label="חיפוש" />
        <select className={cx(inputCls, "max-w-44")} value={tagId} onChange={(e) => setTagId(e.target.value)} aria-label="סינון תגית">
          <option value="">כל התגיות</option>
          {tags.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select className={cx(inputCls, "max-w-40")} value={avail} onChange={(e) => setAvail(e.target.value)} aria-label="סינון זמינות">
          <option value="all">הכל</option>
          <option value="available">זמינים</option>
          <option value="unavailable">לא זמינים</option>
          <option value="hidden">מוסתרים</option>
        </select>
        <div className="mr-auto flex gap-1">
          <Button variant={view === "grid" ? "primary" : "secondary"} onClick={() => setView("grid")}>
            גריד
          </Button>
          <Button variant={view === "table" ? "primary" : "secondary"} onClick={() => setView("table")}>
            טבלה
          </Button>
        </div>
      </div>

      {selected.size > 0 && (
        <div className="sticky top-0 z-10 mb-3 flex items-center gap-2 rounded-md bg-neutral-800 px-3 py-2 text-sm text-white">
          נבחרו {selected.size}
          <Button variant="secondary" onClick={() => setBulkEdit(true)}>
            עריכה מרוכזת
          </Button>
          <Button variant="ghost" className="text-white hover:bg-neutral-700" onClick={() => setSelected(new Set())}>
            ניקוי בחירה
          </Button>
        </div>
      )}

      {!items ? (
        <Loading />
      ) : !items.length ? (
        <Empty>אין פריטים להצגה</Empty>
      ) : view === "grid" ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {items.map((c, i) => (
            <li key={c.id} className={cx("rounded-lg border bg-white p-2", (c.is_hidden || !c.is_available) && "opacity-60")}>
              <div className="flex items-start justify-between">
                <input type="checkbox" aria-label={`בחירת ${label(c)}`} checked={selected.has(c.id)} onChange={() => toggleSel(c.id)} />
                <span className="text-[11px] text-neutral-500">{c.is_hidden ? "מוסתר" : c.is_available ? "" : "לא זמין"}</span>
              </div>
              <button className="block w-full text-right" onClick={() => setEditing(c)}>
                {!isText && (
                  <div className="my-1 flex justify-center">
                    <Thumb image={c.image} alt={label(c)} size={110} />
                  </div>
                )}
                <div className={cx("text-sm font-medium", isText && "min-h-12 py-2")}>{label(c)}</div>
                <div className="text-xs text-neutral-500">
                  {ils(c.price)}
                  {c.sizes.length > 0 && ` · ${c.sizes.length} מידות`}
                </div>
              </button>
              <div className="mt-1 flex flex-wrap gap-0.5">
                <Button variant="ghost" className="px-1.5" aria-label="למעלה" onClick={() => move(i, -1)}>
                  ↑
                </Button>
                <Button variant="ghost" className="px-1.5" aria-label="למטה" onClick={() => move(i, 1)}>
                  ↓
                </Button>
                <Button variant="ghost" className="px-1.5" onClick={() => act(() => api(`/api/admin/components/${c.id}/duplicate`, { method: "POST" }), "שוכפל")}>
                  שכפול
                </Button>
                <Button
                  variant="ghost"
                  className="px-1.5"
                  onClick={() => act(() => api(`/api/admin/components/${c.id}`, { method: "PATCH", json: { is_hidden: !c.is_hidden } }), c.is_hidden ? "הוצג" : "הוסתר")}
                >
                  {c.is_hidden ? "הצגה" : "הסתרה"}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-right text-xs text-neutral-500">
              <tr>
                <th className="w-8 p-2">
                  <input
                    type="checkbox"
                    aria-label="בחירת הכל"
                    checked={items.length > 0 && items.every((c) => selected.has(c.id))}
                    onChange={(e) => setSelected(e.target.checked ? new Set(items.map((c) => c.id)) : new Set())}
                  />
                </th>
                {!isText && <th className="p-2">תמונה</th>}
                <th className="p-2">{isText ? "טקסט" : "שם"}</th>
                <th className="p-2">מחיר</th>
                <th className="p-2">עלות</th>
                <th className="p-2">מידות</th>
                <th className="p-2">מצב</th>
                <th className="p-2" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((c, i) => (
                <tr key={c.id} className={cx((c.is_hidden || !c.is_available) && "text-neutral-400")}>
                  <td className="p-2">
                    <input type="checkbox" aria-label={`בחירת ${label(c)}`} checked={selected.has(c.id)} onChange={() => toggleSel(c.id)} />
                  </td>
                  {!isText && (
                    <td className="p-2">
                      <Thumb image={c.image} alt={label(c)} size={40} />
                    </td>
                  )}
                  <td className="p-2">{label(c)}</td>
                  <td className="p-2">{ils(c.price)}</td>
                  <td className="p-2">{ils(c.cost)}</td>
                  <td className="p-2 text-xs">{c.sizes.map((s) => s.label + (s.is_available ? "" : " (מושבתת)")).join(", ")}</td>
                  <td className="p-2 text-xs">{c.is_hidden ? "מוסתר" : c.is_available ? "זמין" : "לא זמין"}</td>
                  <td className="whitespace-nowrap p-2 text-left">
                    <Button variant="ghost" aria-label="למעלה" onClick={() => move(i, -1)}>
                      ↑
                    </Button>
                    <Button variant="ghost" aria-label="למטה" onClick={() => move(i, 1)}>
                      ↓
                    </Button>
                    <Button variant="ghost" onClick={() => setEditing(c)}>
                      עריכה
                    </Button>
                    <Button variant="ghost" onClick={() => act(() => api(`/api/admin/components/${c.id}/duplicate`, { method: "POST" }), "שוכפל")}>
                      שכפול
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal side open={!!editing} onClose={() => setEditing(null)} title={editing === "new" ? "פריט חדש" : "עריכת פריט"}>
        {editing && (
          <>
            <ComponentForm
              typeId={type.id}
              displayType={type.display_type}
              initial={editing === "new" ? null : editing}
              tags={tags}
              onTagCreated={(t) => setTags([...tags, t])}
              onSaved={() => {
                setEditing(null);
                load();
              }}
              onCancel={() => setEditing(null)}
            />
            {editing !== "new" && (
              <Button
                variant="danger"
                className="mt-4"
                onClick={() =>
                  confirm("למחוק לצמיתות? אפשר למחוק רק פריט שלא נמצא בשימוש. אחרת עדיף להסתיר.") &&
                  act(async () => {
                    await api(`/api/admin/components/${editing.id}`, { method: "DELETE" });
                    setEditing(null);
                  }, "נמחק")
                }
              >
                מחיקה
              </Button>
            )}
          </>
        )}
      </Modal>

      <Modal wide open={bulk} onClose={() => setBulk(false)} title={isText ? "הוספה מרוכזת של משפטים" : "העלאה מרוכזת"}>
        {bulk && (
          <BulkUpload
            typeId={type.id}
            mode={isText ? "lines" : "images"}
            tags={tags}
            onTagCreated={(t) => setTags([...tags, t])}
            onDone={() => {
              setBulk(false);
              load();
            }}
          />
        )}
      </Modal>

      <Modal open={bulkEdit} onClose={() => setBulkEdit(false)} title={`עריכה מרוכזת (${selected.size})`}>
        {bulkEdit && (
          <BulkEditForm
            ids={[...selected]}
            tags={tags}
            onDone={() => {
              setBulkEdit(false);
              setSelected(new Set());
              load();
            }}
          />
        )}
      </Modal>
    </>
  );
}

function BulkEditForm({ ids, tags, onDone }: { ids: string[]; tags: PublicTag[]; onDone: () => void }) {
  const toast = useToast();
  const [price, setPrice] = useState<number | null>(null);
  const [setPriceOn, setSetPriceOn] = useState(false);
  const [availability, setAvailability] = useState("");
  const [hidden, setHidden] = useState("");
  const [add, setAdd] = useState<string[]>([]);
  const [remove, setRemove] = useState<string[]>([]);
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Toggle label="עדכון מחיר" checked={setPriceOn} onChange={setSetPriceOn} />
        {setPriceOn && <MoneyInput className="w-32" value={price} onChange={setPrice} />}
      </div>
      <Field label="זמינות">
        <select className={inputCls} value={availability} onChange={(e) => setAvailability(e.target.value)}>
          <option value="">ללא שינוי</option>
          <option value="1">זמין</option>
          <option value="0">לא זמין</option>
        </select>
      </Field>
      <Field label="הסתרה">
        <select className={inputCls} value={hidden} onChange={(e) => setHidden(e.target.value)}>
          <option value="">ללא שינוי</option>
          <option value="1">הסתרה</option>
          <option value="0">הצגה</option>
        </select>
      </Field>
      <Field label="הוספת תגיות">
        <TagPicker tags={tags} value={add} onChange={setAdd} />
      </Field>
      <Field label="הסרת תגיות">
        <TagPicker tags={tags} value={remove} onChange={setRemove} />
      </Field>
      <div className="flex justify-end border-t pt-3">
        <Button
          onClick={async () => {
            const set: Record<string, unknown> = {};
            if (setPriceOn) set.price = price ?? 0;
            if (availability) set.is_available = availability === "1";
            if (hidden) set.is_hidden = hidden === "1";
            if (add.length) set.add_tag_ids = add;
            if (remove.length) set.remove_tag_ids = remove;
            try {
              const r = await api<{ updated: number }>("/api/admin/components/bulk-edit", { method: "POST", json: { ids, set } });
              toast(`עודכנו ${r.updated} פריטים`);
              onDone();
            } catch (e) {
              toast(describeError(e), "error");
            }
          }}
        >
          החלה
        </Button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ color pools

type ColorRow = { color_tag_id: string; selected: boolean; price: number; cost: number | null; base_color_ids: string[] | null; existing: boolean };

/**
 * Color pool screen (§6.1): only marking colors from the central list. No item form,
 * no images, no color names. Uniform price + per-color override. Optional metal bases
 * (e.g. tassels) for all colors with per-color exceptions.
 */
function ColorPoolEditor({ type, tags }: { type: PoolType; tags: PublicTag[] }) {
  const toast = useToast();
  const colors = useMemo(() => tags.filter((t) => t.group === "color"), [tags]);
  const [rows, setRows] = useState<ColorRow[] | null>(null);
  const [uniform, setUniform] = useState<number | null>(0);
  const [useBases, setUseBases] = useState(false);
  const [busy, setBusy] = useState(false);
  const metal = colors.filter((c) => c.name === "זהב" || c.name === "כסף");

  const load = useCallback(async () => {
    const items = await api<AdminComponent[]>(`/api/admin/component-types/${type.id}/components`);
    setRows(
      colors.map((c) => {
        const it = items.find((i) => i.color_tag_id === c.id);
        return {
          color_tag_id: c.id,
          selected: !!it?.is_available,
          price: it?.price ?? 0,
          cost: it?.cost ?? null,
          base_color_ids: it?.base_color_ids ?? null,
          existing: !!it,
        };
      }),
    );
    setUseBases(items.some((i) => i.base_color_ids && i.base_color_ids.length));
  }, [type.id, colors]);
  useEffect(() => {
    load().catch((e) => toast(describeError(e), "error"));
  }, [load, toast]);

  if (!rows) return <Loading />;
  if (!colors.length)
    return (
      <Empty>
        עוד אין צבעים ברשימה המרכזית.{" "}
        <Link className="underline" href="/admin/tags">
          הוספת צבעים בתגיות
        </Link>
      </Empty>
    );

  const set = (id: string, p: Partial<ColorRow>) => setRows((rs) => rs!.map((r) => (r.color_tag_id === id ? { ...r, ...p } : r)));
  const nameOf = (id: string) => colors.find((c) => c.id === id)?.name ?? "";

  const save = async () => {
    setBusy(true);
    try {
      await api(`/api/admin/component-types/${type.id}/colors`, {
        method: "PUT",
        json: {
          colors: rows
            .filter((r) => r.selected || r.existing)
            .map((r) => ({
              color_tag_id: r.color_tag_id,
              selected: r.selected,
              price: r.price,
              cost: r.cost,
              base_color_ids: useBases ? r.base_color_ids ?? metal.map((m) => m.id) : null,
            })),
        },
      });
      toast("נשמר");
      await load();
    } catch (e) {
      toast(describeError(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title={type.name}>
        <Button onClick={save} disabled={busy}>
          {busy ? "שומר…" : "שמירה"}
        </Button>
      </PageHeader>
      <p className="mb-4 text-sm text-neutral-500">
        מאגר צבעים: מסמנים אילו צבעים כלליים זמינים. אין יצירת פריטים, תמונות או קודי צבע. ביטול סימון מבטל זמינות בלבד, וסימון מחדש משחזר את
        אותה אפשרות.
      </p>
      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-lg border bg-white p-3">
        <Field label="מחיר אחיד">
          <MoneyInput className="w-32" value={uniform} onChange={setUniform} />
        </Field>
        <Button variant="secondary" onClick={() => setRows(rows.map((r) => (r.selected ? { ...r, price: uniform ?? 0 } : r)))}>
          החלה על כל המסומנים
        </Button>
        <div className="mr-auto">
          <Toggle label="צבעי בסיס מתכת (לגדילים)" checked={useBases} onChange={setUseBases} />
        </div>
      </div>
      {useBases && metal.length < 2 && (
        <p className="mb-3 text-sm text-amber-700">כדי להגדיר בסיס יש להוסיף את הצבעים &quot;זהב&quot; ו&quot;כסף&quot; לרשימה המרכזית.</p>
      )}
      <div className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-neutral-50 text-right text-xs text-neutral-500">
            <tr>
              <th className="p-2">זמין</th>
              <th className="p-2">צבע</th>
              <th className="p-2">מחיר</th>
              <th className="p-2">עלות</th>
              {useBases && <th className="p-2">בסיסים אפשריים</th>}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.color_tag_id} className={cx(!r.selected && "text-neutral-400")}>
                <td className="p-2">
                  <input
                    type="checkbox"
                    aria-label={`סימון ${nameOf(r.color_tag_id)}`}
                    checked={r.selected}
                    onChange={(e) => set(r.color_tag_id, { selected: e.target.checked, price: e.target.checked && !r.existing ? uniform ?? 0 : r.price })}
                  />
                </td>
                <td className="p-2">
                  <span className="inline-flex items-center gap-2">
                    <ColorSymbol name={nameOf(r.color_tag_id)} size={18} />
                    {nameOf(r.color_tag_id)}
                  </span>
                </td>
                <td className="p-2">
                  <MoneyInput className="w-28" ariaLabel="מחיר" value={r.price} onChange={(v) => set(r.color_tag_id, { price: v ?? 0 })} />
                </td>
                <td className="p-2">
                  <MoneyInput className="w-28" ariaLabel="עלות" allowNull value={r.cost} onChange={(v) => set(r.color_tag_id, { cost: v })} />
                </td>
                {useBases && (
                  <td className="p-2">
                    <div className="flex gap-3">
                      {metal.map((m) => {
                        const cur = r.base_color_ids ?? metal.map((x) => x.id);
                        return (
                          <Toggle
                            key={m.id}
                            label={m.name}
                            checked={cur.includes(m.id)}
                            onChange={(on) => set(r.color_tag_id, { base_color_ids: on ? [...cur, m.id] : cur.filter((x) => x !== m.id) })}
                          />
                        );
                      })}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-neutral-500">הסמלים להמחשה בלבד. הגוון בפועל עשוי להשתנות.</p>
    </>
  );
}
