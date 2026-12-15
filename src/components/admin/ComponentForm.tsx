"use client";

import { useState } from "react";
import { api, describeError, uploadImage, uploadSource } from "./api";
import { Button, ErrorBox, Field, MoneyInput, TagPicker, TextInput, Thumb, Toggle, inputCls, useToast } from "./ui";
import type { ComponentSize, DisplayType, FileRef, ImageRef, PublicTag } from "@/lib/types";

export type AdminComponent = {
  id: string;
  type_id: string;
  name: string | null;
  description: string | null;
  image: ImageRef | null;
  source_file: FileRef | null;
  price: number;
  cost: number | null;
  text: string | null;
  tag_ids: string[];
  color_tag_id: string | null;
  base_color_ids: string[] | null;
  sizes: ComponentSize[];
  is_available: boolean;
  is_hidden: boolean;
  sort_order: number;
};

/** Optional per-component sizes (§3.2, §6.1). Removed sizes that are in use are refused by the server. */
export function SizesEditor({ sizes, onChange }: { sizes: ComponentSize[]; onChange: (s: ComponentSize[]) => void }) {
  const set = (i: number, patch: Partial<ComponentSize>) => onChange(sizes.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  return (
    <div className="space-y-2">
      {sizes.map((s, i) => (
        <div key={s.id} className="grid grid-cols-[1fr_6rem_6rem_auto_auto] items-center gap-2">
          <TextInput aria-label="תווית מידה" placeholder="למשל 3 ס״מ" value={s.label} onChange={(e) => set(i, { label: e.target.value })} />
          <MoneyInput ariaLabel="מחיר מידה" allowNull placeholder="ברירת מחדל" value={s.price} onChange={(v) => set(i, { price: v })} />
          <MoneyInput ariaLabel="עלות מידה" allowNull placeholder="עלות" value={s.cost} onChange={(v) => set(i, { cost: v })} />
          <Toggle label="זמינה" checked={s.is_available} onChange={(v) => set(i, { is_available: v })} />
          <Button variant="ghost" aria-label="הסרת מידה" onClick={() => onChange(sizes.filter((_, j) => j !== i))}>
            ✕
          </Button>
        </div>
      ))}
      {sizes.length > 0 && (
        <p className="text-xs text-neutral-500">מחיר ריק = מחיר הרכיב. 0 הוא מחיר תקף. מידה שנמצאת בשימוש יש להשבית ולא להסיר.</p>
      )}
      <Button
        variant="secondary"
        onClick={() => onChange([...sizes, { id: crypto.randomUUID(), label: "", price: null, cost: null, is_available: true }])}
      >
        + הוספת מידה
      </Button>
    </div>
  );
}

export function ComponentForm({
  typeId,
  displayType,
  initial,
  tags,
  onTagCreated,
  onSaved,
  onCancel,
}: {
  typeId: string;
  displayType: DisplayType;
  initial?: AdminComponent | null;
  tags: PublicTag[];
  onTagCreated: (t: PublicTag) => void;
  onSaved: (c: AdminComponent) => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const [c, setC] = useState<Partial<AdminComponent>>(
    initial ?? { name: "", description: "", price: 0, cost: null, text: "", tag_ids: [], sizes: [], is_available: true, is_hidden: false, image: null, source_file: null },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (p: Partial<AdminComponent>) => setC((x) => ({ ...x, ...p }));
  const isText = displayType === "text";

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const body = {
        name: c.name || null,
        description: c.description || null,
        image: c.image ?? null,
        source_file: c.source_file ?? null,
        price: c.price ?? 0,
        cost: c.cost ?? null,
        text: c.text || null,
        tag_ids: c.tag_ids ?? [],
        sizes: (c.sizes ?? []).map((s) => ({ ...s, label: s.label.trim() })),
        is_available: c.is_available ?? true,
        is_hidden: c.is_hidden ?? false,
      };
      const saved = initial
        ? await api<AdminComponent>(`/api/admin/components/${initial.id}`, { method: "PATCH", json: body })
        : await api<AdminComponent>(`/api/admin/component-types/${typeId}/components`, { method: "POST", json: body });
      toast("נשמר");
      onSaved(saved);
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && <ErrorBox>{error}</ErrorBox>}
      {isText ? (
        <Field label="טקסט המשפט">
          <textarea className={inputCls} rows={3} value={c.text ?? ""} onChange={(e) => set({ text: e.target.value })} />
        </Field>
      ) : (
        <Field label="שם">
          <TextInput value={c.name ?? ""} onChange={(e) => set({ name: e.target.value })} required />
        </Field>
      )}
      {!isText && (
        <div className="flex items-start gap-4">
          <Thumb image={c.image} alt={c.name ?? ""} size={96} />
          <div className="space-y-2 text-sm">
            <label className="block">
              <span className="mb-1 block font-medium">תמונה</span>
              <input
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    set({ image: await uploadImage(f) });
                  } catch (err) {
                    toast(describeError(err), "error");
                  }
                }}
              />
            </label>
            {c.image && (
              <Button variant="ghost" onClick={() => set({ image: null })}>
                הסרת תמונה
              </Button>
            )}
            <label className="block">
              <span className="mb-1 block font-medium">קובץ מקור (פרטי, לא מוצג ללקוח)</span>
              <input
                type="file"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    set({ source_file: await uploadSource(f) });
                  } catch (err) {
                    toast(describeError(err), "error");
                  }
                }}
              />
            </label>
            {c.source_file && (
              <p className="text-xs">
                <a className="underline" href={`/api/admin/files/${c.source_file.key}?name=${encodeURIComponent(c.source_file.name)}`}>
                  {c.source_file.name}
                </a>{" "}
                <button className="text-red-600" onClick={() => set({ source_file: null })}>
                  הסרה
                </button>
              </p>
            )}
          </div>
        </div>
      )}
      <Field label="תיאור">
        <textarea className={inputCls} rows={2} value={c.description ?? ""} onChange={(e) => set({ description: e.target.value })} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="מחיר מכירה">
          <MoneyInput value={c.price ?? 0} onChange={(v) => set({ price: v ?? 0 })} />
        </Field>
        <Field label="מחיר עלות (פנימי)">
          <MoneyInput allowNull value={c.cost} onChange={(v) => set({ cost: v })} />
        </Field>
      </div>
      <div className="flex gap-6">
        <Toggle label="זמין להזמנה" checked={c.is_available ?? true} onChange={(v) => set({ is_available: v })} />
        <Toggle label="מוסתר" checked={c.is_hidden ?? false} onChange={(v) => set({ is_hidden: v })} />
      </div>
      <Field label="תגיות">
        <TagPicker
          tags={tags}
          value={c.tag_ids ?? []}
          onChange={(v) => set({ tag_ids: v })}
          onCreate={async (name, group) => {
            const t = await api<PublicTag>("/api/admin/tags", { method: "POST", json: { name, group } });
            onTagCreated(t);
            return t;
          }}
        />
      </Field>
      {!isText && (
        <Field label="מידות (אופציונלי)">
          <SizesEditor sizes={c.sizes ?? []} onChange={(s) => set({ sizes: s })} />
        </Field>
      )}
      <div className="flex justify-end gap-2 border-t pt-3">
        <Button variant="secondary" onClick={onCancel}>
          ביטול
        </Button>
        <Button onClick={save} disabled={busy}>
          {busy ? "שומר…" : "שמירה"}
        </Button>
      </div>
    </div>
  );
}
