"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, describeError, mediaUrl, uploadImage } from "./api";
import { ComponentForm } from "./ComponentForm";
import { Button, ErrorBox, Field, Loading, Modal, MoneyInput, PageHeader, TagPicker, TextInput, Toggle, cx, inputCls, useToast } from "./ui";
import { Builder, type BuilderCatalog, type QuoteLine } from "@/components/builder/Builder";
import type { DisplayType, ImageRef, PublicTag, Selections } from "@/lib/types";

type RK = {
  id: string;
  kit_type_id: string;
  name: string;
  description: string | null;
  images: ImageRef[];
  video: string | null;
  selections: Selections;
  tag_ids: string[];
  special_price: number | null;
  featured: boolean;
  is_active: boolean;
  orderable?: boolean;
};

/**
 * Ready kit editor (§6.4): uses the same builder as the website, with a side panel to add a
 * new item to a pool without losing the current build.
 */
export function ReadyKitEditor({ id }: { id: string }) {
  const toast = useToast();
  const router = useRouter();
  const [rk, setRk] = useState<RK | null>(null);
  const [catalog, setCatalog] = useState<BuilderCatalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [quote, setQuote] = useState<QuoteLine | null>(null);
  const [adding, setAdding] = useState<{ typeId: string; fieldId: string } | null>(null);
  const [uploading, setUploading] = useState(0);
  const [qty, setQty] = useState(1);

  const loadCatalog = useCallback(async () => setCatalog(await api<BuilderCatalog>("/api/admin/catalog")), []);
  useEffect(() => {
    Promise.all([api<RK>(`/api/admin/ready-kits/${id}`), loadCatalog()])
      .then(([r]) => setRk(r))
      .catch((e) => setError(describeError(e)));
  }, [id, loadCatalog]);

  const kt = catalog?.kit_types.find((k) => k.id === rk?.kit_type_id);
  useEffect(() => {
    if (kt) setQty(kt.min_quantity);
  }, [kt]);

  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!rk || !catalog) return <Loading />;
  const set = (p: Partial<RK>) => setRk({ ...rk, ...p });

  const save = async (patch: Partial<RK> = {}) => {
    setBusy(true);
    setSaveError(null);
    const next = { ...rk, ...patch };
    try {
      const saved = await api<RK>(`/api/admin/ready-kits/${id}`, {
        method: "PATCH",
        json: {
          name: next.name,
          description: next.description,
          images: next.images,
          video: next.video,
          selections: next.selections,
          tag_ids: next.tag_ids,
          special_price: next.special_price,
          featured: next.featured,
          is_active: next.is_active,
        },
      });
      setRk(saved);
      toast("נשמר");
    } catch (e) {
      setSaveError(describeError(e));
    } finally {
      setBusy(false);
    }
  };

  const addImages = async (files: FileList) => {
    const list = [...files];
    setUploading(list.length);
    const added: ImageRef[] = [];
    for (const f of list) {
      try {
        added.push(await uploadImage(f, "kits"));
      } catch (e) {
        toast(`${f.name}: ${describeError(e)}`, "error");
      }
      setUploading((n) => n - 1);
    }
    setRk((cur) => (cur ? { ...cur, images: [...cur.images, ...added] } : cur));
  };
  const moveImage = (i: number, j: number) => {
    if (j < 0 || j >= rk.images.length) return;
    const imgs = [...rk.images];
    const [x] = imgs.splice(i, 1);
    imgs.splice(j, 0, x);
    set({ images: imgs });
  };

  const addingType = adding ? catalog.component_types.find((t) => t.id === adding.typeId) : null;

  return (
    <div>
      <Link href="/admin/ready-kits" className="text-sm text-neutral-500 hover:underline">
        → כל הערכות המוכנות
      </Link>
      <PageHeader title={rk.name}>
        <span className={cx("rounded-full px-3 py-1 text-xs", rk.is_active ? "bg-green-100 text-green-800" : "bg-neutral-100")}>
          {rk.is_active ? "מפורסם" : "טיוטה"}
        </span>
        {rk.is_active ? (
          <Button variant="secondary" disabled={busy} onClick={() => save({ is_active: false })}>
            העברה לטיוטה
          </Button>
        ) : (
          <Button variant="secondary" disabled={busy} onClick={() => save({ is_active: true })}>
            שמירה ופרסום
          </Button>
        )}
        <Button disabled={busy} onClick={() => save()}>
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
          <TextInput value={rk.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="סוג ערכה">
          <TextInput value={kt?.name ?? ""} disabled />
        </Field>
        <Field label="תיאור">
          <textarea className={inputCls} rows={3} value={rk.description ?? ""} onChange={(e) => set({ description: e.target.value || null })} />
        </Field>
        <div className="space-y-3">
          <Field label="מחיר מיוחד ליחידה (אופציונלי)" hint="חל רק על השילוב המקורי. שינוי רכיב או מידה מחזיר לתמחור רגיל.">
            <MoneyInput allowNull value={rk.special_price} onChange={(v) => set({ special_price: v })} />
          </Field>
          <Toggle label="הצגה בדף הבית" checked={rk.featured} onChange={(v) => set({ featured: v })} />
          <Field label="קישור לסרטון">
            <TextInput dir="ltr" value={rk.video ?? ""} onChange={(e) => set({ video: e.target.value || null })} />
          </Field>
        </div>
        <div className="md:col-span-2">
          <p className="mb-1 text-sm font-medium">גלריה (הראשונה היא התמונה הראשית)</p>
          <div className="flex flex-wrap gap-2">
            {rk.images.map((img, i) => (
              <div key={img.key} className={cx("relative rounded border p-1", i === 0 && "ring-2 ring-pink-300")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={mediaUrl(img.thumb_key)} alt="" className="h-24 w-24 object-contain" />
                <div className="flex justify-between text-xs">
                  <button aria-label="הזזה ימינה" onClick={() => moveImage(i, i - 1)}>
                    →
                  </button>
                  {i !== 0 && <button onClick={() => moveImage(i, 0)}>ראשית</button>}
                  <button aria-label="הסרה" className="text-red-600" onClick={() => set({ images: rk.images.filter((_, j) => j !== i) })}>
                    ✕
                  </button>
                  <button aria-label="הזזה שמאלה" onClick={() => moveImage(i, i + 1)}>
                    ←
                  </button>
                </div>
              </div>
            ))}
            <label className="flex h-28 w-28 cursor-pointer items-center justify-center rounded border-2 border-dashed text-xs text-neutral-500">
              {uploading ? `מעלה ${uploading}…` : "+ תמונות"}
              <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => e.target.files && addImages(e.target.files)} />
            </label>
          </div>
        </div>
        <div className="md:col-span-2">
          <Field label="תגיות">
            <TagPicker
              tags={catalog.tags}
              value={rk.tag_ids}
              onChange={(v) => set({ tag_ids: v })}
              onCreate={async (name, group) => {
                const t = await api<PublicTag>("/api/admin/tags", { method: "POST", json: { name, group } });
                setCatalog({ ...catalog, tags: [...catalog.tags, t] });
                return t;
              }}
            />
          </Field>
        </div>
      </section>

      <h2 className="mb-2 font-semibold">הרכבה</h2>
      {quote && quote.errors.length > 0 && <p className="mb-2 text-sm text-amber-700">ההרכבה עדיין לא שלמה. אפשר לשמור כטיוטה; פרסום דורש הרכבה תקינה.</p>}
      <Builder
        catalog={catalog}
        kitTypeId={rk.kit_type_id}
        selections={rk.selections}
        onChange={(s) => set({ selections: s })}
        quantity={qty}
        onQuantityChange={setQty}
        readyKitId={rk.id}
        quoteUrl="/api/admin/quote"
        admin
        onAddComponent={(typeId, fieldId) => setAdding({ typeId, fieldId })}
        onQuote={setQuote}
      />
      <p className="mt-2 text-xs text-neutral-500">מחיר מיוחד מוצג בתצוגה רק לאחר שמירה.</p>

      <div className="mt-8 border-t pt-4">
        <Button
          variant="danger"
          onClick={async () => {
            if (!confirm("למחוק את הערכה? הזמנות קיימות לא יושפעו")) return;
            try {
              await api(`/api/admin/ready-kits/${id}`, { method: "DELETE" });
              router.push("/admin/ready-kits");
            } catch (e) {
              toast(describeError(e), "error");
            }
          }}
        >
          מחיקת ערכה
        </Button>
      </div>

      <Modal side open={!!adding} onClose={() => setAdding(null)} title={`פריט חדש ב${addingType?.name ?? "מאגר"}`}>
        {adding && addingType && (
          <ComponentForm
            typeId={adding.typeId}
            displayType={addingType.display_type as DisplayType}
            tags={catalog.tags}
            onTagCreated={(t) => setCatalog({ ...catalog, tags: [...catalog.tags, t] })}
            onCancel={() => setAdding(null)}
            onSaved={async (c) => {
              await loadCatalog();
              // select the new item in the field the admin was working on (build is kept)
              if (c.is_available && !c.is_hidden && kt?.fields.find((f) => f.id === adding.fieldId)?.input_type === "component")
                setRk((cur) =>
                  cur ? { ...cur, selections: { ...cur.selections, [adding.fieldId]: { kind: "component", component_id: c.id, size_id: c.sizes.length === 1 ? c.sizes[0].id : null } } } : cur,
                );
              setAdding(null);
            }}
          />
        )}
      </Modal>
    </div>
  );
}
