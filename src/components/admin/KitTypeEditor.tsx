"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, describeError, uploadImage } from "./api";
import { Button, ErrorBox, Field, Loading, Modal, MoneyInput, PageHeader, TextInput, Thumb, Toggle, cx, inputCls, useToast } from "./ui";
import { Builder, type BuilderCatalog } from "@/components/builder/Builder";
import type { ChoiceOption, FieldConditions, ImageRef, KitField, PublicComponent, Selections, SelectionMatch } from "@/lib/types";

type KitType = {
  id: string;
  name: string;
  description: string | null;
  image: ImageRef | null;
  fields: KitField[];
  base_price: number;
  min_quantity: number;
  duration: string | null;
  instructions: string | null;
  video: string | null;
  is_active: boolean;
};

type AdminCatalog = BuilderCatalog & { components: (PublicComponent & { color_tag_id: string | null })[] };

const INPUT_TYPES: { id: KitField["input_type"]; label: string }[] = [
  { id: "component", label: "רכיב ממאגר" },
  { id: "personalization", label: "משפט אישי (ללא / ממאגר / הזנה / קובץ)" },
  { id: "text", label: "טקסט חופשי" },
  { id: "choice", label: "בחירה מרשימה" },
  { id: "file", label: "קובץ" },
];

const newFieldId = () => "f_" + crypto.randomUUID().slice(0, 8);

