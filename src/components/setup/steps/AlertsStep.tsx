"use client";
import { useState } from "react";
import { useSetup } from "../SetupProvider";
import { Banner, StepNav } from "../ui";
import InfoPanel from "../InfoPanel";
import { canProceed, isEmail } from "@/lib/setup/progress";
import { errorMessage, saveAlerts } from "@/lib/setup/api";
import { panel, labelCls, controlCls, checkRow, checkBox, primaryBtn, footerBar } from "../stepStyles";

export default function AlertsStep({ isWizard = true }: { isWizard?: boolean }) {
  const { setup, setSetup } = useSetup();
  const saved = setup.alerts;
  const [emails, setEmails] = useState(
    (saved?.emails.length ? saved.emails.join(", ") : setup.company?.contactEmail) ?? ""
  );
  const [seconds, setSeconds] = useState(String(saved?.phoneAlertSeconds ?? 20));
  const [unknown, setUnknown] = useState(saved?.notifyOnUnknownFaces ?? true);
  const [error, setError] = useState("");
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save() {
    setOk(false);
    const list = [...new Set(emails.split(/[,;\s]+/).map((e) => e.trim()).filter(Boolean))];
    if (list.length === 0) return setError("Add at least one alert email.");
    const bad = list.find((e) => !isEmail(e));
    if (bad) return setError(`"${bad}" is not a valid email address.`);
    const secs = Number(seconds);
    if (!Number.isInteger(secs) || secs < 1 || secs > 3600) return setError("Phone alert delay must be a whole number from 1 to 3600 seconds.");
    setError("");
    setBusy(true);
    try {
      setSetup(await saveAlerts({ emails: list, phoneAlertSeconds: secs, notifyOnUnknownFaces: unknown }));
      setOk(true);
    } catch (e) {
      setError(errorMessage(e, "Could not save alert settings."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className={panel}>
        <div className="space-y-8">
          <div>
            <label htmlFor="alert-email" className={labelCls}>Alert emails</label>
            <input
              id="alert-email"
              type="text"
              className={controlCls}
              value={emails}
              onChange={(e) => setEmails(e.target.value)}
              placeholder="security@acme.com, owner@acme.com"
              autoComplete="email"
            />
          </div>

          <div>
            <label htmlFor="alert-seconds" className={labelCls}>Phone alert delay (seconds)</label>
            <input
              id="alert-seconds"
              type="number"
              min={1}
              max={3600}
              step={1}
              className={controlCls}
              value={seconds}
              onChange={(e) => setSeconds(e.target.value)}
            />
          </div>

          <label htmlFor="alert-unknown" className={checkRow}>
            <input id="alert-unknown" type="checkbox" className={checkBox} checked={unknown} onChange={(e) => setUnknown(e.target.checked)} />
            <span>Notify me about unknown faces</span>
          </label>

          {error && <Banner tone="err">{error}</Banner>}
          {ok && <Banner tone="ok">Alert settings saved.</Banner>}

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
          <><strong className="font-medium text-white">Alert emails</strong> receive alert notifications. Separate several addresses with commas. It starts as your contact email.</>,
          <><strong className="font-medium text-white">Phone alert delay</strong> is how many seconds a phone must be in use before an alert is raised.</>,
          <><strong className="font-medium text-white">Unknown faces</strong> sends an alert when someone who is not registered is seen.</>,
          <>Choose Save alert settings to continue to the next step.</>,
        ]}
      />
{isWizard && (
      <StepNav back="people" next="activate" canContinue={canProceed(setup, "alerts")} hint="Save alert settings to continue." />
      )}
    </div>

  );
}