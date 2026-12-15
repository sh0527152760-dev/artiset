"use client";

import { useCallback, useEffect, useState } from "react";
import { api, describeError } from "@/components/admin/api";
import { Button, ColorSymbol, ErrorBox, Loading, PageHeader, TextInput, useToast } from "@/components/admin/ui";
import { SUGGESTED_COLORS } from "@/lib/colors";
import { TAG_GROUPS, type PublicTag } from "@/lib/types";

export default function TagsPage() {
  const toast = useToast();
  const [tags, setTags] = useState<PublicTag[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setTags(await api<PublicTag[]>("/api/admin/tags"));
    } catch (e) {
      setError(describeError(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn();
      if (ok) toast(ok);
      await load();
    } catch (e) {
      toast(describeError(e), "error");
    }
  };

  const move = (group: string, id: string, dir: -1 | 1) => {
    const list = (tags ?? []).filter((t) => t.group === group);
    const i = list.findIndex((t) => t.id === id);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    run(() => api("/api/admin/tags/reorder", { method: "POST", json: { ids: list.map((t) => t.id) } }));
  };

  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!tags) return <Loading />;

  return (
    <div>
      <PageHeader title="תגיות" />
      <p className="mb-4 text-sm text-neutral-500">
        מאגר משותף לערכות ולרכיבים. קבוצת &quot;צבע&quot; היא הרשימה המרכזית של צבעים כלליים, ממנה בוחרים במאגרי צבעים. &quot;הכל&quot; בסינון
        אינו תגית.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        {TAG_GROUPS.map((g) => {
          const list = tags.filter((t) => t.group === g.id);
          const missing = g.id === "color" ? SUGGESTED_COLORS.filter((c) => !list.some((t) => t.name === c)) : [];
          return (
            <section key={g.id} className="rounded-lg border bg-white p-4">
              <h2 className="mb-3 font-semibold">{g.label}</h2>
              <ul className="mb-3 divide-y">
                {list.map((t, i) => (
                  <li key={t.id} className="flex items-center gap-2 py-1.5">
                    {g.id === "color" && <ColorSymbol name={t.name} size={16} />}
                    {editing?.id === t.id ? (
                      <form
                        className="flex flex-1 gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          run(() => api(`/api/admin/tags/${t.id}`, { method: "PATCH", json: { name: editing.name } }), "נשמר");
                          setEditing(null);
                        }}
                      >
                        <TextInput autoFocus value={editing.name} onChange={(e) => setEditing({ id: t.id, name: e.target.value })} />
                        <Button type="submit">שמירה</Button>
                        <Button variant="ghost" onClick={() => setEditing(null)}>
                          ביטול
                        </Button>
                      </form>
                    ) : (
                      <>
                        <span className="flex-1 text-sm">{t.name}</span>
                        <Button variant="ghost" aria-label="למעלה" disabled={i === 0} onClick={() => move(g.id, t.id, -1)}>
                          ↑
                        </Button>
                        <Button variant="ghost" aria-label="למטה" disabled={i === list.length - 1} onClick={() => move(g.id, t.id, 1)}>
                          ↓
                        </Button>
                        <Button variant="ghost" onClick={() => setEditing({ id: t.id, name: t.name })}>
                          עריכה
                        </Button>
                        <Button
                          variant="ghost"
                          className="text-red-600"
                          onClick={() => confirm(`למחוק את "${t.name}"?`) && run(() => api(`/api/admin/tags/${t.id}`, { method: "DELETE" }), "נמחק")}
                        >
                          מחיקה
                        </Button>
                      </>
                    )}
                  </li>
                ))}
                {!list.length && <li className="py-2 text-sm text-neutral-400">אין תגיות בקבוצה</li>}
              </ul>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = (drafts[g.id] ?? "").trim();
                  if (!name) return;
                  run(() => api("/api/admin/tags", { method: "POST", json: { name, group: g.id } }), "נוסף");
                  setDrafts({ ...drafts, [g.id]: "" });
                }}
              >
                <TextInput
                  placeholder={g.id === "color" ? "צבע כללי חדש" : "תגית חדשה"}
                  value={drafts[g.id] ?? ""}
                  onChange={(e) => setDrafts({ ...drafts, [g.id]: e.target.value })}
                  aria-label={`תגית חדשה ב${g.label}`}
                />
                <Button type="submit" variant="secondary">
                  הוספה
                </Button>
              </form>
              {missing.length > 0 && (
                <div className="mt-3 rounded-md bg-neutral-50 p-2 text-xs text-neutral-600">
                  רשימת הצבעים המוצעת באיפיון (לאישור): {missing.join(", ")}
                  <Button
                    variant="secondary"
                    className="mr-2 mt-1"
                    onClick={() =>
                      run(async () => {
                        for (const name of missing) await api("/api/admin/tags", { method: "POST", json: { name, group: "color" } });
                      }, "הצבעים נוספו")
                    }
                  >
                    הוספת כולם
                  </Button>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
