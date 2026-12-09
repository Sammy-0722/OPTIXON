"use client";
import { useState } from "react";
import { useSetup } from "../SetupProvider";
import { Banner, StepNav } from "../ui";
import InfoPanel from "../InfoPanel";
import { isEmail, isStepDone } from "@/lib/setup/progress";
import { errorMessage, saveAlerts } from "@/lib/setup/api";
import { panel, labelCls, controlCls, checkRow, checkBox, primaryBtn, footerBar } from "../stepStyles";

/** "a@x.com, b@y.com" (commas, semicolons, spaces or new lines) -> ["a@x.com", "b@y.com"], trimmed and de-duplicated. */
function parseEmails(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,;\s]+/)) {
    const e = part.trim();
    if (e && !seen.has(e.toLowerCase())) {
      seen.add(e.toLowerCase());
      out.push(e);
    }
  }
  return out;
}

export default function AlertsStep() {
  const { state, sync } = useSetup();
  const initialEmails =
    state.alerts?.emails.length ? state.alerts.emails : state.company?.contactEmail ? [state.company.contactEmail] : [];
  const [emails, setEmails] = useState(initialEmails.join(", "));
  const [seconds, setSeconds] = useState(String(state.alerts?.phoneAlertSeconds ?? 10));
  const [unknown, setUnknown] = useState(state.alerts?.notifyOnUnknownFaces ?? true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (busy) return;
    setSaved(false);

    // Only real, typed values are sent. The placeholder text is never part of the value.
    const list = parseEmails(emails);
    if (list.length === 0) return setError("Enter at least one alert email address.");
    const bad = list.find((e) => !isEmail(e));
    if (bad) return setError(`"${bad}" is not a valid email address.`);

    let secs: number | undefined;
    if (seconds.trim() !== "") {
      secs = Number(seconds);
      if (!Number.isInteger(secs) || secs < 1 || secs > 3600) {
        return setError("Phone alert delay must be a whole number of seconds between 1 and 3600.");
      }
    }

    setError("");
    setBusy(true);
    try {
      const next = await sync(
        await saveAlerts({ emails: list, phoneAlertSeconds: secs, notifyOnUnknownFaces: unknown })
      );
      setEmails(list.join(", ")); // show the cleaned, de-duplicated list that was saved
      if (next && !next.steps.find((s) => s.slug === "alerts")?.done) {
        setError("Saved, but the server doesn't mark alerts as complete yet. Check the values and try again.");
      } else {
        setSaved(true);
      }
    } catch (e) {
      setError(errorMessage(e)); // includes the backend's 400 message
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className={panel}>
        <div className="space-y-8">
          <div>
            <label htmlFor="alert-emails" className={labelCls}>Alert emails</label>
            <input
              id="alert-emails"
              type="text"
              inputMode="email"
              className={controlCls}
              value={emails}
              onChange={(e) => { setEmails(e.target.value); setSaved(false); setError(""); }}
              placeholder="security@acme.com, ops@acme.com"
              autoComplete="off"
              spellCheck={false}
            />
          </div>

          <div>
            <label htmlFor="alert-seconds" className={labelCls}>Phone alert delay (seconds)</label>
            <input
              id="alert-seconds"
              type="number"
              min={1}
              max={3600}
              className={controlCls}
              value={seconds}
              onChange={(e) => { setSeconds(e.target.value); setSaved(false); setError(""); }}
            />
          </div>

          <label htmlFor="alert-unknown" className={checkRow}>
            <input
              id="alert-unknown"
              type="checkbox"
              className={checkBox}
              checked={unknown}
              onChange={(e) => { setUnknown(e.target.checked); setSaved(false); }}
            />
            <span>Notify me about unknown faces</span>
          </label>

          {error && <Banner tone="err">{error}</Banner>}
          {saved && <Banner tone="ok">Alert settings saved.</Banner>}

          <div className={footerBar}>
            <button type="button" className={primaryBtn} onClick={save} disabled={busy}>
              {busy ? "Saving…" : "Save alert settings"}
            </button>
          </div>
        </div>
      </section>

      <InfoPanel
        title="How alerts are delivered"
        items={[
          <><strong className="font-medium text-white">Alert emails</strong> receive alert notifications. At least one is required. Separate several addresses with commas. It starts as your company contact email, and you can use a shared security inbox instead.</>,
          <><strong className="font-medium text-white">Phone alert delay</strong> is how many seconds a phone must be detected before an alert is raised. It applies to Phone Detection. Leave it empty to use the server default.</>,
          <><strong className="font-medium text-white">Notify me about unknown faces</strong> sends an alert when Face Recognition sees someone who is not registered.</>,
          <>Choose Save alert settings to continue to the next step.</>,
        ]}
      />

      <StepNav back="people" next="activate" canContinue={isStepDone(state, "alerts")} hint="Save alert settings to continue." />
    </div>
  );
}