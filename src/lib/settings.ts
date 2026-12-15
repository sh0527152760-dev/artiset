/** §3.6 settings keys. Every key has its own schema; only whitelisted keys are public. */
import { z } from "zod";
import { DEFAULT_PRICING_SETTINGS } from "@/lib/pricing/pricing";

const money = z.number().int().min(0).max(100_000_000);

export const settingSchemas = {
  pricing: z
    .object({
      discount_tiers: z
        .array(z.object({ min_quantity: z.number().int().positive(), discount_percent: z.number().min(0).max(100) }))
        .max(20),
      discount_scope: z.enum(["line", "order"]),
      special_price_stacks_with_discount: z.boolean(),
    })
    .refine(
      (v) => new Set(v.discount_tiers.map((t) => t.min_quantity)).size === v.discount_tiers.length,
      "קיימות מדרגות כפולות לאותו סף",
    )
    .refine(
      (v) => v.discount_tiers.every((t) => Math.abs(Math.round(t.discount_percent * 100) - t.discount_percent * 100) < 1e-9),
      "עד שתי ספרות אחרי הנקודה באחוז ההנחה",
    ),
  /** shipping / pickup options. price null = determined later by the admin. */
  shipping: z.object({
    options: z
      .array(
        z.object({
          id: z.string().min(1).max(64),
          label: z.string().trim().min(1).max(120),
          price: money.nullable(),
          requires_address: z.boolean(),
        }),
      )
      .max(20),
  }),
  /** extras the admin can add per order / per line (not discounted by default) */
  addons: z.object({
    items: z
      .array(
        z.object({
          id: z.string().min(1).max(64),
          label: z.string().trim().min(1).max(120),
          amount: money,
          scope: z.enum(["line", "order"]),
        }),
      )
      .max(50),
  }),
} as const;

export type SettingKey = keyof typeof settingSchemas;
export type SettingValue<K extends SettingKey> = z.infer<(typeof settingSchemas)[K]>;

export const settingDefaults: { [K in SettingKey]: SettingValue<K> } = {
  pricing: DEFAULT_PRICING_SETTINGS,
  shipping: { options: [] },
  addons: { items: [] },
};

/** Keys that may be read by the public website. */
export const PUBLIC_SETTING_KEYS: SettingKey[] = ["pricing", "shipping"];

export const isSettingKey = (k: string): k is SettingKey => k in settingSchemas;
