/**
 * Fixed display mapping for general color names (§3.5). Colors are NOT stored in the DB;
 * a color without a mapping is shown by name only. Symbols are illustrative only.
 */
const MAP: Record<string, string> = {
  לבן: "#ffffff",
  שחור: "#1f1f1f",
  אפור: "#9a9a9a",
  חום: "#8b5a2b",
  שמנת: "#f3e9d2",
  אדום: "#d93a3a",
  כתום: "#f08a24",
  צהוב: "#f5d02f",
  ירוק: "#3aa655",
  כחול: "#2f6fd6",
  טורקיז: "#2bb5b0",
  סגול: "#8a4fc7",
  ורוד: "#f29bb8",
  זהב: "linear-gradient(135deg,#b8892d,#f3d77a 45%,#b8892d)",
  כסף: "linear-gradient(135deg,#9ea3a8,#f1f3f5 45%,#9ea3a8)",
  שקוף: "repeating-conic-gradient(#e5e5e5 0% 25%, #ffffff 0% 50%) 50% / 10px 10px",
  צבעוני: "conic-gradient(#d93a3a,#f5d02f,#3aa655,#2f6fd6,#8a4fc7,#d93a3a)",
};

export function colorSwatch(name: string): string | null {
  return MAP[name.trim()] ?? null;
}

/** Suggested central color list from the spec (examples awaiting approval). */
export const SUGGESTED_COLORS = Object.keys(MAP);
