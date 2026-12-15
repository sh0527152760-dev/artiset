"use client";

import Image from "next/image";
import { useState } from "react";
import { api, describeError } from "@/components/admin/api";
import { Button, ErrorBox, Field, TextInput } from "@/components/admin/ui";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form
        className="w-full max-w-sm space-y-4 rounded-lg border bg-white p-6 shadow-sm"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await api("/api/admin/login", { method: "POST", json: { email, password } });
            window.location.href = "/admin";
          } catch (err) {
            setError(describeError(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <Image src="/brand/logo-framed.png" alt="ARTISET" width={180} height={58} className="mx-auto" />
        <h1 className="text-center text-lg font-semibold">כניסת מנהלת</h1>
        {error && <ErrorBox>{error}</ErrorBox>}
        <Field label="אימייל">
          <TextInput type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" />
        </Field>
        <Field label="סיסמה">
          <TextInput type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" />
        </Field>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "מתחבר…" : "כניסה"}
        </Button>
      </form>
    </main>
  );
}
