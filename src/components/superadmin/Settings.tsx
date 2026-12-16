"use client";

import { useState, type FormEvent } from "react";
import { changeCredentials, errorMessage, isAuthError, type SuperAdminUser } from "@/lib/superadmin/api";
import { btnPrimary, inputCls, surface } from "@/components/ui/kit";
import type { Notify } from "./SuperAdminApp";

interface Props {
  user: SuperAdminUser;
  onUpdated: (u: SuperAdminUser) => void;
  onError: (e: unknown) => void;
  notify: Notify;
}

export default function Settings({ user, onUpdated, onError, notify }: Props) {
  const [current, setCurrent] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr("");

    if (!current) {
      setErr("Enter your current password.");
      return;
    }
    if (!name.trim() && !email.trim() && !pw) {
      setErr("Enter a new name, a new email or a new password.");
      return;
    }
    if (pw && pw.length < 10) {
      setErr("The new password needs at least 10 characters.");
      return;
    }
    if (pw !== pw2) {
      setErr("The two new passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const r = await changeCredentials({
        currentPassword: current,
        newName: name.trim() || undefined,
        newEmail: email.trim() || undefined,
        newPassword: pw || undefined,
      });
      onUpdated(r.user);
      setCurrent("");
      setName("");
      setEmail("");
      setPw("");
      setPw2("");
      notify("ok", "Credentials updated. You stay signed in.");
    } catch (ex) {
      if (isAuthError(ex)) onError(ex);
      else setErr(errorMessage(ex));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-5">
      <div className="border-b border-white/[0.07] pb-4">
        <h1 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">Settings</h1>
        <p className="mt-1 text-sm text-slate-400">Manage how you sign in to the Super Admin console.</p>
      </div>

      <div className={`${surface} p-6`}>
        <h2 className="text-base font-semibold text-white">Signed in as</h2>
        <p className="mt-0.5 text-xs text-slate-400">Active Super Admin profile details.</p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-400">Name</span>
            <input className={inputCls} value={user.fullName} disabled />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-400">Login email</span>
            <input className={inputCls} value={user.email} disabled />
          </label>
        </div>
      </div>

      <form className={`${surface} p-6`} onSubmit={submit}>
        <h2 className="text-base font-semibold text-white">Update credentials</h2>
        <p className="mt-0.5 text-xs text-slate-400">
          Leave a field empty to keep it unchanged. Your current password is always required.
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-300">New name</span>
            <input
              className={inputCls}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-300">New email</span>
            <input
              type="email"
              className={inputCls}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-300">New password</span>
            <input
              type="password"
              className={inputCls}
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              autoComplete="new-password"
            />
            <span className="mt-1 block text-[11px] text-slate-500">At least 10 characters.</span>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-300">Confirm new password</span>
            <input
              type="password"
              className={inputCls}
              value={pw2}
              onChange={(e) => setPw2(e.target.value)}
              autoComplete="new-password"
            />
          </label>
        </div>

        <div className="mt-4 border-t border-white/[0.07] pt-4">
          <label className="block max-w-sm">
            <span className="mb-1.5 block text-xs font-medium text-slate-300">Current password</span>
            <input
              type="password"
              className={inputCls}
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              autoComplete="current-password"
            />
          </label>
        </div>

        {err && (
          <p role="alert" className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
            {err}
          </p>
        )}

        <div className="mt-5 flex justify-end border-t border-white/[0.07] pt-4">
          <button type="submit" className={btnPrimary} disabled={busy}>
            {busy ? "Saving…" : "Save credentials"}
          </button>
        </div>
      </form>
    </div>
  );
}
