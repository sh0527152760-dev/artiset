/** In-memory router for the demo bundle (no server, single page). */
import { useSyncExternalStore } from "react";

type Loc = { path: string; search: string };
let loc: Loc = { path: "/", search: "" };
const subs = new Set<() => void>();

export function navigate(href: string, replace = false) {
  const u = new URL(href, "https://demo.local" + loc.path);
  const changed = u.pathname !== loc.path;
  loc = { path: u.pathname, search: u.search };
  subs.forEach((f) => f());
  if (changed && !replace) window.scrollTo({ top: 0 });
}
export function useLocation() {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => loc,
  );
}
