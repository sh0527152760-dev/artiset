import type { PublicCatalog } from "@/server/services/catalog";
import data from "./catalog.json";

/** Demo data: a snapshot of the public catalog (development sample data). */
export const getSite = () => data as unknown as PublicCatalog;
export type Site = PublicCatalog;
