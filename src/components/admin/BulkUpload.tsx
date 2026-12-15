"use client";

import { useEffect, useRef, useState } from "react";
import { api, describeError, uploadImage } from "./api";
import { SizesEditor } from "./ComponentForm";
import { Button, ErrorBox, Field, MoneyInput, TagPicker, TextInput, Toggle, cx, inputCls, useToast } from "./ui";
import type { ComponentSize, ImageRef, PublicTag } from "@/lib/types";

type Status = "pending" | "uploading" | "uploaded" | "saving" | "saved" | "error";
type Draft = {
  id: string; // client-generated component id => retries never duplicate
  file?: File;
  preview?: string;
  name: string;
  image?: ImageRef;
  price: number;
  cost: number | null;
  tag_ids: string[];
  sizes: ComponentSize[];
  is_available: boolean;
  status: Status;
  error?: string;
  duplicate?: boolean;
};

type Shared = { price: number; cost: number | null; tag_ids: string[]; is_available: boolean; sizes: Omit<ComponentSize, "id">[] };

const stripExt = (n: string) => n.replace(/\.[^.]+$/, "");
const freshSizes = (s: Omit<ComponentSize, "id">[]): ComponentSize[] => s.map((x) => ({ ...x, id: crypto.randomUUID() }));

async function pool<T>(items: T[], n: number, fn: (t: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(n, queue.length) }, async () => {
    while (queue.length) await fn(queue.shift()!);
  }));
}

/**
 * Bulk upload (§6.2): each image becomes a draft item named after the file, with shared
 * price/cost/tags/availability/sizes, per-item edits, progress, per-item errors and
 * retry of failed items only. For text pools, each line becomes an item.
 */
