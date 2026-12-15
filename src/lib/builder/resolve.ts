/**
 * Builder resolver — the single source of truth for which fields are visible,
 * which items/sizes are allowed, and whether a combination is orderable (§3.3, §4, §5.4).
 * Pure function: runs in the browser for instant feedback and on the server as the
 * authoritative check. The server passes `internal: true` to also derive the
 * internal tassel base color (never shown to customers).
 */
import type {
  ComponentSize,
  FieldValue,
  KitField,
  SelectionMatch,
  Selections,
} from "@/lib/types";

export type ResolverComponent = {
  id: string;
  type_id: string;
  name: string;
  price: number;
  is_available: boolean;
  is_hidden?: boolean;
  color_tag_id: string | null;
  sizes: (Pick<ComponentSize, "id" | "label" | "price" | "is_available"> & { cost?: number | null })[];
  // internal only
  base_color_ids?: string[] | null;
  cost?: number | null;
};

export type ResolverKitType = {
  id: string;
  fields: KitField[];
  base_price: number;
  min_quantity: number;
};

export type ResolveIssueCode =
  | "required_missing"
  | "invalid_component"
  | "unavailable_component"
  | "incompatible_component"
  | "size_required"
  | "invalid_size"
  | "unavailable_size"
  | "not_orderable"
  | "invalid_option"
  | "invalid_value"
  | "text_too_long"
  | "base_color_blocked"
  | "unknown_field";

export type ResolveIssue = { field_id: string; code: ResolveIssueCode; message: string };

export type ResolvedField = {
  field: KitField;
  visible: boolean;
  /** Orderable items in this field's pool after availability + conditions. */
  allowed_component_ids: string[];
  /** Allowed sizes for the currently selected component (if it has sizes). */
  allowed_size_ids: string[];
  value: FieldValue | null;
};

export type BaseColorResult = {
  field_id: string;
  base_color_id: string | null;
  needs_admin_decision: boolean;
};

export type ResolveResult = {
  fields: ResolvedField[];
  selections: Selections; // cleaned
  /** Selections that were dropped (hidden field, unavailable or incompatible). */
  cleared: ResolveIssue[];
  errors: ResolveIssue[];
  orderable: boolean;
  base_colors: BaseColorResult[];
};

export const MAX_TEXT_LENGTH = 500;

const MSG: Record<ResolveIssueCode, string> = {
  required_missing: "יש לבחור ערך בשדה חובה",
  invalid_component: "הפריט שנבחר אינו שייך לשדה זה",
  unavailable_component: "הפריט שנבחר אינו זמין כעת",
  incompatible_component: "הפריט שנבחר אינו מתאים לבחירה הקודמת",
  size_required: "יש לבחור מידה",
  invalid_size: "המידה שנבחרה אינה שייכת לפריט",
  unavailable_size: "המידה שנבחרה אינה זמינה או אינה מתאימה",
  not_orderable: "לפריט זה אין כרגע מידה זמינה",
  invalid_option: "האפשרות שנבחרה אינה קיימת",
  invalid_value: "ערך לא תקין",
  text_too_long: `הטקסט ארוך מ-${MAX_TEXT_LENGTH} תווים`,
  base_color_blocked: "שילוב צבעים זה אינו זמין",
  unknown_field: "שדה לא מוכר",
};

const issue = (field_id: string, code: ResolveIssueCode): ResolveIssue => ({
  field_id,
  code,
  message: MSG[code],
});

/** Component id referenced by a value (component field or personalization from pool). */
export function valueComponentId(v: FieldValue | null | undefined): string | null {
  if (!v) return null;
  if (v.kind === "component") return v.component_id;
  if (v.kind === "personalization" && v.mode === "pool") return v.component_id ?? null;
  return null;
}

export function matches(m: SelectionMatch, sel: Selections): boolean {
  const v = sel[m.field_id] ?? null;
  if (m.has_value === false) return v === null;
  if (m.has_value === true && v === null) return false;
  if (m.component_ids?.length) {
    const cid = valueComponentId(v);
    if (!cid || !m.component_ids.includes(cid)) return false;
  }
  if (m.size_ids?.length) {
    const sid = v?.kind === "component" ? v.size_id : null;
    if (!sid || !m.size_ids.includes(sid)) return false;
  }
  if (m.option_ids?.length) {
    if (v?.kind !== "choice" || !m.option_ids.includes(v.option_id)) return false;
  }
  // a bare {field_id} with nothing else means "has a value"
  if (m.has_value === undefined && !m.component_ids?.length && !m.size_ids?.length && !m.option_ids?.length) {
    return v !== null;
  }
  return true;
}

function intersect(a: string[] | null, b: string[]): string[] {
  if (a === null) return [...b];
  const s = new Set(b);
  return a.filter((x) => s.has(x));
}

