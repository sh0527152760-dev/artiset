import Image from "next/image";
import Link from "next/link";

/** Public website (phase 3). Placeholder until the storefront is built. */
export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-8 text-center">
      <Image src="/brand/logo.svg" alt="ARTISET ארטיסט" width={360} height={116} priority />
      <p className="font-brand text-2xl text-brand-ink">האתר בבנייה</p>
      <Link href="/admin" className="text-sm text-neutral-500 underline">
        כניסת מנהלת
      </Link>
    </main>
  );
}
