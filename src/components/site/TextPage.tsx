import { notFound } from "next/navigation";
import { PageBand } from "./PageBand";

/** Admin-entered text pages. Empty content is not shown (no invented legal text). */
export function TextPage({ title, text }: { title: string; text: string }) {
  if (!text.trim()) notFound();
  return (
    <>
      <PageBand title={title} />
      <div className="mx-auto max-w-3xl px-4 py-10">
        <div className="frame-offset whitespace-pre-line bg-white p-8 text-lg leading-relaxed text-neutral-800">{text}</div>
      </div>
    </>
  );
}
