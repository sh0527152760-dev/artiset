import { notFound } from "next/navigation";

/** Admin-entered text pages. Empty content is not shown (no invented legal text). */
export function TextPage({ title, text }: { title: string; text: string }) {
  if (!text.trim()) notFound();
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-brand mb-6 text-4xl">{title}</h1>
      <div className="frame-thin whitespace-pre-line bg-white p-6 leading-relaxed text-neutral-800">{text}</div>
    </div>
  );
}