/** Sizes of a component that can be ordered given restrictions (null = no restriction). */
export function orderableSizeIds(c: ResolverComponent, restrict: string[] | null): string[] {
  return c.sizes
    .filter((s) => s.is_available && (restrict === null || restrict.includes(s.id)))
    .map((s) => s.id);
}

function isEmptyValue(v: FieldValue | null | undefined): boolean {
  if (!v) return true;
  switch (v.kind) {
    case "component":
      return !v.component_id;
    case "text":
      return v.value.trim() === "";
    case "choice":
      return !v.option_id;
    case "file":
      return !v.later && !v.file;
    case "personalization":
      if (v.mode === "pool") return !v.component_id;
      if (v.mode === "custom") return !v.text || v.text.trim() === "";
      return !v.file && !v.text; // "file" mode: file now, or a note that it will be sent later
  }
}

export function resolveKit(input: {
  kitType: ResolverKitType;
  components: Map<string, ResolverComponent> | Record<string, ResolverComponent>;
  selections: Selections;
  internal?: boolean;
}): ResolveResult {
  const comps =
    input.components instanceof Map ? input.components : new Map(Object.entries(input.components));
  const { kitType } = input;
  const raw = input.selections ?? {};
  const clean: Selections = {};
  const cleared: ResolveIssue[] = [];
  const errors: ResolveIssue[] = [];
  const fields: ResolvedField[] = [];
  const base_colors: BaseColorResult[] = [];

  const known = new Set(kitType.fields.map((f) => f.id));
  for (const k of Object.keys(raw)) if (!known.has(k)) cleared.push(issue(k, "unknown_field"));

  // insertion order = sort order supplied by the caller
  const poolOf = (typeId: string | null | undefined) =>
    [...comps.values()].filter((c) => c.type_id === typeId && !c.is_hidden);

  for (const f of kitType.fields) {
    const visible = (f.conditions?.show_if ?? []).every((m) => matches(m, clean));
    let value: FieldValue | null = raw[f.id] ?? null;
    if (isEmptyValue(value)) value = null;

    // restrictions from compatibility rules whose "when" matches earlier selections
    let restrictComps: string[] | null = f.allowed_component_ids ?? null;
    let restrictSizes: string[] | null = null;
    for (const rule of f.conditions?.compatibility ?? []) {
      if (!matches(rule.when, clean)) continue;
      if (rule.allowed_component_ids) restrictComps = intersect(restrictComps, rule.allowed_component_ids);
      if (rule.allowed_size_ids) restrictSizes = intersect(restrictSizes, rule.allowed_size_ids);
    }

    let allowed: string[] = [];
    if ((f.input_type === "component" || f.input_type === "personalization") && f.component_type_id) {
      allowed = poolOf(f.component_type_id)
        .filter((c) => c.is_available)
        .filter((c) => restrictComps === null || restrictComps.includes(c.id))
        .filter((c) => c.sizes.length === 0 || orderableSizeIds(c, restrictSizes).length > 0)
        .map((c) => c.id);
    }

    let allowedSizes: string[] = [];

    if (!visible) {
      if (value) cleared.push(issue(f.id, "invalid_value"));
      fields.push({ field: f, visible, allowed_component_ids: allowed, allowed_size_ids: [], value: null });
      continue;
    }

    if (value) {
      const bad = (code: ResolveIssueCode) => {
        cleared.push(issue(f.id, code));
        value = null;
      };
      switch (f.input_type) {
        case "component": {
          if (value.kind !== "component") {
            bad("invalid_value");
            break;
          }
          const c = comps.get(value.component_id);
          if (!c || c.type_id !== f.component_type_id || c.is_hidden) {
            bad("invalid_component");
            break;
          }
          if (f.allowed_component_ids && !f.allowed_component_ids.includes(c.id)) {
            bad("invalid_component");
            break;
          }
          if (!c.is_available) {
            bad("unavailable_component");
            break;
          }
          if (restrictComps !== null && !restrictComps.includes(c.id)) {
            bad("incompatible_component");
            break;
          }
          if (c.sizes.length === 0) {
            if (value.size_id) {
              bad("invalid_size");
              break;
            }
            value = { kind: "component", component_id: c.id };
            break;
          }
          allowedSizes = orderableSizeIds(c, restrictSizes);
          if (allowedSizes.length === 0) {
            bad("not_orderable");
            break;
          }
          const sid = value.size_id ?? null;
          if (sid) {
            // the size must belong to the selected component (never trust the browser)
            if (!c.sizes.some((s) => s.id === sid)) {
              bad("invalid_size");
              break;
            }
            if (!allowedSizes.includes(sid)) {
              // keep component, drop size (dependent selection)
              cleared.push(issue(f.id, "unavailable_size"));
              value = { kind: "component", component_id: c.id, size_id: null };
            } else {
              value = { kind: "component", component_id: c.id, size_id: sid };
            }
          }
          if (value && value.kind === "component" && !value.size_id) {
            if (allowedSizes.length === 1) value = { kind: "component", component_id: c.id, size_id: allowedSizes[0] };
            else {
              errors.push(issue(f.id, "size_required"));
              value = { kind: "component", component_id: c.id, size_id: null };
            }
          }
          break;
        }
        case "text": {
          if (value.kind !== "text") bad("invalid_value");
          else if (value.value.length > MAX_TEXT_LENGTH) {
            errors.push(issue(f.id, "text_too_long"));
          } else value = { kind: "text", value: value.value.trim() };
          break;
        }
        case "choice": {
          if (value.kind !== "choice") bad("invalid_value");
          else if (!(f.options ?? []).some((o) => o.id === (value as { option_id: string }).option_id)) bad("invalid_option");
          break;
        }
        case "file": {
          if (value.kind !== "file") bad("invalid_value");
          break;
        }
        case "personalization": {
          if (value.kind !== "personalization") {
            bad("invalid_value");
            break;
          }
          const modes = f.personalization_modes ?? ["pool", "custom", "file"];
          if (!modes.includes(value.mode)) {
            bad("invalid_value");
            break;
          }
          if (value.mode === "pool") {
            const c = value.component_id ? comps.get(value.component_id) : undefined;
            if (!c || c.type_id !== f.component_type_id || c.is_hidden) bad("invalid_component");
            else if (!c.is_available) bad("unavailable_component");
            else if (!allowed.includes(c.id)) bad("incompatible_component");
            else value = { kind: "personalization", mode: "pool", component_id: c.id };
          } else if (value.mode === "custom") {
            const t = (value.text ?? "").trim();
            if (t.length > MAX_TEXT_LENGTH) errors.push(issue(f.id, "text_too_long"));
            value = { kind: "personalization", mode: "custom", text: t };
          } else {
            value = {
              kind: "personalization",
              mode: "file",
              file: value.file ?? null,
              text: value.text?.trim() || null,
            };
          }
          break;
        }
      }
    }

    if (!value && f.required) errors.push(issue(f.id, "required_missing"));
    if (value) clean[f.id] = value;
    fields.push({ field: f, visible, allowed_component_ids: allowed, allowed_size_ids: allowedSizes, value });
  }

  // Internal tassel base color (§3.3): derived from the loops' color, never chosen by the customer.
  if (input.internal) {
    for (const f of kitType.fields) {
      if (f.input_type !== "component" || !f.base_color_from_field_id) continue;
      const v = clean[f.id];
      if (!v || v.kind !== "component") continue;
      const tassel = comps.get(v.component_id);
      if (!tassel) continue;
      const allowedBases = tassel.base_color_ids && tassel.base_color_ids.length ? tassel.base_color_ids : null;
      const loopVal = clean[f.base_color_from_field_id];
      const loopColor = loopVal && loopVal.kind === "component" ? comps.get(loopVal.component_id)?.color_tag_id ?? null : null;

      if (loopColor) {
        if (allowedBases && !allowedBases.includes(loopColor)) {
          errors.push(issue(f.id, "base_color_blocked"));
          base_colors.push({ field_id: f.id, base_color_id: null, needs_admin_decision: false });
        } else base_colors.push({ field_id: f.id, base_color_id: loopColor, needs_admin_decision: false });
        continue;
      }
      const def = f.default_base_color_id ?? null;
      if (def && (!allowedBases || allowedBases.includes(def))) {
        base_colors.push({ field_id: f.id, base_color_id: def, needs_admin_decision: false });
      } else {
        // never guess: flag for an admin decision before approval / purchasing
        base_colors.push({ field_id: f.id, base_color_id: null, needs_admin_decision: true });
      }
    }
  }

  return {
    fields,
    selections: clean,
    cleared,
    errors,
    orderable: errors.length === 0,
    base_colors,
  };
}

/** Initial selections for a new build: field defaults only (never auto-pick otherwise). */
export function defaultSelections(kitType: ResolverKitType): Selections {
  const s: Selections = {};
  for (const f of kitType.fields) {
    if (f.input_type === "component" && f.default_component_id) {
      s[f.id] = { kind: "component", component_id: f.default_component_id, size_id: f.default_size_id ?? null };
    }
  }
  return s;
}

/** Canonical key of the parts of a build that define "the original combination" of a ready kit. */
export function combinationKey(kitType: ResolverKitType, sel: Selections): string {
  const parts: string[] = [];
  for (const f of kitType.fields) {
    const v = sel[f.id];
    if (f.input_type === "component") {
      parts.push(v && v.kind === "component" ? `${f.id}=${v.component_id}/${v.size_id ?? ""}` : `${f.id}=`);
    } else if (f.input_type === "choice") {
      parts.push(v && v.kind === "choice" ? `${f.id}=${v.option_id}` : `${f.id}=`);
    }
  }
  return parts.join("|");
}
