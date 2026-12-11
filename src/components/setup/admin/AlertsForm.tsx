"use client";
import { useState } from "react";
import { useModelAccess } from "@/components/setup/SetupGate";
import { Banner, Button, Card, Field, checkCls, inputCls } from "@/components/setup/ui";
import { isEmail, parseEmails } from "@/lib/setup/progress";
import { errorMessage, saveAlerts } from "@/lib/setup/api";

/** Edit alert settings (PUT /api/setup/alerts) without re-running the wizard. */
export default function AlertsForm() {
  const { state, sync, isActive } = useModelAccess();
  const initial = state.alerts?.emails.length ? state.alerts.emails : state.company?.contactEmail ? [state.company.contactEmail] : [];
  const [emails, setEmails] = useState(initial.join(", "));
  const [seconds, setSeconds] = useState(String(state.alerts?.phoneAlertSeconds ?? 20));
  const [unknown, setUnknown] = useState(state.alerts?.notifyOnUnknownFaces ?? true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (busy) return;
    setSaved(false);
    const list = parseEmails(emails);
    if (list.length === 0) return setError("Enter at least one alert email address.");
    const bad = list.find((e) => !isEmail(e));
    if (bad) return setError(`"${bad}" is not a valid email address.`);

    let secs: number | undefined;
    if (seconds.trim() !== "") {
      secs = Number(seconds);
      if (!Number.isInteger(secs) || secs < 5 || secs > 600) {
        return setError("Phone alert delay must be a whole number of seconds between 5 and 600.");
      }
    }

    setError("");
    setBusy(true);
    try {
      await sync(await saveAlerts({ emails: list, phoneAlertSeconds: secs, notifyOnUnknownFaces: unknown }));
      setEmails(list.join(", "));
      setSaved(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const touch = () => { setSaved(false); setError(""); };

  return (
    <Card title="Alert settings">
      <Field label="Alert emails (separate several with commas)">
        <input
          type="text"
          inputMode="email"
          className={inputCls}
          value={emails}
          onChange={(e) => { setEmails(e.target.value); touch(); }}
          placeholder="security@acme.com, ops@acme.com"
          autoComplete="off"
          spellCheck={false}
        />
      </Field>

      {isActive("phone") && (
        <Field label="Phone alert delay (seconds, 5 to 600)">
          <input
            type="number"
            min={5}
            max={600}
            className={inputCls}
            value={seconds}
            onChange={(e) => { setSeconds(e.target.value); touch(); }}
          />
        </Field>
      )}

      {isActive("face") && (
        <label className="mb-5 flex cursor-pointer items-center gap-3 text-sm text-slate-200">
          <input
            type="checkbox"
            className={checkCls}
            checked={unknown}
            onChange={(e) => { setUnknown(e.target.checked); touch(); }}
          />
          Notify me about unknown faces
        </label>
      )}

      {error && <Banner tone="err">{error}</Banner>}
      {saved && <Banner tone="ok">Alert settings saved.</Banner>}

      <div className="mt-4 flex justify-end border-t border-slate-800/80 pt-5">
        <Button variant="primary" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save alert settings"}</Button>
      </div>
    </Card>
  );
}