export function BulkUpload({
  typeId,
  mode,
  tags,
  onTagCreated,
  onDone,
}: {
  typeId: string;
  mode: "images" | "lines";
  tags: PublicTag[];
  onTagCreated: (t: PublicTag) => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [shared, setShared] = useState<Shared>({ price: 0, cost: null, tag_ids: [], is_available: true, sizes: [] });
  const [lines, setLines] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const ref = useRef(drafts);
  ref.current = drafts;
  const patch = (id: string, p: Partial<Draft>) => setDrafts((ds) => ds.map((d) => (d.id === id ? { ...d, ...p } : d)));

  useEffect(() => () => ref.current.forEach((d) => d.preview && URL.revokeObjectURL(d.preview)), []);

  const checkDuplicates = async (list: Draft[]) => {
    try {
      const { duplicates } = await api<{ duplicates: string[] }>(`/api/admin/component-types/${typeId}/check-names`, {
        method: "POST",
        json: { names: list.map((d) => d.name) },
      });
      const dup = new Set(duplicates.map((x) => x.trim().toLowerCase()));
      const seen = new Map<string, number>();
      for (const d of ref.current) seen.set(d.name.trim().toLowerCase(), (seen.get(d.name.trim().toLowerCase()) ?? 0) + 1);
      setDrafts((ds) => ds.map((d) => ({ ...d, duplicate: dup.has(d.name.trim().toLowerCase()) || (seen.get(d.name.trim().toLowerCase()) ?? 0) > 1 })));
    } catch {
      /* warning only */
    }
  };

  const addFiles = (files: FileList | File[]) => {
    const list = [...files].filter((f) => f.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|avif)$/i.test(f.name));
    const added: Draft[] = list.map((f) => ({
      id: crypto.randomUUID(),
      file: f,
      preview: URL.createObjectURL(f),
      name: stripExt(f.name),
      price: shared.price,
      cost: shared.cost,
      tag_ids: shared.tag_ids,
      sizes: freshSizes(shared.sizes),
      is_available: shared.is_available,
      status: "pending",
    }));
    const next = [...ref.current, ...added];
    setDrafts(next);
    checkDuplicates(next);
  };

  const parseLines = () => {
    const items = lines
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const added: Draft[] = items.map((t) => ({
      id: crypto.randomUUID(),
      name: t,
      price: shared.price,
      cost: shared.cost,
      tag_ids: shared.tag_ids,
      sizes: [],
      is_available: shared.is_available,
      status: "pending",
    }));
    const next = [...ref.current, ...added];
    setDrafts(next);
    setLines("");
    checkDuplicates(next);
  };

  const applyShared = () =>
    setDrafts((ds) =>
      ds.map((d) =>
        d.status === "saved"
          ? d
          : { ...d, price: shared.price, cost: shared.cost, tag_ids: shared.tag_ids, is_available: shared.is_available, sizes: mode === "images" ? freshSizes(shared.sizes) : [] },
      ),
    );

  const saveAll = async () => {
    setBusy(true);
    setError(null);
    try {
      // 1) upload images that are not uploaded yet (failed ones are retried)
      if (mode === "images") {
        const toUpload = ref.current.filter((d) => !d.image && d.status !== "saved");
        await pool(toUpload, 3, async (d) => {
          patch(d.id, { status: "uploading", error: undefined });
          try {
            const image = await uploadImage(d.file!);
            patch(d.id, { image, status: "uploaded" });
          } catch (e) {
            patch(d.id, { status: "error", error: describeError(e) });
          }
        });
      }
      // 2) save ready drafts in chunks; same ids => idempotent
      const ready = ref.current.filter((d) => d.status !== "saved" && (mode === "lines" || !!d.image));
      for (let i = 0; i < ready.length; i += 50) {
        const chunk = ready.slice(i, i + 50);
        chunk.forEach((d) => patch(d.id, { status: "saving", error: undefined }));
        try {
          const res = await api<{ id: string; status: string; error?: string }[]>(`/api/admin/component-types/${typeId}/bulk`, {
            method: "POST",
            json: {
              items: chunk.map((d) => ({
                id: d.id,
                ...(mode === "lines" ? { text: d.name, name: null } : { name: d.name, image: d.image }),
                price: d.price,
                cost: d.cost,
                tag_ids: d.tag_ids,
                sizes: d.sizes.map((s) => ({ ...s, label: s.label.trim() })),
                is_available: d.is_available,
              })),
            },
          });
          for (const r of res)
            patch(r.id, r.status === "error" ? { status: "error", error: r.error } : { status: "saved" });
        } catch (e) {
          chunk.forEach((d) => patch(d.id, { status: "error", error: describeError(e) }));
        }
      }
      const failed = ref.current.filter((d) => d.status === "error").length;
      const saved = ref.current.filter((d) => d.status === "saved").length;
      if (failed) toast(`נשמרו ${saved}, נכשלו ${failed}. אפשר לתקן ולנסות שוב רק את הכושלים`, "error");
      else {
        toast(`נשמרו ${saved} פריטים`);
        onDone();
      }
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  };

  const pending = drafts.filter((d) => d.status !== "saved");
  const failed = drafts.filter((d) => d.status === "error");

  return (
    <div className="space-y-4">
      {error && <ErrorBox>{error}</ErrorBox>}
      <fieldset className="rounded-md border p-3">
        <legend className="px-1 text-sm font-medium">הגדרות משותפות</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="מחיר מכירה">
            <MoneyInput value={shared.price} onChange={(v) => setShared({ ...shared, price: v ?? 0 })} />
          </Field>
          <Field label="מחיר עלות">
            <MoneyInput allowNull value={shared.cost} onChange={(v) => setShared({ ...shared, cost: v })} />
          </Field>
          <div className="pt-6">
            <Toggle label="זמין" checked={shared.is_available} onChange={(v) => setShared({ ...shared, is_available: v })} />
          </div>
        </div>
        <div className="mt-3">
          <Field label="תגיות (כולל צבעים כלליים)">
            <TagPicker
              tags={tags}
              value={shared.tag_ids}
              onChange={(v) => setShared({ ...shared, tag_ids: v })}
              onCreate={async (name, group) => {
                const t = await api<PublicTag>("/api/admin/tags", { method: "POST", json: { name, group } });
                onTagCreated(t);
                return t;
              }}
            />
          </Field>
        </div>
        {mode === "images" && (
          <div className="mt-3">
            <Field label="מערך מידות זהה לכל הטיוטות" hint="לכל רכיב ייווצרו מזהי מידות משלו, ואפשר לערוך כל רכיב בנפרד אחר כך">
              <SizesEditor
                sizes={shared.sizes.map((s, i) => ({ ...s, id: `tmpl-${i}` }))}
                onChange={(s) => setShared({ ...shared, sizes: s.map(({ id: _id, ...rest }) => (void _id, rest)) })}
              />
            </Field>
          </div>
        )}
        <Button variant="secondary" className="mt-3" onClick={applyShared} disabled={!pending.length}>
          החלה על כל הטיוטות
        </Button>
      </fieldset>

      {mode === "images" ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            addFiles(e.dataTransfer.files);
          }}
          className={cx("rounded-lg border-2 border-dashed p-6 text-center text-sm", dragOver ? "border-pink-400 bg-pink-50" : "border-neutral-300")}
        >
          <p className="mb-2">גררי לכאן תמונות, או</p>
          <label className="inline-block cursor-pointer rounded-md border bg-white px-3 py-1.5 hover:bg-neutral-50">
            בחירת קבצים
            <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => e.target.files && addFiles(e.target.files)} />
          </label>
          <p className="mt-2 text-xs text-neutral-500">כל תמונה הופכת לטיוטת פריט בשם הקובץ. שקיפות PNG נשמרת.</p>
        </div>
      ) : (
        <div className="space-y-2">
          <Field label="משפטים, שורה לכל משפט">
            <textarea className={inputCls} rows={6} value={lines} onChange={(e) => setLines(e.target.value)} />
          </Field>
          <Button variant="secondary" onClick={parseLines} disabled={!lines.trim()}>
            הוספה לרשימה
          </Button>
        </div>
      )}

      {drafts.length > 0 && (
        <div className="space-y-1">
          <div className="text-sm text-neutral-600">
            {drafts.length} טיוטות · נשמרו {drafts.filter((d) => d.status === "saved").length}
            {failed.length > 0 && <span className="text-red-600"> · נכשלו {failed.length}</span>}
          </div>
          <ul className="max-h-[45vh] divide-y overflow-y-auto rounded-md border">
            {drafts.map((d) => (
              <li key={d.id} className={cx("flex items-center gap-2 p-2", d.status === "saved" && "bg-green-50")}>
                {d.preview && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={d.preview} alt="" className="h-12 w-12 rounded object-contain" />
                )}
                <div className="min-w-0 flex-1">
                  <TextInput
                    aria-label="שם"
                    value={d.name}
                    disabled={d.status === "saved"}
                    onChange={(e) => patch(d.id, { name: e.target.value })}
                    onBlur={() => checkDuplicates(ref.current)}
                  />
                  {d.duplicate && <p className="text-xs text-amber-700">ייתכן שפריט בשם זה כבר קיים</p>}
                  {d.error && <p className="text-xs text-red-600">{d.error}</p>}
                </div>
                <MoneyInput className="w-24" ariaLabel="מחיר" value={d.price} onChange={(v) => patch(d.id, { price: v ?? 0 })} />
                <span className="w-20 text-xs text-neutral-500">
                  {{ pending: "ממתין", uploading: "מעלה…", uploaded: "הועלה", saving: "שומר…", saved: "נשמר ✓", error: "שגיאה" }[d.status]}
                </span>
                {d.status !== "saved" && (
                  <Button variant="ghost" aria-label="הסרה" onClick={() => setDrafts((ds) => ds.filter((x) => x.id !== d.id))}>
                    ✕
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex justify-end gap-2 border-t pt-3">
        <Button variant="secondary" onClick={onDone}>
          סגירה
        </Button>
        <Button onClick={saveAll} disabled={busy || !pending.length}>
          {busy ? "שומר…" : failed.length ? `ניסיון חוזר (${pending.length})` : `שמירת ${pending.length} פריטים`}
        </Button>
      </div>
    </div>
  );
}
