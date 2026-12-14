"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import {
  changeCredentials,
  errorMessage,
  isAuthError,
} from "../../lib/superadmin/api";
import type { ChangeCredentialsRequest } from "../../lib/superadmin/api";
import type { Session } from "../../lib/superadmin/session";
import {
  Card,
  ErrorBanner,
  Field,
  inputClass,
  primaryBtn,
  SuccessBanner,
} from "../ui";

const MIN_PASSWORD = 10;

export default function CredentialsView({
  session,
  onSessionUpdate,
  onAuthError,
}: {
  session: Session;
  onSessionUpdate: (s: Session) => void;
  onAuthError: () => void;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setSuccess("");

    const name = newName.trim();
    const email = newEmail.trim();

    if (!currentPassword) return setError("Enter your current password.");
    if (!name && !email && !newPassword)
      return setError("Enter a new name, email or password to change.");
    if (email && !/^\S+@\S+\.\S+$/.test(email))
      return setError("Enter a valid email address.");
    if (newPassword && newPassword.length < MIN_PASSWORD)
      return setError(`The new password must be at least ${MIN_PASSWORD} characters.`);
    if (newPassword && newPassword !== confirm)
      return setError("The new password and its confirmation do not match.");

    const body: ChangeCredentialsRequest = { currentPassword };
    if (name) body.newName = name;
    if (email) body.newEmail = email;
    if (newPassword) body.newPassword = newPassword;

    setBusy(true);
    setError("");
    try {
      const res = await changeCredentials(session.token, body);

      // keep the session going: use the fresh token if one came back
      onSessionUpdate({
        token: res.token ?? session.token,
        expiresAt: res.expiresAt ?? session.expiresAt,
        user: { ...session.user, ...res.user, role: "SuperAdmin" },
      });

      setCurrentPassword("");
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      setConfirm("");
      setSuccess("Your credentials were updated.");
    } catch (err) {
      // a wrong current password also answers 4xx; only a 401 on an expired session signs out
      if (isAuthError(err) && /expired|sign in/i.test(errorMessage(err))) {
        onAuthError();
        return;
      }
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-white">Credentials</h1>
        <p className="text-xs text-slate-500">
          Change your name, email or password. Leave a field empty to keep it as it is.
        </p>
      </div>

      <Card title="Current profile">
        <dl className="grid grid-cols-[110px_1fr] gap-y-2 text-sm">
          <dt className="text-slate-500">Name</dt>
          <dd className="text-slate-300">{session.user.fullName || "-"}</dd>
          <dt className="text-slate-500">Email</dt>
          <dd className="break-words text-slate-300">{session.user.email || "-"}</dd>
          <dt className="text-slate-500">Role</dt>
          <dd className="text-slate-300">{session.user.role}</dd>
        </dl>
      </Card>

      <Card title="Update credentials">
        <form onSubmit={submit} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          {success && <SuccessBanner message={success} />}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="New name" htmlFor="sa-new-name">
              <input
                id="sa-new-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                autoComplete="name"
                disabled={busy}
                className={inputClass}
              />
            </Field>
            <Field label="New email" htmlFor="sa-new-email">
              <input
                id="sa-new-email"
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                autoComplete="email"
                disabled={busy}
                className={inputClass}
              />
            </Field>
            <Field
              label="New password"
              htmlFor="sa-new-password"
              hint={`At least ${MIN_PASSWORD} characters.`}
            >
              <input
                id="sa-new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                disabled={busy}
                className={inputClass}
              />
            </Field>
            <Field label="Confirm new password" htmlFor="sa-confirm">
              <input
                id="sa-confirm"
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                disabled={busy}
                className={inputClass}
              />
            </Field>
          </div>

          <hr className="border-slate-800" />

          <Field
            label="Current password"
            htmlFor="sa-current"
            hint="Required to confirm any change."
          >
            <input
              id="sa-current"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              disabled={busy}
              className={inputClass}
            />
          </Field>

          <button type="submit" disabled={busy} className={primaryBtn}>
            {busy ? "Saving..." : "Update credentials"}
          </button>
        </form>
      </Card>
    </div>
  );
}