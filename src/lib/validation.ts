/** Server-side input schemas (zod). JSON/array fields are always validated here. */
import { z } from "zod";

export const uuid = z.uuid();
const money = z.number().int().min(0).max(100_000_000);
const optMoney = money.nullable().optional();
const str = (max = 200) => z.string().trim().max(max);
const optText = (max = 5000) => z.string().trim().max(max).nullable().optional();

export const imageRefSchema = z.object({
  key: z.string().max(300),
  thumb_key: z.string().max(300),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  alt: z.string().max(300).optional(),
});
export const fileRefSchema = z.object({
  key: z.string().max(300),
  name: z.string().max(200),
  mime: z.string().max(200),
  size: z.number().int().nonnegative(),
});

export const tagGroupSchema = z.enum(["style", "audience", "occasion", "topic", "color", "marketing"]);
export const tagInput = z.object({
  name: str(80).min(1),
  group: tagGroupSchema,
  sort_order: z.number().int().optional(),
});

export const componentTypeInput = z.object({
  name: str(120).min(1),
  selection_label: str(200).default(""),
  display_type: z.enum(["gallery", "text", "select", "color_symbol"]),
  sort_order: z.number().int().optional(),
  is_active: z.boolean().default(true),
});

export const sizeSchema = z.object({
  id: uuid,
  label: str(80).min(1),
  price: optMoney.transform((v) => v ?? null),
  cost: optMoney.transform((v) => v ?? null),
  is_available: z.boolean().default(true),
});

export const componentInput = z.object({
  id: uuid.optional(), // client-generated id makes bulk uploads idempotent
  type_id: uuid,
  name: str(200).nullable().optional(),
  description: optText(),
  image: imageRefSchema.nullable().optional(),
  source_file: fileRefSchema.nullable().optional(),
  price: money.default(0),
  cost: optMoney,
  text: optText(2000),
  tag_ids: z.array(uuid).max(50).default([]),
  base_color_ids: z.array(uuid).max(10).nullable().optional(),
  sizes: z
    .array(sizeSchema)
    .max(50)
    .default([])
    .refine((a) => new Set(a.map((s) => s.id)).size === a.length, "מזהי מידות כפולים"),
  is_available: z.boolean().default(true),
  is_hidden: z.boolean().default(false),
  sort_order: z.number().int().optional(),
});
export type ComponentInput = z.infer<typeof componentInput>;

export const componentPatch = componentInput.omit({ id: true, type_id: true });

export const bulkComponentsInput = z.object({
  type_id: uuid,
  items: z.array(componentInput.omit({ type_id: true }).extend({ id: uuid })).min(1).max(200),
});

export const bulkEditInput = z.object({
  ids: z.array(uuid).min(1).max(1000),
  set: z
    .object({
      price: money.optional(),
      cost: optMoney,
      is_available: z.boolean().optional(),
      is_hidden: z.boolean().optional(),
      add_tag_ids: z.array(uuid).optional(),
      remove_tag_ids: z.array(uuid).optional(),
    })
    .refine((o) => Object.values(o).some((v) => v !== undefined), "לא נבחרה פעולה"),
});

export const colorPoolInput = z.object({
  colors: z
    .array(
      z.object({
        color_tag_id: uuid,
        selected: z.boolean(),
        price: money,
        cost: optMoney,
        base_color_ids: z.array(uuid).max(10).nullable().optional(),
      }),
    )
    .max(200),
});

// ---- kit types ----
const selectionMatch = z.object({
  field_id: z.string().min(1).max(64),
  component_ids: z.array(uuid).optional(),
  size_ids: z.array(uuid).optional(),
  option_ids: z.array(z.string().max(64)).optional(),
  has_value: z.boolean().optional(),
});

