"use client";

import { useEffect, useState } from "react";
import { api, describeError, uploadImage } from "@/components/admin/api";
import { Button, ErrorBox, Field, Loading, PageHeader, TextInput, Thumb, Toggle, inputCls, useToast } from "@/components/admin/ui";
import type { SettingValue } from "@/lib/settings";

type Content = SettingValue<"content">;
type Pages = SettingValue<"pages">;
type Business = SettingValue<"business">;
type Quote = SettingValue<"quote">;
type Img = Content["hero"]["image"];

function ImageField({ value, onChange, label }: { value: Img; onChange: (v: Img) => void; label: string }) {
  const toast = useToast();
  return (
    <div className="flex items-center gap-3 text-sm">
      <Thumb image={value} alt={label} size={64} />
      <label>
        <span className="mb-1 block font-medium">{label}</span>
        <input
          type="file"
          accept="image/*"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              const r = await uploadImage(f, "content");
              onChange({ key: r.key, thumb_key: r.thumb_key, width: r.width, height: r.height });
            } catch (err) {
              toast(describeError(err), "error");
            }
          }}
        />
      </label>
      {value && (
        <Button variant="ghost" onClick={() => onChange(null)}>
          הסרה
        </Button>
      )}
    </div>
  );
}

function Section({ title, visible, onVisible, children }: { title: string; visible?: boolean; onVisible?: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border bg-white p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{title}</h2>
        {onVisible && <Toggle label="מוצג" checked={!!visible} onChange={onVisible} />}
      </div>
      {children}
    </section>
  );
}

