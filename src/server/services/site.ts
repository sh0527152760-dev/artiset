import "server-only";
import { cache } from "react";
import { publicCatalog } from "./catalog";

/** One public catalog load per request, shared by layout and page. */
export const getSite = cache(async () => publicCatalog());
export type Site = Awaited<ReturnType<typeof getSite>>;
