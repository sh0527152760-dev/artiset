/**
 * ARTISET data schema — website (catalog) entities, phases 1–2.
 * Spec: SPEC.md §3. Prices are integers in agorot. IDs are UUIDs.
 * Images/files are storage references (JSON), never binary data.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { ImageRef, KitField, ReadyKitSelections, ComponentSize, FileRef } from "@/lib/types";

const timestamps = {
  created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

export const displayTypeEnum = pgEnum("display_type", ["gallery", "text", "select", "color_symbol"]);

/** §3.5 tags — shared by kits and components. group "color" is the central color list. */
export const tags = pgTable(
  "tags",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    group: text("group").notNull(),
    sort_order: integer("sort_order").notNull().default(0),
    ...timestamps,
  },
  (t) => [uniqueIndex("tags_group_name_uq").on(t.group, t.name)],
);

/** §3.1 component_types — "pools" (מאגרים). */
export const componentTypes = pgTable("component_types", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  selection_label: text("selection_label").notNull().default(""),
  display_type: displayTypeEnum("display_type").notNull().default("gallery"),
  sort_order: integer("sort_order").notNull().default(0),
  is_active: boolean("is_active").notNull().default(true),
  ...timestamps,
});

/** §3.2 components — items in a pool. Color pools hold one technical row per (type, color). */
export const components = pgTable(
  "components",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type_id: uuid("type_id")
      .notNull()
      .references(() => componentTypes.id, { onDelete: "restrict" }),
    name: text("name"),
    description: text("description"),
    image: jsonb("image").$type<ImageRef | null>(),
    source_file: jsonb("source_file").$type<FileRef | null>(), // private storage
    price: integer("price").notNull().default(0),
    cost: integer("cost"),
    text: text("text"),
    tag_ids: uuid("tag_ids").array().notNull().default(sql`'{}'::uuid[]`),
    color_tag_id: uuid("color_tag_id").references(() => tags.id, { onDelete: "restrict" }),
    base_color_ids: uuid("base_color_ids").array(),
    sizes: jsonb("sizes").$type<ComponentSize[]>().notNull().default([]),
    is_available: boolean("is_available").notNull().default(true),
    // Deviation (documented): "hide" is distinct from "unavailable" in §3.2/§6.2.
    is_hidden: boolean("is_hidden").notNull().default(false),
    sort_order: integer("sort_order").notNull().default(0),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("components_type_color_uq")
      .on(t.type_id, t.color_tag_id)
      .where(sql`${t.color_tag_id} is not null`),
    index("components_type_idx").on(t.type_id, t.sort_order),
    check("components_price_nonneg", sql`${t.price} >= 0`),
    check("components_cost_nonneg", sql`${t.cost} is null or ${t.cost} >= 0`),
  ],
);

/** §3.3 kit_types — define which choices are shown (dynamic fields). */
export const kitTypes = pgTable(
  "kit_types",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    description: text("description"),
    image: jsonb("image").$type<ImageRef | null>(),
    fields: jsonb("fields").$type<KitField[]>().notNull().default([]),
    base_price: integer("base_price").notNull().default(0),
    min_quantity: integer("min_quantity").notNull().default(1),
    duration: text("duration"),
    instructions: text("instructions"),
    video: text("video"),
    sort_order: integer("sort_order").notNull().default(0),
    is_active: boolean("is_active").notNull().default(true),
    ...timestamps,
  },
  (t) => [
    check("kit_types_base_price_nonneg", sql`${t.base_price} >= 0`),
    check("kit_types_min_qty_pos", sql`${t.min_quantity} >= 1`),
  ],
);

/** §3.4 ready_kits — a starting point for the builder. is_active=false means draft. */
export const readyKits = pgTable(
  "ready_kits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kit_type_id: uuid("kit_type_id")
      .notNull()
      .references(() => kitTypes.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    description: text("description"),
    images: jsonb("images").$type<ImageRef[]>().notNull().default([]),
    video: text("video"),
    selections: jsonb("selections").$type<ReadyKitSelections>().notNull().default({}),
    tag_ids: uuid("tag_ids").array().notNull().default(sql`'{}'::uuid[]`),
    special_price: integer("special_price"),
    featured: boolean("featured").notNull().default(false),
    sort_order: integer("sort_order").notNull().default(0),
    is_active: boolean("is_active").notNull().default(false),
    ...timestamps,
  },
  (t) => [check("ready_kits_special_nonneg", sql`${t.special_price} is null or ${t.special_price} >= 0`)],
);

/** §3.6 settings — key/value, each key validated by a schema in lib/settings. */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
