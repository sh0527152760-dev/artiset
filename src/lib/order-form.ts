/** §5.6 order request form — one schema for browser validation and server intake. */
import { z } from "zod";

const today = () => new Date().toISOString().slice(0, 10);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "תאריך לא תקין");

export const orderFormSchema = z
  .object({
    customer_name: z.string().trim().min(2, "יש להזין שם").max(120),
    email: z.email("כתובת מייל לא תקינה").max(200),
    phone: z
      .string()
      .trim()
      .regex(/^(\+972|0)[\d\s-]{8,12}$/, "מספר טלפון לא תקין"),
    organization: z.string().trim().max(200),
    /** required when the business defined shipping options (checked by the form and the server) */
    shipping_option_id: z.string().max(64),
    address: z.object({ city: z.string().trim().max(100), street: z.string().trim().max(200), notes: z.string().trim().max(300) }),
    target_date: date.refine((d) => d > today(), "תאריך היעד צריך להיות בעתיד"),
    event_date: z.union([z.literal(""), date]),
    notes: z.string().trim().max(3000),
    accept_terms: z.literal(true, { error: "יש לאשר את התנאים" }),
  })
  .superRefine((v, ctx) => {
    if (v.event_date && v.event_date < v.target_date)
      ctx.addIssue({ code: "custom", path: ["event_date"], message: "תאריך הפעילות לפני תאריך היעד לקבלה" });
  });

export type OrderForm = z.input<typeof orderFormSchema>;

export const emptyOrderForm = (): OrderForm => ({
  customer_name: "",
  email: "",
  phone: "",
  organization: "",
  shipping_option_id: "",
  address: { city: "", street: "", notes: "" },
  target_date: "",
  event_date: "",
  notes: "",
  accept_terms: false as unknown as true,
});
