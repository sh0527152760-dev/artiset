/** Shared domain types (client + server). Money is always integer agorot. */

export type ImageRef = {
  key: string; // public storage key of the optimized image
  thumb_key: string; // public storage key of the thumbnail
  width: number;
  height: number;
  alt?: string;
};

export type FileRef = {
  key: string; // private storage key
  name: string; // original file name
  mime: string;
  size: number;
};

/** §3.2 local size list of a component. null price/cost = use component default; 0 is valid. */
export type ComponentSize = {
  id: string;
  label: string;
  price: number | null;
  cost: number | null;
  is_available: boolean;
};

export type FieldInputType = "component" | "text" | "file" | "choice" | "personalization";

export type ChoiceOption = { id: string; label: string; price: number | null };

/** A selection reference used in conditions. Empty arrays/undefined = "any". */
export type SelectionMatch = {
  field_id: string;
  component_ids?: string[];
  size_ids?: string[];
  option_ids?: string[];
  /** true: field must have any value; false: field must be empty */
  has_value?: boolean;
};

/**
 * Basic conditions only (§3.3): show/hide by a previous choice, and restricting
 * compatible items/sizes by previous component+size choices.
 */
export type FieldConditions = {
  show_if?: SelectionMatch[]; // all must match
  compatibility?: {
    when: SelectionMatch;
    allowed_component_ids?: string[];
    allowed_size_ids?: string[];
  }[];
};

export type FieldPricing = {
  /** added to unit price when the field has a value */
  per_unit?: number | null;
  /** one-time charge per order line when the field has a value (e.g. graphic prep) */
  one_time?: number | null;
};

export type KitField = {
  id: string;
  label: string;
  input_type: FieldInputType;
  component_type_id?: string | null;
  required: boolean;
  quantity: number;
  allowed_component_ids?: string[] | null; // null = whole pool
  default_component_id?: string | null;
  default_size_id?: string | null;
  options?: ChoiceOption[] | null; // for "choice"
  conditions?: FieldConditions | null;
  pricing?: FieldPricing | null;
  /** tassel fields: id of the loops field whose color becomes the internal base color */
  base_color_from_field_id?: string | null;
  default_base_color_id?: string | null;
  /** personalization: allowed modes */
  personalization_modes?: ("pool" | "custom" | "file")[] | null;
};

/** A value chosen for one field. */
export type FieldValue =
  | { kind: "component"; component_id: string; size_id?: string | null }
  | { kind: "text"; value: string }
  | { kind: "choice"; option_id: string }
  | { kind: "file"; later: boolean; file?: FileRef | null }
  | {
      kind: "personalization";
      mode: "pool" | "custom" | "file";
      component_id?: string | null;
      text?: string | null;
      file?: FileRef | null;
    };

export type Selections = Record<string, FieldValue>;
export type ReadyKitSelections = Selections;

export type TagGroup = "style" | "audience" | "occasion" | "topic" | "color" | "marketing";
export const TAG_GROUPS: { id: TagGroup; label: string }[] = [
  { id: "style", label: "סגנון" },
  { id: "audience", label: "קהל יעד" },
  { id: "occasion", label: "אירוע / חג" },
  { id: "topic", label: "נושא" },
  { id: "color", label: "צבע" },
  { id: "marketing", label: "שיווק" },
];

export type DisplayType = "gallery" | "text" | "select" | "color_symbol";
export const DISPLAY_TYPES: { id: DisplayType; label: string }[] = [
  { id: "gallery", label: "גלריית תמונות" },
  { id: "text", label: "טקסט" },
  { id: "select", label: "רשימה" },
  { id: "color_symbol", label: "סמלי צבע" },
];

/** Public projection of a component (no cost, no private source file). */
export type PublicComponent = {
  id: string;
  type_id: string;
  name: string;
  description: string | null;
  image: ImageRef | null;
  price: number;
  text: string | null;
  tag_ids: string[];
  color_tag_id: string | null;
  sizes: { id: string; label: string; price: number | null; is_available: boolean }[];
  is_available: boolean;
  sort_order: number;
};

/** Internal (server-only) component data needed for base-color derivation and costing. */
export type InternalComponent = PublicComponent & {
  cost: number | null;
  base_color_ids: string[] | null;
  sizes: ComponentSize[];
};

export type PublicTag = { id: string; name: string; group: string; sort_order: number };