export function KitTypeEditor({ id }: { id: string }) {
  const toast = useToast();
  const [kt, setKt] = useState<KitType | null>(null);
  const [catalog, setCatalog] = useState<AdminCatalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [previewSel, setPreviewSel] = useState<Selections>({});
  const [openField, setOpenField] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [k, c] = await Promise.all([api<KitType>(`/api/admin/kit-types/${id}`), api<AdminCatalog>("/api/admin/catalog")]);
      setKt(k);
      setCatalog(c);
    } catch (e) {
      setError(describeError(e));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!kt || !catalog) return <Loading />;

  const set = (p: Partial<KitType>) => setKt({ ...kt, ...p });
  const setField = (i: number, p: Partial<KitField>) => set({ fields: kt.fields.map((f, j) => (j === i ? { ...f, ...p } : f)) });
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= kt.fields.length) return;
    const fs = [...kt.fields];
    [fs[i], fs[j]] = [fs[j], fs[i]];
    set({ fields: fs });
  };

  const save = async () => {
    setBusy(true);
    setSaveError(null);
    try {
      const { id: _id, ...body } = kt;
      void _id;
      const saved = await api<KitType>(`/api/admin/kit-types/${id}`, { method: "PATCH", json: body });
      setKt(saved);
      const c = await api<AdminCatalog>("/api/admin/catalog");
      setCatalog(c);
      toast("נשמר");
    } catch (e) {
      setSaveError(describeError(e));
    } finally {
      setBusy(false);
    }
  };

  const previewCatalog: BuilderCatalog = { ...catalog, kit_types: catalog.kit_types.map((k) => (k.id === kt.id ? { ...k, ...kt } : k)) };

  return (
    <div>
      <Link href="/admin/kit-types" className="text-sm text-neutral-500 hover:underline">
        → כל סוגי הערכות
      </Link>
      <PageHeader title={kt.name || "סוג ערכה"}>
        <Button variant="secondary" onClick={() => setPreview(true)}>
          תצוגה מקדימה
        </Button>
        <Button onClick={save} disabled={busy}>
          {busy ? "שומר…" : "שמירה"}
        </Button>
      </PageHeader>
      {saveError && (
        <div className="mb-3">
          <ErrorBox>{saveError}</ErrorBox>
        </div>
      )}

      <section className="mb-6 grid gap-4 rounded-lg border bg-white p-4 md:grid-cols-2">
        <Field label="שם">
          <TextInput value={kt.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="משך פעילות" hint="למשל 45 דקות">
          <TextInput value={kt.duration ?? ""} onChange={(e) => set({ duration: e.target.value || null })} />
        </Field>
        <Field label="מחיר בסיס ליחידה" hint="יכול להיות 0">
          <MoneyInput value={kt.base_price} onChange={(v) => set({ base_price: v ?? 0 })} />
        </Field>
        <Field label="כמות מינימלית להזמנה">
          <TextInput type="number" min={1} value={kt.min_quantity} onChange={(e) => set({ min_quantity: Math.max(1, Math.floor(Number(e.target.value)) || 1) })} />
        </Field>
        <Field label="תיאור">
          <textarea className={inputCls} rows={3} value={kt.description ?? ""} onChange={(e) => set({ description: e.target.value || null })} />
        </Field>
        <Field label="הוראות הכנה">
          <textarea className={inputCls} rows={3} value={kt.instructions ?? ""} onChange={(e) => set({ instructions: e.target.value || null })} />
        </Field>
        <Field label="קישור לסרטון">
          <TextInput dir="ltr" value={kt.video ?? ""} onChange={(e) => set({ video: e.target.value || null })} />
        </Field>
        <div className="flex items-center gap-4">
          <Thumb image={kt.image} alt={kt.name} size={72} />
          <label className="text-sm">
            <span className="mb-1 block font-medium">תמונה</span>
            <input
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) set({ image: await uploadImage(f, "kit-types").catch((err) => (toast(describeError(err), "error"), kt.image)) });
              }}
            />
          </label>
        </div>
        <Toggle label="פעיל (מוצג באתר)" checked={kt.is_active} onChange={(v) => set({ is_active: v })} />
      </section>

      <h2 className="mb-2 font-semibold">שדות ההרכבה</h2>
      <p className="mb-3 text-sm text-neutral-500">סדר השדות הוא סדר התצוגה ללקוח. תנאים יכולים להתייחס רק לשדות שמופיעים לפניהם.</p>
      <ol className="space-y-2">
        {kt.fields.map((f, i) => (
          <li key={f.id} className="rounded-lg border bg-white">
            <div className="flex items-center gap-2 p-3">
              <span className="w-6 text-center text-xs text-neutral-400">{i + 1}</span>
              <button className="flex-1 text-right" onClick={() => setOpenField(openField === f.id ? null : f.id)} aria-expanded={openField === f.id}>
                <span className="font-medium">{f.label || "שדה ללא שם"}</span>
                <span className="mr-2 text-xs text-neutral-500">
                  {INPUT_TYPES.find((t) => t.id === f.input_type)?.label}
                  {f.component_type_id && ` · ${catalog.component_types.find((t) => t.id === f.component_type_id)?.name ?? ""}`}
                  {f.required ? " · חובה" : " · רשות"}
                  {` · כמות ${f.quantity}`}
                  {f.conditions?.show_if?.length ? " · מותנה" : ""}
                </span>
              </button>
              <Button variant="ghost" aria-label="למעלה" disabled={i === 0} onClick={() => move(i, -1)}>
                ↑
              </Button>
              <Button variant="ghost" aria-label="למטה" disabled={i === kt.fields.length - 1} onClick={() => move(i, 1)}>
                ↓
              </Button>
              <Button variant="ghost" onClick={() => set({ fields: [...kt.fields.slice(0, i + 1), { ...f, id: newFieldId(), label: f.label + " (עותק)" }, ...kt.fields.slice(i + 1)] })}>
                שכפול
              </Button>
              <Button variant="ghost" className="text-red-600" onClick={() => confirm("להסיר את השדה?") && set({ fields: kt.fields.filter((_, j) => j !== i) })}>
                הסרה
              </Button>
            </div>
            {openField === f.id && (
              <FieldEditor field={f} earlier={kt.fields.slice(0, i)} catalog={catalog} onChange={(p) => setField(i, p)} />
            )}
          </li>
        ))}
      </ol>
      <Button
        variant="secondary"
        className="mt-3"
        onClick={() => {
          const nf: KitField = { id: newFieldId(), label: "", input_type: "component", component_type_id: catalog.component_types[0]?.id ?? null, required: false, quantity: 1 };
          set({ fields: [...kt.fields, nf] });
          setOpenField(nf.id);
        }}
      >
        + הוספת שדה
      </Button>

      <Modal wide open={preview} onClose={() => setPreview(false)} title="תצוגה מקדימה של ממשק הלקוח">
        {preview && (
          <>
            <p className="mb-3 text-xs text-neutral-500">המחירים מחושבים לפי ההגדרות השמורות. שמרי כדי לראות שינויים בתמחור.</p>
            <Builder
              catalog={previewCatalog}
              kitTypeId={kt.id}
              selections={previewSel}
              onChange={(s) => setPreviewSel(s)}
              quantity={kt.min_quantity}
              quoteUrl="/api/admin/quote"
            />
          </>
        )}
      </Modal>
    </div>
  );
}

