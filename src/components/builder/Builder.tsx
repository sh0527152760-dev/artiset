"use client";

/**
 * The single builder component (§5.4, §6.4). Used by the admin (ready kits, kit type
 * preview) and later by the public site. Field logic comes from the shared resolver;
 * prices come from the server quote (the browser never decides a price).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { resolveKit, type ResolveIssue } from "@/lib/builder/resolve";
import type { FieldValue, KitField, PublicComponent, PublicTag, Selections, ImageRef } from "@/lib/types";
import { colorSwatch } from "@/lib/colors";

export type BuilderCatalog = {
  component_types: { id: string; name: string; selection_label: string; display_type: string }[];
  components: PublicComponent[];
  tags: PublicTag[];
  kit_types: { id: string; name: string; fields: KitField[]; base_price: number; min_quantity: number }[];
};

export type QuoteLine = {
  quantity: number;
  min_quantity: number;
  errors: { field_id?: string; code: string; message: string }[];
  cleared: ResolveIssue[];
  special_price_applied: boolean;
  unit_price_before_discount: number;
  discount_percent: number;
  unit_price_after_discount: number;
  one_time_charges: { label: string; amount: number }[];
  line_total: number;
};

const ils = (a: number) => `₪${(a / 100).toLocaleString("he-IL", { maximumFractionDigits: 2 })}`;
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const media = (k: string) => `/media/${k}`;

function useDebounced<T>(v: T, ms: number) {
  const [d, setD] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setD(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return d;
}

export function Builder({
  catalog,
  kitTypeId,
  selections,
  onChange,
  quantity,
  onQuantityChange,
  readyKitId,
  quoteUrl,
  admin,
  onAddComponent,
  onQuote,
}: {
  catalog: BuilderCatalog;
  kitTypeId: string;
  selections: Selections;
  onChange: (s: Selections, cleared: ResolveIssue[]) => void;
  quantity: number;
  onQuantityChange?: (q: number) => void;
  readyKitId?: string | null;
  quoteUrl: string;
  admin?: boolean;
  onAddComponent?: (typeId: string, fieldId: string) => void;
  onQuote?: (q: QuoteLine | null) => void;
}) {
  const kitType = catalog.kit_types.find((k) => k.id === kitTypeId);
  const comps = useMemo(() => new Map(catalog.components.map((c) => [c.id, c])), [catalog.components]);
  const typeById = useMemo(() => new Map(catalog.component_types.map((t) => [t.id, t])), [catalog.component_types]);
  const colorName = useMemo(() => new Map(catalog.tags.filter((t) => t.group === "color").map((t) => [t.id, t.name])), [catalog.tags]);
  const [notice, setNotice] = useState<string | null>(null);
  const [zoom, setZoom] = useState<{ image: ImageRef; name: string } | null>(null);

  const resolved = useMemo(
    () => (kitType ? resolveKit({ kitType, components: comps as never, selections }) : null),
    [kitType, comps, selections],
  );

  // live server quote
  const [quote, setQuote] = useState<QuoteLine | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const req = useDebounced(JSON.stringify({ kitTypeId, selections, quantity, readyKitId }), 250);
  const seq = useRef(0);
  useEffect(() => {
    if (!kitType) return;
    const my = ++seq.current;
    setLoading(true);
    fetch(quoteUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lines: [{ kit_type_id: kitTypeId, ready_kit_id: readyKitId ?? null, selections, quantity: Math.max(1, Math.floor(quantity) || 1) }],
      }),
    })
      .then(async (r) => {
        const d = await r.json();
        if (my !== seq.current) return;
        if (!r.ok) throw new Error(d?.error ?? "שגיאה בחישוב מחיר");
        setQuote(d.lines[0]);
        setQuoteError(null);
        onQuote?.(d.lines[0]);
      })
      .catch((e) => {
        if (my !== seq.current) return;
        setQuote(null);
        setQuoteError(e.message);
        onQuote?.(null);
      })
      .finally(() => my === seq.current && setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [req]);

  if (!kitType || !resolved) return <p className="text-sm text-red-600">סוג הערכה אינו זמין</p>;

  const update = (fieldId: string, v: FieldValue | null) => {
    const next = { ...selections };
    if (v) next[fieldId] = v;
    else delete next[fieldId];
    const r = resolveKit({ kitType, components: comps as never, selections: next });
    const dropped = r.cleared.filter((c) => c.field_id !== fieldId);
    setNotice(dropped.length ? `חלק מהבחירות נוקו כי אינן מתאימות עוד: ${dropped.map((d) => kitType.fields.find((f) => f.id === d.field_id)?.label).join(", ")}` : null);
    onChange(r.selections, r.cleared);
  };

  const fieldErrors = (fid: string) => [...resolved.errors, ...(quote?.errors ?? [])].filter((e) => e.field_id === fid);
  const shownSelections = resolved.fields.filter((f) => f.visible && f.value);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-6">
        {resolved.cleared.length > 0 && (
          <div role="status" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            חלק מהבחירות אינן זמינות או אינן מתאימות עוד: {[...new Set(resolved.cleared.map((c) => kitType.fields.find((f) => f.id === c.field_id)?.label ?? c.field_id))].join(", ")}. יש לבחור חלופה.
          </div>
        )}
        {notice && (
          <div role="status" className="rounded-md bg-neutral-100 px-3 py-2 text-sm">
            {notice}
          </div>
        )}
        {resolved.fields
          .filter((rf) => rf.visible)
          .map(({ field: f, allowed_component_ids, allowed_size_ids, value }) => {
            const pool = f.component_type_id ? typeById.get(f.component_type_id) : undefined;
            const errs = fieldErrors(f.id);
            return (
              <fieldset key={f.id} className="rounded-lg border bg-white p-4">
                <legend className="px-1 text-sm font-semibold">
                  {f.label}
                  {f.required ? <span className="text-red-600"> *</span> : <span className="font-normal text-neutral-400"> (רשות)</span>}
                  {f.quantity > 1 && <span className="mr-1 font-normal text-neutral-500">× {f.quantity} ליחידה</span>}
                </legend>
                {pool?.selection_label && <p className="mb-2 text-xs text-neutral-500">{pool.selection_label}</p>}

                {f.input_type === "component" && pool && (
                  <ComponentPicker
                    items={allowed_component_ids.map((id) => comps.get(id)!).filter(Boolean)}
                    displayType={pool.display_type}
                    value={value?.kind === "component" ? value : null}
                    colorName={colorName}
                    tags={catalog.tags}
                    required={f.required}
                    allowedSizeIds={allowed_size_ids}
                    onPick={(cid, sid) => update(f.id, cid ? { kind: "component", component_id: cid, size_id: sid ?? null } : null)}
                    onZoom={setZoom}
                  />
                )}

                {f.input_type === "text" && (
                  <input
                    className="w-full rounded-md border px-2.5 py-1.5 text-sm"
                    aria-label={f.label}
                    maxLength={500}
                    value={value?.kind === "text" ? value.value : ""}
                    onChange={(e) => update(f.id, e.target.value ? { kind: "text", value: e.target.value } : null)}
                  />
                )}

                {f.input_type === "choice" && (
                  <div className="flex flex-wrap gap-2">
                    {!f.required && (
                      <Chip on={!value} onClick={() => update(f.id, null)}>
                        ללא
                      </Chip>
                    )}
                    {(f.options ?? []).map((o) => (
                      <Chip key={o.id} on={value?.kind === "choice" && value.option_id === o.id} onClick={() => update(f.id, { kind: "choice", option_id: o.id })}>
                        {o.label}
                        {o.price ? ` (+${ils(o.price)})` : ""}
                      </Chip>
                    ))}
                  </div>
                )}

                {f.input_type === "file" && (
                  <label className="inline-flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={value?.kind === "file" && value.later}
                      onChange={(e) => update(f.id, e.target.checked ? { kind: "file", later: true } : null)}
                    />
                    אשלח קובץ בהמשך (העלאה בטופס ההזמנה)
                  </label>
                )}

                {f.input_type === "personalization" && (
                  <Personalization
                    field={f}
                    value={value?.kind === "personalization" ? value : null}
                    items={allowed_component_ids.map((id) => comps.get(id)!).filter(Boolean)}
                    onChange={(v) => update(f.id, v)}
                  />
                )}

                {f.pricing?.per_unit ? <p className="mt-2 text-xs text-neutral-500">תוספת {ils(f.pricing.per_unit)} ליחידה</p> : null}
                {f.pricing?.one_time ? <p className="mt-1 text-xs text-neutral-500">תוספת חד-פעמית {ils(f.pricing.one_time)}</p> : null}
                {admin && f.component_type_id && onAddComponent && pool?.display_type !== "color_symbol" && (
                  <button className="mt-3 text-xs text-neutral-600 underline" onClick={() => onAddComponent(f.component_type_id!, f.id)}>
                    + הוספת פריט חדש למאגר
                  </button>
                )}
                {errs.map((e, i) => (
                  <p key={i} className="mt-2 text-xs text-red-600">
                    {e.message}
                  </p>
                ))}
              </fieldset>
            );
          })}
      </div>

      <aside className="lg:sticky lg:top-4 lg:self-start">
        <div className="space-y-3 rounded-lg border bg-white p-4 text-sm">
          <h3 className="font-semibold">{kitType.name}</h3>
          <ul className="space-y-1 text-neutral-700">
            {shownSelections.map(({ field: f, value }) => {
              const v = value!;
              let text = "";
              if (v.kind === "component") {
                const c = comps.get(v.component_id);
                const size = c?.sizes.find((s) => s.id === v.size_id);
                text = `${c?.name ?? ""}${size ? ` · ${size.label}` : ""}`;
              } else if (v.kind === "text") text = v.value;
              else if (v.kind === "choice") text = f.options?.find((o) => o.id === v.option_id)?.label ?? "";
              else if (v.kind === "file") text = "קובץ בהמשך";
              else if (v.kind === "personalization")
                text = v.mode === "pool" ? comps.get(v.component_id ?? "")?.text ?? comps.get(v.component_id ?? "")?.name ?? "" : v.mode === "custom" ? v.text ?? "" : "קובץ בהמשך";
              return (
                <li key={f.id}>
                  <span className="text-neutral-500">{f.label}:</span> {text}
                  {f.quantity > 1 && ` ×${f.quantity}`}
                </li>
              );
            })}
            {!shownSelections.length && <li className="text-neutral-400">עוד לא נבחרו רכיבים</li>}
          </ul>
          <label className="flex items-center justify-between gap-2 border-t pt-3">
            <span>כמות ערכות</span>
            <input
              type="number"
              min={kitType.min_quantity}
              step={1}
              className="w-24 rounded-md border px-2 py-1"
              value={quantity}
              disabled={!onQuantityChange}
              onChange={(e) => onQuantityChange?.(Math.max(1, Math.floor(Number(e.target.value)) || 1))}
            />
          </label>
          <p className="text-xs text-neutral-500">מינימום להזמנה: {kitType.min_quantity}</p>
          <div aria-live="polite" className={cx("space-y-1 border-t pt-3", loading && "opacity-60")}>
            {quoteError && <p className="text-xs text-red-600">{quoteError}</p>}
            {quote && (
              <>
                <Row label="מחיר ליחידה" value={ils(quote.unit_price_before_discount)} />
                {quote.special_price_applied && <p className="text-xs text-pink-700">מחיר מיוחד לערכה זו</p>}
                {quote.discount_percent > 0 && (
                  <>
                    <Row label={`הנחת כמות ${quote.discount_percent}%`} value={`${ils(quote.unit_price_after_discount)} ליחידה`} />
                  </>
                )}
                {quote.one_time_charges.map((c, i) => (
                  <Row key={i} label={`${c.label} (חד-פעמי)`} value={ils(c.amount)} />
                ))}
                <Row label={`סה״כ ל-${quote.quantity} ערכות`} value={ils(quote.line_total)} strong />
                <p className="text-xs text-neutral-500">לא כולל משלוח. המחיר הסופי ייקבע באישור ההזמנה.</p>
                {quote.errors.filter((e) => !e.field_id).map((e, i) => (
                  <p key={i} className="text-xs text-red-600">
                    {e.message}
                  </p>
                ))}
              </>
            )}
          </div>
        </div>
      </aside>

      {zoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setZoom(null)} role="dialog" aria-label={zoom.name}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={media(zoom.image.key)} alt={zoom.name} className="max-h-full max-w-full rounded bg-white object-contain" />
        </div>
      )}
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cx("flex justify-between gap-2", strong && "pt-1 text-base font-semibold")}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cx("rounded-full border px-3 py-1 text-sm", on ? "border-neutral-800 bg-neutral-800 text-white" : "bg-white hover:bg-neutral-50")}
    >
      {children}
    </button>
  );
}

function ComponentPicker({
  items,
  displayType,
  value,
  colorName,
  tags,
  required,
  allowedSizeIds,
  onPick,
  onZoom,
}: {
  items: PublicComponent[];
  displayType: string;
  value: { component_id: string; size_id?: string | null } | null;
  colorName: Map<string, string>;
  tags: PublicTag[];
  required: boolean;
  allowedSizeIds: string[];
  onPick: (cid: string | null, sid?: string | null) => void;
  onZoom: (z: { image: ImageRef; name: string }) => void;
}) {
  const [q, setQ] = useState("");
  const [color, setColor] = useState("");
  const usedColors = useMemo(() => {
    const ids = new Set(items.flatMap((i) => i.tag_ids));
    return tags.filter((t) => t.group === "color" && ids.has(t.id));
  }, [items, tags]);
  const filtered = items.filter(
    (i) => (!q || (i.name + " " + (i.text ?? "")).includes(q)) && (!color || i.tag_ids.includes(color)),
  );
  const selected = value ? items.find((i) => i.id === value.component_id) : null;

  // sizes of the selected component that may be chosen now
  const sizes = selected ? selected.sizes.filter((s) => allowedSizeIds.includes(s.id)) : [];

  if (!items.length) return <p className="text-sm text-neutral-500">אין כרגע פריטים זמינים לבחירה</p>;

  if (displayType === "select") {
    return (
      <div className="space-y-2">
        <select className="w-full rounded-md border px-2.5 py-1.5 text-sm" value={value?.component_id ?? ""} onChange={(e) => onPick(e.target.value || null)}>
          <option value="">{required ? "יש לבחור" : "ללא"}</option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>
        <SizePicker sizes={sizes} value={value?.size_id ?? null} onPick={(sid) => onPick(value!.component_id, sid)} />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {displayType !== "color_symbol" && items.length > 8 && (
        <div className="flex flex-wrap gap-2">
          <input className="rounded-md border px-2 py-1 text-sm" placeholder="חיפוש" aria-label="חיפוש" value={q} onChange={(e) => setQ(e.target.value)} />
          {usedColors.length > 0 && (
            <select className="rounded-md border px-2 py-1 text-sm" aria-label="סינון לפי צבע" value={color} onChange={(e) => setColor(e.target.value)}>
              <option value="">כל הצבעים</option>
              {usedColors.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      <div className={cx("grid gap-2", displayType === "color_symbol" ? "grid-cols-3 sm:grid-cols-5" : displayType === "text" ? "sm:grid-cols-2" : "grid-cols-3 sm:grid-cols-4 lg:grid-cols-5")}>
        {!required && (
          <button
            type="button"
            aria-pressed={!value}
            onClick={() => onPick(null)}
            className={cx("rounded-lg border p-2 text-sm", !value ? "border-neutral-800 ring-1 ring-neutral-800" : "hover:bg-neutral-50")}
          >
            ללא
          </button>
        )}
        {filtered.map((i) => {
          const on = value?.component_id === i.id;
          const name = i.color_tag_id ? colorName.get(i.color_tag_id) ?? i.name : i.name;
          return (
            <button
              key={i.id}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(i.id)}
              className={cx("flex flex-col items-center gap-1 rounded-lg border p-2 text-center text-xs", on ? "border-neutral-800 ring-1 ring-neutral-800" : "hover:bg-neutral-50")}
            >
              {displayType === "color_symbol" ? (
                colorSwatch(name) ? (
                  <span aria-hidden className="h-8 w-8 rounded-full border" style={{ background: colorSwatch(name)! }} />
                ) : null
              ) : displayType === "gallery" && i.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={media(i.image.thumb_key)}
                  alt=""
                  loading="lazy"
                  className="h-20 w-20 object-contain"
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onZoom({ image: i.image!, name });
                  }}
                />
              ) : null}
              <span className={cx(displayType === "text" && "py-2 text-sm")}>{displayType === "text" ? i.text || i.name : name}</span>
              {displayType === "gallery" && i.image && (
                <span
                  role="button"
                  tabIndex={0}
                  className="text-[10px] text-neutral-500 underline"
                  onClick={(e) => {
                    e.stopPropagation();
                    onZoom({ image: i.image!, name });
                  }}
                  onKeyDown={(e) => e.key === "Enter" && onZoom({ image: i.image!, name })}
                >
                  הגדלה
                </span>
              )}
            </button>
          );
        })}
      </div>
      {displayType === "color_symbol" && <p className="text-xs text-neutral-500">הסמלים להמחשה בלבד. הגוון בפועל עשוי להשתנות.</p>}
      <SizePicker sizes={sizes} value={value?.size_id ?? null} onPick={(sid) => onPick(value!.component_id, sid)} />
    </div>
  );
}

function SizePicker({
  sizes,
  value,
  onPick,
}: {
  sizes: { id: string; label: string; price: number | null }[];
  value: string | null;
  onPick: (sid: string) => void;
}) {
  if (!sizes.length) return null;
  return (
    <div>
      <p className="mb-1 text-xs font-medium">מידה</p>
      <div className="flex flex-wrap gap-2">
        {sizes.map((s) => (
          <Chip key={s.id} on={value === s.id} onClick={() => onPick(s.id)}>
            {s.label}
          </Chip>
        ))}
      </div>
    </div>
  );
}

function Personalization({
  field,
  value,
  items,
  onChange,
}: {
  field: KitField;
  value: Extract<FieldValue, { kind: "personalization" }> | null;
  items: PublicComponent[];
  onChange: (v: FieldValue | null) => void;
}) {
  const modes = field.personalization_modes ?? ["pool", "custom", "file"];
  const mode = value?.mode ?? null;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {!field.required && (
          <Chip on={!mode} onClick={() => onChange(null)}>
            ללא
          </Chip>
        )}
        {modes.includes("pool") && items.length > 0 && (
          <Chip on={mode === "pool"} onClick={() => onChange({ kind: "personalization", mode: "pool", component_id: items[0].id })}>
            ממאגר המשפטים
          </Chip>
        )}
        {modes.includes("custom") && (
          <Chip on={mode === "custom"} onClick={() => onChange({ kind: "personalization", mode: "custom", text: " " })}>
            טקסט אישי
          </Chip>
        )}
        {modes.includes("file") && (
          <Chip on={mode === "file"} onClick={() => onChange({ kind: "personalization", mode: "file", text: "קובץ יישלח בהמשך" })}>
            קובץ בהמשך
          </Chip>
        )}
      </div>
      {mode === "pool" && (
        <select
          className="w-full rounded-md border px-2.5 py-1.5 text-sm"
          value={value?.component_id ?? ""}
          onChange={(e) => onChange({ kind: "personalization", mode: "pool", component_id: e.target.value })}
        >
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.text || i.name}
            </option>
          ))}
        </select>
      )}
      {mode === "custom" && (
        <input
          className="w-full rounded-md border px-2.5 py-1.5 text-sm"
          maxLength={500}
          aria-label="טקסט אישי"
          value={value?.text?.trimStart() ?? ""}
          onChange={(e) => onChange({ kind: "personalization", mode: "custom", text: e.target.value || " " })}
        />
      )}
    </div>
  );
}