export const kitFieldSchema = z.object({
  id: z.string().min(1).max(64).regex(/^[a-zA-Z0-9_-]+$/),
  label: str(120).min(1),
  input_type: z.enum(["component", "text", "file", "choice", "personalization"]),
  component_type_id: uuid.nullable().optional(),
  required: z.boolean().default(false),
  quantity: z.number().int().min(1).max(1000).default(1),
  allowed_component_ids: z.array(uuid).nullable().optional(),
  default_component_id: uuid.nullable().optional(),
  default_size_id: uuid.nullable().optional(),
  options: z
    .array(z.object({ id: z.string().min(1).max(64), label: str(120).min(1), price: optMoney.transform((v) => v ?? null) }))
    .max(50)
    .nullable()
    .optional(),
  conditions: z
    .object({
      show_if: z.array(selectionMatch).max(10).optional(),
      compatibility: z
        .array(
          z.object({
            when: selectionMatch,
            allowed_component_ids: z.array(uuid).optional(),
            allowed_size_ids: z.array(uuid).optional(),
          }),
        )
        .max(100)
        .optional(),
    })
    .nullable()
    .optional(),
  pricing: z.object({ per_unit: optMoney, one_time: optMoney }).nullable().optional(),
  base_color_from_field_id: z.string().max(64).nullable().optional(),
  default_base_color_id: uuid.nullable().optional(),
  personalization_modes: z.array(z.enum(["pool", "custom", "file"])).min(1).nullable().optional(),
});

export const kitTypeInput = z.object({
  name: str(120).min(1),
  description: optText(),
  image: imageRefSchema.nullable().optional(),
  fields: z.array(kitFieldSchema).max(40).default([]),
  base_price: money.default(0),
  min_quantity: z.number().int().min(1).max(100000).default(1),
  duration: str(120).nullable().optional(),
  instructions: optText(20000),
  video: z.string().trim().max(500).nullable().optional(),
  sort_order: z.number().int().optional(),
  is_active: z.boolean().default(true),
});

// ---- selections / ready kits ----
export const fieldValueSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("component"), component_id: uuid, size_id: uuid.nullable().optional() }),
  z.object({ kind: z.literal("text"), value: z.string().max(2000) }),
  z.object({ kind: z.literal("choice"), option_id: z.string().max(64) }),
  z.object({ kind: z.literal("file"), later: z.boolean(), file: fileRefSchema.nullable().optional() }),
  z.object({
    kind: z.literal("personalization"),
    mode: z.enum(["pool", "custom", "file"]),
    component_id: uuid.nullable().optional(),
    text: z.string().max(2000).nullable().optional(),
    file: fileRefSchema.nullable().optional(),
  }),
]);
export const selectionsSchema = z.record(z.string().max(64), fieldValueSchema);

export const readyKitInput = z.object({
  kit_type_id: uuid,
  name: str(200).min(1),
  description: optText(),
  images: z.array(imageRefSchema).max(30).default([]),
  video: z.string().trim().max(500).nullable().optional(),
  selections: selectionsSchema.default({}),
  tag_ids: z.array(uuid).max(50).default([]),
  special_price: optMoney,
  featured: z.boolean().default(false),
  sort_order: z.number().int().optional(),
  is_active: z.boolean().default(false),
});

export const quoteInput = z.object({
  lines: z
    .array(
      z.object({
        kit_type_id: uuid,
        ready_kit_id: uuid.nullable().optional(),
        selections: selectionsSchema,
        quantity: z.number().int().min(1).max(100000),
      }),
    )
    .min(1)
    .max(50),
  shipping_option_id: z.string().max(64).nullable().optional(),
});

/**
 * Parse a partial update. zod applies `.default()` even under `.partial()`, which would
 * silently reset omitted fields — so only keys actually present in the input are kept.
 */
export function parsePatch<T extends z.ZodObject>(schema: T, input: unknown): Partial<z.infer<T>> {
  const parsed = schema.partial().parse(input) as Record<string, unknown>;
  const present = input && typeof input === "object" ? new Set(Object.keys(input)) : new Set<string>();
  return Object.fromEntries(Object.entries(parsed).filter(([k]) => present.has(k))) as Partial<z.infer<T>>;
}
