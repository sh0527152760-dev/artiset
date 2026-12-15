/** §3.6 settings keys. Every key has its own schema; only whitelisted keys are public. */
import { z } from "zod";
import { DEFAULT_PRICING_SETTINGS } from "@/lib/pricing/pricing";

const money = z.number().int().min(0).max(100_000_000);
const text = (max = 5000) => z.string().trim().max(max);
const imageRef = z
  .object({ key: z.string().max(300), thumb_key: z.string().max(300), width: z.number().int(), height: z.number().int() })
  .nullable();
const url = z.string().trim().max(500).refine((v) => v === "" || /^https?:\/\//.test(v) || v.startsWith("/"), "קישור לא תקין");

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
  /** §3.6 business details shown on the site and the quote */
  business: z.object({
    name: text(120),
    phone: text(40),
    email: z.union([z.literal(""), z.email().max(200)]),
    address: text(300),
    whatsapp: text(40),
    hours: text(300),
  }),
  /** home page sections. Every section can be hidden; empty content is never rendered. */
  content: z.object({
    hero: z.object({ visible: z.boolean(), title: text(200), subtitle: text(500), cta_label: text(60), image: imageRef, video_url: url }),
    examples_strip: z.object({ visible: z.boolean(), title: text(200) }),
    choice_buttons: z.object({ visible: z.boolean() }),
    idea: z.object({ visible: z.boolean(), title: text(200), text: text(5000), image: imageRef }),
    banner: z.object({ visible: z.boolean(), text: text(300), link: url }),
    catalog: z.object({ visible: z.boolean(), title: text(200) }),
    how_it_works: z.object({ visible: z.boolean(), title: text(200), steps: z.array(z.object({ title: text(120), text: text(500) })).max(8) }),
    testimonials: z.object({
      visible: z.boolean(),
      title: text(200),
      items: z.array(z.object({ text: text(1000), author: text(120), image: imageRef })).max(30),
    }),
  }),
  /** content pages. Legal texts are entered by the admin only — never generated. */
  pages: z.object({
    about: text(20000),
    faq: z.array(z.object({ q: text(300), a: text(3000) })).max(60),
    terms: text(50000),
    privacy: text(50000),
    shipping_policy: text(20000),
    accessibility: text(20000),
  }),
  /** §5.5 quote settings */
  quote: z.object({ validity_days: z.number().int().min(1).max(365).nullable(), disclaimer: text(3000) }),
  /** §7.5 business-app settings (never public). Secrets stay in environment variables. */
  orders: z.object({
    /** where new-order notifications go; empty = the business email */
    notify_email: z.union([z.literal(""), z.email().max(200)]),
    number_prefix: z.string().trim().max(10).regex(/^[A-Za-z0-9-]*$/, "אותיות לועזיות, ספרות ומקף בלבד"),
    /** extra paragraph in the customer confirmation email */
    customer_message: text(3000),
  }),
} as const;

export type SettingKey = keyof typeof settingSchemas;
export type SettingValue<K extends SettingKey> = z.infer<(typeof settingSchemas)[K]>;

export const settingDefaults: { [K in SettingKey]: SettingValue<K> } = {
  pricing: DEFAULT_PRICING_SETTINGS,
  shipping: { options: [] },
  addons: { items: [] },
  business: { name: "ARTISET ארטיסט", phone: "", email: "", address: "", whatsapp: "", hours: "" },
  content: {
    hero: { visible: true, title: "ערכות יצירה לבתי ספר, קבוצות ומוסדות", subtitle: "", cta_label: "להרכבת ערכה", image: null, video_url: "" },
    examples_strip: { visible: true, title: "" },
    choice_buttons: { visible: true },
    idea: { visible: false, title: "", text: "", image: null },
    banner: { visible: false, text: "", link: "" },
    catalog: { visible: true, title: "הקטלוג" },
    how_it_works: {
      visible: true,
      title: "איך זה עובד",
      steps: [
        { title: "בוחרים", text: "ערכה מוכנה או הרכבה אישית" },
        { title: "מתאימים", text: "רכיבים, צבעים, משפטים וכמות" },
        { title: "שולחים בקשה", text: "עם הצעת מחיר לפי הבחירות" },
        { title: "מאשרים", text: "נחזור אליכם לאישור ההזמנה" },
      ],
    },
    testimonials: { visible: true, title: "", items: [] },
  },
  pages: { about: "", faq: [], terms: "", privacy: "", shipping_policy: "", accessibility: "" },
  quote: { validity_days: null, disclaimer: "" },
  orders: { notify_email: "", number_prefix: "", customer_message: "" },
};

/** Keys that may be read by the public website. */
export const PUBLIC_SETTING_KEYS: SettingKey[] = ["pricing", "shipping", "business", "content", "pages", "quote"];

export const isSettingKey = (k: string): k is SettingKey => k in settingSchemas;