/** §6.5 site content: business details, home page sections, text pages, quote settings. */
export default function ContentPage() {
  const toast = useToast();
  const [c, setC] = useState<Content | null>(null);
  const [p, setP] = useState<Pages | null>(null);
  const [b, setB] = useState<Business | null>(null);
  const [q, setQ] = useState<Quote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([
      api<Content>("/api/admin/settings/content"),
      api<Pages>("/api/admin/settings/pages"),
      api<Business>("/api/admin/settings/business"),
      api<Quote>("/api/admin/settings/quote"),
    ])
      .then(([a, bb, cc, d]) => {
        setC(a);
        setP(bb);
        setB(cc);
        setQ(d);
      })
      .catch((e) => setError(describeError(e)));
  }, []);

  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!c || !p || !b || !q) return <Loading />;

  const saveAll = async () => {
    setBusy(true);
    try {
      await api("/api/admin/settings/business", { method: "PUT", json: b });
      await api("/api/admin/settings/content", { method: "PUT", json: c });
      await api("/api/admin/settings/pages", { method: "PUT", json: { ...p, faq: p.faq.filter((f) => f.q.trim()) } });
      await api("/api/admin/settings/quote", { method: "PUT", json: q });
      toast("נשמר");
    } catch (e) {
      toast(describeError(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const sc = <K extends keyof Content>(k: K, v: Partial<Content[K]>) => setC({ ...c, [k]: { ...c[k], ...v } });

  return (
    <div className="space-y-5">
      <PageHeader title="תוכן האתר">
        <a href="/" target="_blank" className="rounded-md border px-3 py-1.5 text-sm">
          צפייה באתר
        </a>
        <Button onClick={saveAll} disabled={busy}>
          {busy ? "שומר…" : "שמירת הכול"}
        </Button>
      </PageHeader>
      <p className="text-sm text-neutral-500">אזור מוסתר או ריק לא יוצג באתר. עמודים משפטיים יוצגו רק לאחר שתזיני את הנוסח שלהם.</p>

      <Section title="פרטי העסק">
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="שם העסק">
            <TextInput value={b.name} onChange={(e) => setB({ ...b, name: e.target.value })} />
          </Field>
          <Field label="טלפון">
            <TextInput dir="ltr" value={b.phone} onChange={(e) => setB({ ...b, phone: e.target.value })} />
          </Field>
          <Field label="מייל">
            <TextInput dir="ltr" value={b.email} onChange={(e) => setB({ ...b, email: e.target.value })} />
          </Field>
          <Field label="WhatsApp">
            <TextInput dir="ltr" value={b.whatsapp} onChange={(e) => setB({ ...b, whatsapp: e.target.value })} />
          </Field>
          <Field label="כתובת">
            <TextInput value={b.address} onChange={(e) => setB({ ...b, address: e.target.value })} />
          </Field>
          <Field label="שעות פעילות">
            <TextInput value={b.hours} onChange={(e) => setB({ ...b, hours: e.target.value })} />
          </Field>
        </div>
      </Section>

      <Section title="הירו (פתיחה)" visible={c.hero.visible} onVisible={(v) => sc("hero", { visible: v })}>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="כותרת">
            <TextInput value={c.hero.title} onChange={(e) => sc("hero", { title: e.target.value })} />
          </Field>
          <Field label="טקסט כפתור">
            <TextInput value={c.hero.cta_label} onChange={(e) => sc("hero", { cta_label: e.target.value })} />
          </Field>
          <Field label="תת־כותרת">
            <textarea className={inputCls} rows={2} value={c.hero.subtitle} onChange={(e) => sc("hero", { subtitle: e.target.value })} />
          </Field>
          <Field label="קישור לסרטון (mp4)" hint="אם יש סרטון, הוא מוצג במקום התמונה">
            <TextInput dir="ltr" value={c.hero.video_url} onChange={(e) => sc("hero", { video_url: e.target.value })} />
          </Field>
        </div>
        <ImageField label="תמונת פתיחה" value={c.hero.image} onChange={(v) => sc("hero", { image: v })} />
      </Section>

      <Section title="סטריפ דוגמאות" visible={c.examples_strip.visible} onVisible={(v) => sc("examples_strip", { visible: v })}>
        <p className="text-xs text-neutral-500">מציג ערכות שסומנו &quot;הצגה בדף הבית&quot;, ואם אין, את הערכות המפורסמות.</p>
        <Field label="כותרת (אופציונלי)">
          <TextInput value={c.examples_strip.title} onChange={(e) => sc("examples_strip", { title: e.target.value })} />
        </Field>
      </Section>

      <Section title="שני הכפתורים הגדולים" visible={c.choice_buttons.visible} onVisible={(v) => sc("choice_buttons", { visible: v })}>
        <p className="text-xs text-neutral-500">ערכות מוכנות / הרכבה אישית</p>
      </Section>

      <Section title="על הרעיון" visible={c.idea.visible} onVisible={(v) => sc("idea", { visible: v })}>
        <Field label="כותרת">
          <TextInput value={c.idea.title} onChange={(e) => sc("idea", { title: e.target.value })} />
        </Field>
        <Field label="טקסט">
          <textarea className={inputCls} rows={4} value={c.idea.text} onChange={(e) => sc("idea", { text: e.target.value })} />
        </Field>
        <ImageField label="תמונה" value={c.idea.image} onChange={(v) => sc("idea", { image: v })} />
      </Section>

      <Section title="באנר מבצעים" visible={c.banner.visible} onVisible={(v) => sc("banner", { visible: v })}>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="טקסט">
            <TextInput value={c.banner.text} onChange={(e) => sc("banner", { text: e.target.value })} />
          </Field>
          <Field label="קישור (אופציונלי)" hint="למשל /catalog">
            <TextInput dir="ltr" value={c.banner.link} onChange={(e) => sc("banner", { link: e.target.value })} />
          </Field>
        </div>
      </Section>

      <Section title="קטלוג בדף הבית" visible={c.catalog.visible} onVisible={(v) => sc("catalog", { visible: v })}>
        <Field label="כותרת">
          <TextInput value={c.catalog.title} onChange={(e) => sc("catalog", { title: e.target.value })} />
        </Field>
      </Section>

      <Section title="איך זה עובד" visible={c.how_it_works.visible} onVisible={(v) => sc("how_it_works", { visible: v })}>
        <Field label="כותרת">
          <TextInput value={c.how_it_works.title} onChange={(e) => sc("how_it_works", { title: e.target.value })} />
        </Field>
        {c.how_it_works.steps.map((s, i) => (
          <div key={i} className="flex gap-2">
            <TextInput aria-label="כותרת שלב" value={s.title} onChange={(e) => sc("how_it_works", { steps: c.how_it_works.steps.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />
            <TextInput aria-label="טקסט שלב" value={s.text} onChange={(e) => sc("how_it_works", { steps: c.how_it_works.steps.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} />
            <Button variant="ghost" aria-label="הסרה" onClick={() => sc("how_it_works", { steps: c.how_it_works.steps.filter((_, j) => j !== i) })}>
              ✕
            </Button>
          </div>
        ))}
        <Button variant="secondary" onClick={() => sc("how_it_works", { steps: [...c.how_it_works.steps, { title: "", text: "" }] })}>
          + שלב
        </Button>
      </Section>

      <Section title="המלצות ותמונות מהשטח" visible={c.testimonials.visible} onVisible={(v) => sc("testimonials", { visible: v })}>
        <Field label="כותרת">
          <TextInput value={c.testimonials.title} onChange={(e) => sc("testimonials", { title: e.target.value })} />
        </Field>
        {c.testimonials.items.map((t, i) => {
          const upd = (v: Partial<(typeof c.testimonials.items)[number]>) =>
            sc("testimonials", { items: c.testimonials.items.map((x, j) => (j === i ? { ...x, ...v } : x)) });
          return (
            <div key={i} className="space-y-2 rounded border p-3">
              <textarea className={inputCls} rows={2} aria-label="המלצה" value={t.text} onChange={(e) => upd({ text: e.target.value })} />
              <div className="flex flex-wrap items-center gap-3">
                <TextInput className="max-w-60" placeholder="שם / מוסד" value={t.author} onChange={(e) => upd({ author: e.target.value })} />
                <ImageField label="תמונה" value={t.image} onChange={(v) => upd({ image: v })} />
                <Button variant="ghost" className="text-red-600" onClick={() => sc("testimonials", { items: c.testimonials.items.filter((_, j) => j !== i) })}>
                  הסרה
                </Button>
              </div>
            </div>
          );
        })}
        <Button variant="secondary" onClick={() => sc("testimonials", { items: [...c.testimonials.items, { text: "", author: "", image: null }] })}>
          + המלצה
        </Button>
      </Section>

      <Section title="עמודים">
        <Field label="אודות">
          <textarea className={inputCls} rows={5} value={p.about} onChange={(e) => setP({ ...p, about: e.target.value })} />
        </Field>
        <div>
          <p className="mb-1 text-sm font-medium">שאלות נפוצות</p>
          {p.faq.map((f, i) => (
            <div key={i} className="mb-2 grid gap-2 md:grid-cols-[1fr_2fr_auto]">
              <TextInput aria-label="שאלה" placeholder="שאלה" value={f.q} onChange={(e) => setP({ ...p, faq: p.faq.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) })} />
              <textarea className={inputCls} rows={2} aria-label="תשובה" placeholder="תשובה" value={f.a} onChange={(e) => setP({ ...p, faq: p.faq.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })} />
              <Button variant="ghost" aria-label="הסרה" onClick={() => setP({ ...p, faq: p.faq.filter((_, j) => j !== i) })}>
                ✕
              </Button>
            </div>
          ))}
          <Button variant="secondary" onClick={() => setP({ ...p, faq: [...p.faq, { q: "", a: "" }] })}>
            + שאלה
          </Button>
        </div>
        {(
          [
            ["terms", "תקנון"],
            ["privacy", "מדיניות פרטיות"],
            ["shipping_policy", "מדיניות משלוחים וביטולים"],
            ["accessibility", "הצהרת נגישות"],
          ] as const
        ).map(([k, label]) => (
          <Field key={k} label={label} hint="נוסח משפטי יש להזין לאחר בדיקה. עמוד ריק לא יוצג.">
            <textarea className={inputCls} rows={4} value={p[k]} onChange={(e) => setP({ ...p, [k]: e.target.value })} />
          </Field>
        ))}
      </Section>

      <Section title="הצעת מחיר">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="תוקף בימים (ריק = ללא תוקף)">
            <TextInput
              type="number"
              min={1}
              value={q.validity_days ?? ""}
              onChange={(e) => setQ({ ...q, validity_days: e.target.value ? Math.max(1, Math.floor(Number(e.target.value))) : null })}
            />
          </Field>
          <Field label="הסתייגויות נוספות">
            <textarea className={inputCls} rows={3} value={q.disclaimer} onChange={(e) => setQ({ ...q, disclaimer: e.target.value })} />
          </Field>
        </div>
      </Section>
      <div className="flex justify-end">
        <Button onClick={saveAll} disabled={busy}>
          {busy ? "שומר…" : "שמירת הכול"}
        </Button>
      </div>
    </div>
  );
}
