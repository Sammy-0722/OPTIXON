'use client';

import { useState, type FormEvent } from 'react';
import { changeCredentials, errorMessage, isAuthError, type SuperAdminUser } from '@/lib/superadmin/api';
import type { Notify } from './SuperAdminApp';

interface Props {
  user: SuperAdminUser;
  onUpdated: (u: SuperAdminUser) => void;
  onError: (e: unknown) => void;
  notify: Notify;
}

export default function Settings({ user, onUpdated, onError, notify }: Props) {
  const [current, setCurrent] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr('');

    if (!current) {
      setErr('Enter your current password.');
      return;
    }
    if (!name.trim() && !email.trim() && !pw) {
      setErr('Enter a new name, a new email or a new password.');
      return;
    }
    if (pw && pw.length < 10) {
      setErr('The new password needs at least 10 characters.');
      return;
    }
    if (pw !== pw2) {
      setErr('The two new passwords do not match.');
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
      setCurrent('');
      setName('');
      setEmail('');
      setPw('');
      setPw2('');
      notify('ok', 'Credentials updated. You stay signed in.');
    } catch (ex) {
      if (isAuthError(ex)) onError(ex);
      else setErr(errorMessage(ex));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Settings</h1>
      <p className="sub">Change how you sign in to the Super Admin console.</p>

      <div className="cd">
        <div className="ch">
          <div>
            <h3>Signed in as</h3>
            <div className="mu">These details are what the sign-in screen checks.</div>
          </div>
        </div>
        <div className="cb g3">
          <label>
            Name
            <input value={user.fullName} disabled />
          </label>
          <label>
            Login email
            <input value={user.email} disabled />
          </label>
        </div>
      </div>

      <form className="cd" onSubmit={submit}>
        <div className="ch">
          <div>
            <h3>Credentials</h3>
            <div className="mu">Leave a field empty to keep it as it is. Your current password is always required.</div>
          </div>
        </div>
        <div className="cb g3">
          <label>
            New name
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </label>
          <label>
            New email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </label>
          <span />
          <label>
            New password
            <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
            <small>At least 10 characters.</small>
          </label>
          <label>
            Confirm new password
            <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
          </label>
          <label>
            Current password
            <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
          </label>
        </div>
        <div className="cb">
          <div className="err">{err}</div>
          <button type="submit" style={{ marginLeft: 0 }} disabled={busy}>
            {busy ? 'Saving…' : 'Save credentials'}
          </button>
        </div>
      </form>
    </>
  );
}