function ItemChecklist({
  items,
  value,
  onChange,
  colorName,
}: {
  items: AdminCatalog["components"];
  value: string[];
  onChange: (v: string[]) => void;
  colorName: Map<string, string>;
}) {
  return (
    <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto rounded border p-2">
      {items.map((c) => {
        const on = value.includes(c.id);
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== c.id) : [...value, c.id])}
            className={cx("rounded-full border px-2 py-0.5 text-xs", on ? "border-neutral-800 bg-neutral-800 text-white" : "bg-white")}
          >
            {(c.color_tag_id && colorName.get(c.color_tag_id)) || c.name || c.text}
          </button>
        );
      })}
      {!items.length && <span className="text-xs text-neutral-400">אין פריטים במאגר</span>}
    </div>
  );
}

function SizeChecklist({ items, value, onChange }: { items: AdminCatalog["components"]; value: string[]; onChange: (v: string[]) => void }) {
  const all = items.flatMap((c) => c.sizes.map((s) => ({ id: s.id, label: `${c.name} · ${s.label}` })));
  if (!all.length) return <span className="text-xs text-neutral-400">אין מידות</span>;
  return (
    <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded border p-2">
      {all.map((s) => {
        const on = value.includes(s.id);
        return (
          <button
            key={s.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== s.id) : [...value, s.id])}
            className={cx("rounded-full border px-2 py-0.5 text-xs", on ? "border-neutral-800 bg-neutral-800 text-white" : "bg-white")}
          >
            {s.label}
          </button>
        );
      })}
    </div>
  );
}

