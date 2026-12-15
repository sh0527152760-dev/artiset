import { useMemo } from "react";
import { navigate, useLocation } from "./router";

export class NotFoundError extends Error {}
export function notFound(): never {
  throw new NotFoundError("not found");
}
export function redirect(href: string): never {
  navigate(href, true);
  throw new NotFoundError("redirect");
}
export function useRouter() {
  return useMemo(
    () => ({
      push: (h: string) => navigate(h),
      replace: (h: string) => navigate(h, true),
      back: () => history.back(),
      refresh: () => {},
      prefetch: () => {},
    }),
    [],
  );
}
export function usePathname() {
  return useLocation().path;
}
export function useSearchParams() {
  const { search } = useLocation();
  return useMemo(() => new URLSearchParams(search), [search]);
}
