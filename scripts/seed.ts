/**
 * DEVELOPMENT SEED ONLY. Creates the initial pools from the spec (§3.1), the suggested
 * central color list (§3.5, examples awaiting approval) and one demo kit type.
 * All prices are placeholders marked as development data — not real prices.
 * Refuses to run against a database that already has pools.
 */
import { randomUUID } from "node:crypto";
import { getDb, closeDb } from "@/db";
import { componentTypes } from "@/db/schema";
import { createTag } from "@/server/services/tags";
import { createComponent, createComponentType, saveColorPool } from "@/server/services/components";
import { createKitType, createReadyKit } from "@/server/services/kits";
import { SUGGESTED_COLORS } from "@/lib/colors";

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.DEMO_SEED !== "true")
    throw new Error("seed is for development / temporary preview only (set DEMO_SEED=true)");
  const db = getDb();
  if ((await db.select().from(componentTypes)).length) {
    console.log("Database already has pools — seed skipped.");
    return;
  }
  const colors: Record<string, string> = {};
  for (const name of SUGGESTED_COLORS) colors[name] = (await createTag({ name, group: "color" }, db)).id;
  await createTag({ name: "דוגמה", group: "marketing" }, db);

  const pool = (name: string, display_type: "gallery" | "text" | "select" | "color_symbol", selection_label = "") =>
    createComponentType({ name, display_type, selection_label }, db);
  const bases = await pool("משטחים בסיסיים", "gallery", "בחירת משטח");
  const stickers = await pool("דגמי מדבקות", "gallery", "בחירת מדבקה");
  const loops = await pool("לולאות", "color_symbol", "צבע לולאות");
  const holders = await pool("סוגי מחזיקים", "gallery", "בחירת מחזיק");
  const tassels = await pool("גדילים", "color_symbol", "צבע גדיל");
  const sentences = await pool("משפטים מודפסים", "text", "בחירת משפט");
  await pool("אריזות", "gallery", "בחירת אריזה");
  await pool("כרטיסי ברכה", "gallery", "בחירת כרטיס");

  const s3 = randomUUID();
  const s5 = randomUUID();
  const circle = await createComponent(
    {
      type_id: bases.id,
      name: "עיגול אקריל (דוגמה)",
      price: 300,
      sizes: [
        { id: s3, label: "3 ס״מ", price: 300, cost: null, is_available: true },
        { id: s5, label: "5 ס״מ", price: 500, cost: null, is_available: true },
      ],
    },
    db,
  );
  const small = await createComponent({ type_id: stickers.id, name: "מדבקה קטנה (דוגמה)", price: 100 }, db);
  await createComponent({ type_id: stickers.id, name: "מדבקה גדולה (דוגמה)", price: 200 }, db);
  const ring = await createComponent({ type_id: holders.id, name: "טבעת מחזיק (דוגמה)", price: 200 }, db);
  for (const t of ["שנה טובה (דוגמה)", "חג שמח (דוגמה)"]) await createComponent({ type_id: sentences.id, text: t, price: 0 }, db);

  await saveColorPool(loops.id, { colors: ["זהב", "כסף"].map((c) => ({ color_tag_id: colors[c], selected: true, price: 50 })) }, db);
  await saveColorPool(
    tassels.id,
    { colors: ["צהוב", "ירוק", "כחול"].map((c) => ({ color_tag_id: colors[c], selected: true, price: 150, base_color_ids: [colors["זהב"], colors["כסף"]] })) },
    db,
  );

  const kt = await createKitType(
    {
      name: "מחזיק מפתחות (דוגמה)",
      base_price: 0,
      min_quantity: 10,
      is_active: true,
      fields: [
        { id: "base", label: "משטח", input_type: "component", component_type_id: bases.id, required: true, quantity: 1 },
        {
          id: "sticker",
          label: "מדבקות",
          input_type: "component",
          component_type_id: stickers.id,
          required: true,
          quantity: 1,
          conditions: { compatibility: [{ when: { field_id: "base", size_ids: [s3] }, allowed_component_ids: [small.id] }] },
        },
        { id: "holder", label: "מחזיק", input_type: "component", component_type_id: holders.id, required: true, quantity: 1 },
        { id: "loops", label: "לולאות", input_type: "component", component_type_id: loops.id, required: false, quantity: 2, conditions: { show_if: [{ field_id: "holder", has_value: true }] } },
        { id: "tassel", label: "גדיל", input_type: "component", component_type_id: tassels.id, required: false, quantity: 1, base_color_from_field_id: "loops" },
        { id: "sentence", label: "משפט מודפס", input_type: "personalization", component_type_id: sentences.id, required: false, quantity: 1, personalization_modes: ["pool", "custom", "file"] },
      ],
    },
    db,
  );
  await createReadyKit(
    {
      kit_type_id: kt.id,
      name: "ערכת דוגמה",
      selections: {
        base: { kind: "component", component_id: circle.id, size_id: s5 },
        sticker: { kind: "component", component_id: small.id },
        holder: { kind: "component", component_id: ring.id },
      },
      is_active: false,
    },
    db,
  );
  console.log("Development seed created.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
