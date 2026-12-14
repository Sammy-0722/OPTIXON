"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { errorMessage, login } from "../lib/superadmin/api";
import type { Session } from "../lib/superadmin/session";
import { ErrorBanner, Field, inputClass, primaryBtn } from "./ui";

export default function LoginGate({
  onSignedIn,
}: {
  onSignedIn: (session: Session) => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;

    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const res = await login({ email: email.trim(), password });

      // Only a super admin may get past this gate; anything else is never stored.
      if (!res.token || res.user?.role !== "SuperAdmin") {
        setError("This account is not a super admin.");
        return;
      }

      onSignedIn({ token: res.token, expiresAt: res.expiresAt, user: res.user });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0b1220] p-4">
      <form
        onSubmit={submit}
        className="w-full max-w-sm space-y-4 rounded-xl border border-slate-800 bg-[#172338] p-6"
      >
        <div>
          <h1 className="text-xl font-semibold text-white">Super Admin</h1>
          <p className="mt-1 text-sm text-slate-400">
            Sign in to manage companies and access.
          </p>
        </div>

        {error && <ErrorBanner message={error} />}

        <Field label="Email" htmlFor="sa-email">
          <input
            id="sa-email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={busy}
            className={inputClass}
          />
        </Field>

        <Field label="Password" htmlFor="sa-password">
          <input
            id="sa-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={busy}
            className={inputClass}
          />
        </Field>

        <button type="submit" disabled={busy} className={`${primaryBtn} w-full`}>
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </main>
  );
}