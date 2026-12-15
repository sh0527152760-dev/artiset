/**
 * ARTISET data schema — website (catalog) entities (§3) and business app entities (§7).
 * Spec: SPEC.md. Prices are integers in agorot. IDs are UUIDs.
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
import type {
  DeliveryMethod,
  OrderAddress,
  OrderAttachment,
  OrderCharge,
  OrderHistoryEntry,
  OrderItem,
  PurchaseAttributes,
} from "@/lib/orders";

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

/* ───────────────────────── Business app (phase 4, SPEC §7) ───────────────────────── */

export const orderSourceEnum = pgEnum("order_source", ["website", "manual"]);
export const orderStatusEnum = pgEnum("order_status", [
  "new",
  "in_progress",
  "approved",
  "preparing",
  "ready",
  "delivered",
  "canceled",
]);
export const purchaseStatusEnum = pgEnum("purchase_status", ["to_buy", "ordered", "received", "canceled"]);

/**
 * §7.1 orders — a full snapshot of what was ordered. Never joined back to the catalog for
 * display: catalog changes do not alter existing orders.
 */
export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    order_number: text("order_number").notNull(),
    source: orderSourceEnum("source").notNull(),
    source_request_id: uuid("source_request_id"),
    /** sha256 of the submitted payload: same request id + different payload is rejected (§9) */
    source_request_hash: text("source_request_hash"),
    customer_name: text("customer_name").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull(),
    organization: text("organization").notNull().default(""),
    address: jsonb("address").$type<OrderAddress | null>(),
    delivery_method: jsonb("delivery_method").$type<DeliveryMethod>().notNull(),
    target_date: text("target_date").notNull(), // YYYY-MM-DD
    event_date: text("event_date"),
    confirmed_delivery_date: text("confirmed_delivery_date"),
    items: jsonb("items").$type<OrderItem[]>().notNull(),
    subtotal: integer("subtotal").notNull(),
    discount: integer("discount").notNull().default(0),
    shipping_price: integer("shipping_price"),
    extra_charges: jsonb("extra_charges").$type<OrderCharge[]>().notNull().default([]),
    total: integer("total").notNull(),
    customer_notes: text("customer_notes"),
    admin_notes: text("admin_notes"),
    attachments: jsonb("attachments").$type<OrderAttachment[]>().notNull().default([]),
    status: orderStatusEnum("status").notNull().default("new"),
    status_history: jsonb("status_history").$type<OrderHistoryEntry[]>().notNull().default([]),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("orders_number_uq").on(t.order_number),
    uniqueIndex("orders_source_request_uq").on(t.source_request_id),
    index("orders_status_idx").on(t.status, t.target_date),
    index("orders_email_idx").on(sql`lower(${t.email})`),
  ],
);

/** §7.4 purchase_items — the business shopping list. Not inventory, not an expense. */
export const purchaseItems = pgTable(
  "purchase_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    component_id: uuid("component_id"),
    size_id: text("size_id"),
    name: text("name").notNull(),
    attributes: jsonb("attributes").$type<PurchaseAttributes>().notNull().default({}),
    image: jsonb("image").$type<ImageRef | null>(),
    source_order_id: uuid("source_order_id").references(() => orders.id, { onDelete: "set null" }),
    source_item_id: text("source_item_id"),
    source_component_id: text("source_component_id"),
    required_quantity: integer("required_quantity"),
    quantity: integer("quantity").notNull(),
    required_date: text("required_date").notNull(),
    purchase_url: text("purchase_url"),
    status: purchaseStatusEnum("status").notNull().default("to_buy"),
    notes: text("notes"),
    /** set when the source order changed or was canceled after import (§7.4) */
    needs_review: boolean("needs_review").notNull().default(false),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("purchase_source_uq")
      .on(t.source_order_id, t.source_item_id, t.source_component_id)
      .where(sql`${t.source_order_id} is not null`),
    index("purchase_status_idx").on(t.status, t.required_date),
    check("purchase_qty_pos", sql`${t.quantity} > 0`),
  ],
);
