"use client";

import { createContext, useCallback, useContext, useEffect, useId, useState, type ReactNode } from "react";
import { colorSwatch } from "@/lib/colors";
import { fromAgorot, mediaUrl, toAgorot } from "./api";
import type { ImageRef, PublicTag } from "@/lib/types";
import { TAG_GROUPS } from "@/lib/types";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Button({
  variant = "primary",
  className,
  ...p
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost" }) {
  return (
    <button
      type="button"
      {...p}
      className={cx(
        "inline-flex items-center justify-center gap-1 rounded-md px-3 py-1.5 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary" && "bg-neutral-800 text-white hover:bg-neutral-700",
        variant === "secondary" && "border border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-50",
        variant === "danger" && "border border-red-300 bg-white text-red-700 hover:bg-red-50",
        variant === "ghost" && "text-neutral-700 hover:bg-neutral-100",
        className,
      )}
    />
  );
}

export function Field({ label, hint, children, error }: { label: string; hint?: string; error?: string | null; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-neutral-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-neutral-500">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}

export const inputCls =
  "w-full rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-sm focus:border-pink-400 focus:outline-none focus:ring-1 focus:ring-pink-300";

export function TextInput(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(inputCls, p.className)} />;
}

/** Money input in shekels; value/onChange in agorot (null = empty). */
export function MoneyInput({
  value,
  onChange,
  allowNull = false,
  placeholder,
  className,
  ariaLabel,
}: {
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  allowNull?: boolean;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}) {
  const [text, setText] = useState(fromAgorot(value));
  const [bad, setBad] = useState(false);
  useEffect(() => {
    const cur = toAgorot(text);
    if (cur !== (value ?? null)) setText(fromAgorot(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <div className={cx("relative", className)}>
      <input
        inputMode="decimal"
        aria-label={ariaLabel}
        className={cx(inputCls, "pl-6", bad && "border-red-400")}
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          setText(e.target.value);
          const a = toAgorot(e.target.value);
          if (a === null) {
            setBad(!allowNull);
            if (allowNull) onChange(null);
            else onChange(0);
          } else if (Number.isNaN(a)) setBad(true);
          else {
            setBad(false);
            onChange(a);
          }
        }}
      />
      <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs text-neutral-400">₪</span>
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" className="h-4 w-4 accent-neutral-800" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
  side,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
  side?: boolean;
}) {
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex bg-black/30" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        className={cx(
          "flex max-h-full flex-col overflow-hidden bg-white shadow-xl",
          side ? "mr-auto h-full w-full max-w-xl" : cx("m-auto w-full rounded-lg", wide ? "max-w-4xl" : "max-w-lg"),
        )}
      >
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 id={id} className="text-base font-semibold">
            {title}
          </h2>
          <button className="rounded p-1 text-neutral-500 hover:bg-neutral-100" onClick={onClose} aria-label="סגירה">
            ✕
          </button>
        </div>
        <div className="overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}

// ---- toasts ----
type Toast = { id: number; text: string; kind: "ok" | "error" };
const ToastCtx = createContext<(text: string, kind?: Toast["kind"]) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, kind: Toast["kind"] = "ok") => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, text, kind }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), kind === "error" ? 7000 : 3000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-4 left-4 z-[60] flex flex-col gap-2" aria-live="polite">
        {items.map((t) => (
          <div
            key={t.id}
            className={cx(
              "max-w-sm rounded-md px-4 py-2 text-sm shadow-lg",
              t.kind === "ok" ? "bg-neutral-800 text-white" : "bg-red-600 text-white",
            )}
          >
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ---- states ----
export const Loading = () => <p className="py-8 text-center text-sm text-neutral-500">טוען…</p>;
export const Empty = ({ children }: { children: ReactNode }) => (
  <div className="rounded-lg border border-dashed border-neutral-300 py-10 text-center text-sm text-neutral-500">{children}</div>
);
export const ErrorBox = ({ children }: { children: ReactNode }) => (
  <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
    {children}
  </div>
);

export function Thumb({ image, alt, size = 64 }: { image: ImageRef | null | undefined; alt: string; size?: number }) {
  if (!image)
    return (
      <div style={{ width: size, height: size }} className="flex items-center justify-center rounded bg-neutral-100 text-[10px] text-neutral-400">
        אין תמונה
      </div>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={mediaUrl(image.thumb_key)}
      alt={alt}
      loading="lazy"
      style={{ width: size, height: size }}
      className="rounded bg-[repeating-conic-gradient(#f3f3f3_0%_25%,#fff_0%_50%)] bg-[length:12px_12px] object-contain"
    />
  );
}

export function ColorSymbol({ name, size = 22 }: { name: string; size?: number }) {
  const bg = colorSwatch(name);
  if (!bg) return null;
  return (
    <span
      aria-hidden
      className="inline-block shrink-0 rounded-full border border-neutral-300"
      style={{ width: size, height: size, background: bg }}
    />
  );
}

/** Multi-select tag picker grouped by tag group. Colors are chosen from the central list only. */
export function TagPicker({
  tags,
  value,
  onChange,
  groups,
  onCreate,
}: {
  tags: PublicTag[];
  value: string[];
  onChange: (v: string[]) => void;
  groups?: string[];
  onCreate?: (name: string, group: string) => Promise<PublicTag>;
}) {
  const [newName, setNewName] = useState("");
  const [newGroup, setNewGroup] = useState("style");
  const shown = TAG_GROUPS.filter((g) => !groups || groups.includes(g.id));
  return (
    <div className="space-y-2">
      {shown.map((g) => {
        const list = tags.filter((t) => t.group === g.id);
        if (!list.length) return null;
        return (
          <div key={g.id}>
            <div className="mb-1 text-xs text-neutral-500">{g.label}</div>
            <div className="flex flex-wrap gap-1.5">
              {list.map((t) => {
                const on = value.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => onChange(on ? value.filter((x) => x !== t.id) : [...value, t.id])}
                    className={cx(
                      "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs",
                      on ? "border-neutral-800 bg-neutral-800 text-white" : "border-neutral-300 bg-white hover:bg-neutral-50",
                    )}
                  >
                    {g.id === "color" && <ColorSymbol name={t.name} size={12} />}
                    {t.name}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      {onCreate && (
        <div className="flex items-center gap-2 pt-1">
          <TextInput placeholder="תגית חדשה" value={newName} onChange={(e) => setNewName(e.target.value)} className="max-w-40" />
          <select className={cx(inputCls, "max-w-32")} value={newGroup} onChange={(e) => setNewGroup(e.target.value)} aria-label="קבוצה">
            {TAG_GROUPS.filter((g) => g.id !== "color").map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
          <Button
            variant="secondary"
            disabled={!newName.trim()}
            onClick={async () => {
              const t = await onCreate(newName.trim(), newGroup);
              onChange([...new Set([...value, t.id])]);
              setNewName("");
            }}
          >
            הוספה
          </Button>
        </div>
      )}
    </div>
  );
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-xl font-semibold">{title}</h1>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export const ils = (a: number | null | undefined) =>
  a === null || a === undefined ? "—" : `₪${(a / 100).toLocaleString("he-IL", { maximumFractionDigits: 2 })}`;
