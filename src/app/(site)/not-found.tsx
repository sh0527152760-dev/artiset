import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="font-brand mb-3 text-5xl"><span className="title-mark">העמוד לא נמצא</span></h1>
      <Link href="/" className="underline">
        לדף הבית
      </Link>
    </div>
  );
}
