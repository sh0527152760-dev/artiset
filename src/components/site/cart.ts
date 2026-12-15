"use client";

/**
 * Order lines kept in the browser until the order request is sent (no customer accounts,
 * no quote storage on the server — §5.5, §13). Prices are never stored here: the server
 * recomputes them on every view.
 */
import { useCallback, useEffect, useState } from "react";
import type { Selections } from "@/lib/types";

export type CartLine = {
  id: string;
  kit_type_id: string;
  ready_kit_id: string | null;
  selections: Selections;
  quantity: number;
};

const KEY = "artiset_order_v1";
const EVT = "artiset-cart";

function read(): CartLine[] {
  if (typeof window === "undefined") return [];
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
function write(lines: CartLine[]) {
  localStorage.setItem(KEY, JSON.stringify(lines));
  window.dispatchEvent(new Event(EVT));
}

export function useCart() {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const sync = () => setLines(read());
    sync();
    setReady(true);
    window.addEventListener(EVT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const upsert = useCallback((line: Omit<CartLine, "id"> & { id?: string }) => {
    const all = read();
    const id = line.id ?? crypto.randomUUID();
    const i = all.findIndex((l) => l.id === id);
    const next = { ...line, id } as CartLine;
    if (i >= 0) all[i] = next;
    else all.push(next);
    write(all);
    return id;
  }, []);
  const remove = useCallback((id: string) => write(read().filter((l) => l.id !== id)), []);
  const duplicate = useCallback((id: string) => {
    const all = read();
    const l = all.find((x) => x.id === id);
    if (l) write([...all, { ...l, id: crypto.randomUUID() }]);
  }, []);
  const setQuantity = useCallback((id: string, quantity: number) => write(read().map((l) => (l.id === id ? { ...l, quantity } : l))), []);
  const clear = useCallback(() => write([]), []);
  return { lines, ready, upsert, remove, duplicate, setQuantity, clear };
}