/** Edits one "when" match: a previous field + optional items / sizes / value presence. */
function MatchEditor({
  match,
  earlier,
  catalog,
  onChange,
}: {
  match: SelectionMatch;
  earlier: KitField[];
  catalog: AdminCatalog;
  onChange: (m: SelectionMatch) => void;
}) {
  const src = earlier.find((f) => f.id === match.field_id);
  const items = src?.component_type_id ? catalog.components.filter((c) => c.type_id === src.component_type_id) : [];
  const colorName = new Map(catalog.tags.map((t) => [t.id, t.name]));
  return (
    <div className="space-y-2">
      <select className={inputCls} value={match.field_id} onChange={(e) => onChange({ field_id: e.target.value })}>
        <option value="">בחירת שדה קודם</option>
        {earlier.map((f) => (
          <option key={f.id} value={f.id}>
            {f.label || f.id}
          </option>
        ))}
      </select>
      {src && (
        <>
          <select
            className={inputCls}
            value={match.has_value === false ? "empty" : match.component_ids?.length || match.size_ids?.length || match.option_ids?.length ? "specific" : "any"}
            onChange={(e) =>
              onChange(
                e.target.value === "empty"
                  ? { field_id: match.field_id, has_value: false }
                  : e.target.value === "any"
                    ? { field_id: match.field_id, has_value: true }
                    : { field_id: match.field_id, component_ids: [] },
              )
            }
          >
            <option value="any">כשנבחר ערך כלשהו</option>
            <option value="empty">כשלא נבחר ערך</option>
            {(src.input_type === "component" || src.input_type === "choice") && <option value="specific">כשנבחרו פריטים / מידות מסוימים</option>}
          </select>
          {match.has_value === undefined && src.input_type === "component" && (
            <>
              <p className="text-xs text-neutral-500">פריטים (ריק = כל פריט)</p>
              <ItemChecklist items={items} value={match.component_ids ?? []} onChange={(v) => onChange({ ...match, component_ids: v })} colorName={colorName} />
              <p className="text-xs text-neutral-500">מידות (ריק = כל מידה)</p>
              <SizeChecklist items={items} value={match.size_ids ?? []} onChange={(v) => onChange({ ...match, size_ids: v })} />
            </>
          )}
          {match.has_value === undefined && src.input_type === "choice" && (
            <div className="flex flex-wrap gap-1.5">
              {(src.options ?? []).map((o) => {
                const on = match.option_ids?.includes(o.id);
                return (
                  <button
                    key={o.id}
                    type="button"
                    className={cx("rounded-full border px-2 py-0.5 text-xs", on && "bg-neutral-800 text-white")}
                    onClick={() =>
                      onChange({ ...match, option_ids: on ? match.option_ids!.filter((x) => x !== o.id) : [...(match.option_ids ?? []), o.id] })
                    }
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function FieldEditor({
  field: f,
  earlier,
  catalog,
  onChange,
}: {
  field: KitField;
  earlier: KitField[];
  catalog: AdminCatalog;
  onChange: (p: Partial<KitField>) => void;
}) {
  const colorName = useMemo(() => new Map(catalog.tags.filter((t) => t.group === "color").map((t) => [t.id, t.name])), [catalog.tags]);
  const poolItems = f.component_type_id ? catalog.components.filter((c) => c.type_id === f.component_type_id) : [];
  const usesPool = f.input_type === "component" || f.input_type === "personalization";
  const cond: FieldConditions = f.conditions ?? {};
  const setCond = (c: FieldConditions) => onChange({ conditions: c.show_if?.length || c.compatibility?.length ? c : null });
  const defaultComp = poolItems.find((c) => c.id === f.default_component_id);
  const earlierComponentFields = earlier.filter((x) => x.input_type === "component");

  return (
    <div className="grid gap-4 border-t p-4 md:grid-cols-2">
      <Field label="שם השדה (מוצג ללקוח)">
        <TextInput value={f.label} onChange={(e) => onChange({ label: e.target.value })} />
      </Field>
      <Field label="סוג קלט">
        <select className={inputCls} value={f.input_type} onChange={(e) => onChange({ input_type: e.target.value as KitField["input_type"] })}>
          {INPUT_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </Field>
      {usesPool && (
        <Field label="מאגר">
          <select
            className={inputCls}
            value={f.component_type_id ?? ""}
            onChange={(e) => onChange({ component_type_id: e.target.value || null, allowed_component_ids: null, default_component_id: null, default_size_id: null })}
          >
            <option value="">בחירת מאגר</option>
            {catalog.component_types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <div className="flex items-end gap-4">
        <Toggle label="חובה" checked={f.required} onChange={(v) => onChange({ required: v })} />
        <label className="text-sm">
          כמות ליחידה{" "}
          <input
            type="number"
            min={1}
            className="w-20 rounded border px-2 py-1"
            value={f.quantity}
            onChange={(e) => onChange({ quantity: Math.max(1, Math.floor(Number(e.target.value)) || 1) })}
          />
        </label>
      </div>

      {f.input_type === "component" && f.component_type_id && (
        <>
          <div className="md:col-span-2">
            <Toggle
              label="כל פריטי המאגר מותרים"
              checked={f.allowed_component_ids == null}
              onChange={(v) => onChange({ allowed_component_ids: v ? null : poolItems.map((c) => c.id) })}
            />
            {f.allowed_component_ids != null && (
              <div className="mt-2">
                <ItemChecklist items={poolItems} value={f.allowed_component_ids} onChange={(v) => onChange({ allowed_component_ids: v })} colorName={colorName} />
              </div>
            )}
          </div>
          <Field label="ברירת מחדל">
            <select className={inputCls} value={f.default_component_id ?? ""} onChange={(e) => onChange({ default_component_id: e.target.value || null, default_size_id: null })}>
              <option value="">ללא</option>
              {poolItems.map((c) => (
                <option key={c.id} value={c.id}>
                  {(c.color_tag_id && colorName.get(c.color_tag_id)) || c.name}
                </option>
              ))}
            </select>
          </Field>
          {defaultComp && defaultComp.sizes.length > 0 && (
            <Field label="מידת ברירת מחדל">
              <select className={inputCls} value={f.default_size_id ?? ""} onChange={(e) => onChange({ default_size_id: e.target.value || null })}>
                <option value="">ללא</option>
                {defaultComp.sizes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {catalog.component_types.find((t) => t.id === f.component_type_id)?.display_type === "color_symbol" && (
            <div className="space-y-2 rounded-md bg-neutral-50 p-3 md:col-span-2">
              <p className="text-sm font-medium">צבע בסיס מתכת (פנימי, לגדילים)</p>
              <p className="text-xs text-neutral-500">
                הבסיס נגזר מצבע הלולאות ואינו מוצג ללקוח. אם אין לולאות, משתמשים בברירת המחדל; אם אין ברירת מחדל, ההזמנה תסומן להכרעת מנהלת.
              </p>
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="שדה מקור (לולאות)">
                  <select className={inputCls} value={f.base_color_from_field_id ?? ""} onChange={(e) => onChange({ base_color_from_field_id: e.target.value || null })}>
                    <option value="">ללא צבע בסיס</option>
                    {earlierComponentFields.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                </Field>
                {f.base_color_from_field_id && (
                  <Field label="ברירת מחדל פנימית כשאין לולאות">
                    <select className={inputCls} value={f.default_base_color_id ?? ""} onChange={(e) => onChange({ default_base_color_id: e.target.value || null })}>
                      <option value="">ללא (הכרעת מנהלת)</option>
                      {catalog.tags
                        .filter((t) => t.group === "color" && (t.name === "זהב" || t.name === "כסף"))
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                    </select>
                  </Field>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {f.input_type === "personalization" && (
        <div className="md:col-span-2">
          <p className="mb-1 text-sm font-medium">אפשרויות ללקוח</p>
          <div className="flex gap-4">
            {(["pool", "custom", "file"] as const).map((m) => {
              const modes = f.personalization_modes ?? ["pool", "custom", "file"];
              return (
                <Toggle
                  key={m}
                  label={{ pool: "ממאגר", custom: "הזנה אישית", file: "קובץ" }[m]}
                  checked={modes.includes(m)}
                  onChange={(on) => {
                    const next = on ? [...modes, m] : modes.filter((x) => x !== m);
                    if (next.length) onChange({ personalization_modes: next });
                  }}
                />
              );
            })}
          </div>
        </div>
      )}

      {f.input_type === "choice" && <OptionsEditor options={f.options ?? []} onChange={(o) => onChange({ options: o })} />}

      {f.input_type !== "component" && (
        <>
          <Field label="תוספת ליחידה כשנבחר ערך">
            <MoneyInput allowNull value={f.pricing?.per_unit ?? null} onChange={(v) => onChange({ pricing: { ...f.pricing, per_unit: v } })} />
          </Field>
          <Field label="תוספת חד-פעמית לשורה" hint="למשל הכנת גרפיקה. אינה מוזלת.">
            <MoneyInput allowNull value={f.pricing?.one_time ?? null} onChange={(v) => onChange({ pricing: { ...f.pricing, one_time: v } })} />
          </Field>
        </>
      )}

      <div className="space-y-2 rounded-md border p-3 md:col-span-2">
        <p className="text-sm font-medium">הצגת השדה בתנאי</p>
        {earlier.length === 0 ? (
          <p className="text-xs text-neutral-400">אין שדות לפני שדה זה</p>
        ) : cond.show_if?.length ? (
          <>
            <MatchEditor match={cond.show_if[0]} earlier={earlier} catalog={catalog} onChange={(m) => setCond({ ...cond, show_if: [m] })} />
            <Button variant="ghost" onClick={() => setCond({ ...cond, show_if: [] })}>
              ביטול התנאי
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={() => setCond({ ...cond, show_if: [{ field_id: earlier[earlier.length - 1].id, has_value: true }] })}>
            + הוספת תנאי הצגה
          </Button>
        )}
      </div>

      {f.input_type === "component" && f.component_type_id && earlier.length > 0 && (
        <div className="space-y-3 rounded-md border p-3 md:col-span-2">
          <p className="text-sm font-medium">התאמות לפי בחירה קודמת</p>
          <p className="text-xs text-neutral-500">למשל: כשנבחר משטח 3 ס״מ, מותרות רק מדבקות קטנות. בחירה שאינה תואמת תנוקה אוטומטית.</p>
          {(cond.compatibility ?? []).map((r, idx) => (
            <div key={idx} className="grid gap-3 rounded bg-neutral-50 p-3 md:grid-cols-2">
              <div>
                <p className="mb-1 text-xs font-medium">כאשר</p>
                <MatchEditor
                  match={r.when}
                  earlier={earlier}
                  catalog={catalog}
                  onChange={(m) => setCond({ ...cond, compatibility: cond.compatibility!.map((x, j) => (j === idx ? { ...x, when: m } : x)) })}
                />
              </div>
              <div>
                <p className="mb-1 text-xs font-medium">מותרים רק הפריטים</p>
                <ItemChecklist
                  items={poolItems}
                  value={r.allowed_component_ids ?? []}
                  colorName={colorName}
                  onChange={(v) => setCond({ ...cond, compatibility: cond.compatibility!.map((x, j) => (j === idx ? { ...x, allowed_component_ids: v.length ? v : undefined } : x)) })}
                />
                <p className="mb-1 mt-2 text-xs font-medium">ומותרות רק המידות</p>
                <SizeChecklist
                  items={poolItems}
                  value={r.allowed_size_ids ?? []}
                  onChange={(v) => setCond({ ...cond, compatibility: cond.compatibility!.map((x, j) => (j === idx ? { ...x, allowed_size_ids: v.length ? v : undefined } : x)) })}
                />
                <Button variant="ghost" className="mt-2 text-red-600" onClick={() => setCond({ ...cond, compatibility: cond.compatibility!.filter((_, j) => j !== idx) })}>
                  הסרת התאמה
                </Button>
              </div>
            </div>
          ))}
          <Button
            variant="secondary"
            onClick={() => setCond({ ...cond, compatibility: [...(cond.compatibility ?? []), { when: { field_id: earlier[0].id, size_ids: [] } }] })}
          >
            + הוספת התאמה
          </Button>
        </div>
      )}
    </div>
  );
}

function OptionsEditor({ options, onChange }: { options: ChoiceOption[]; onChange: (o: ChoiceOption[]) => void }) {
  return (
    <div className="space-y-2 md:col-span-2">
      <p className="text-sm font-medium">אפשרויות</p>
      {options.map((o, i) => (
        <div key={o.id} className="flex gap-2">
          <TextInput value={o.label} aria-label="אפשרות" onChange={(e) => onChange(options.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
          <MoneyInput className="w-32" allowNull ariaLabel="תוספת מחיר" placeholder="תוספת" value={o.price} onChange={(v) => onChange(options.map((x, j) => (j === i ? { ...x, price: v } : x)))} />
          <Button variant="ghost" onClick={() => onChange(options.filter((_, j) => j !== i))} aria-label="הסרה">
            ✕
          </Button>
        </div>
      ))}
      <Button variant="secondary" onClick={() => onChange([...options, { id: "o_" + crypto.randomUUID().slice(0, 8), label: "", price: null }])}>
        + אפשרות
      </Button>
    </div>
  );
}
