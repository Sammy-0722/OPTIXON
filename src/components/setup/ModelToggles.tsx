"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useModelAccess } from "./SetupGate";
import { Banner, Button } from "./ui";
import { errorMessage } from "@/lib/setup/api";
import { MODELS } from "@/lib/setup/types";
import type { ModelId } from "@/lib/setup/types";

/** Switch purchased models on or off, then save once.
 *  Hidden unless 2+ models are purchased, except with alwaysShow (the settings page). */
export default function ModelToggles({ alwaysShow = false }: { alwaysShow?: boolean }) {
  const { purchased, active, canToggle, setEnabled } = useModelAccess();
  const [draft, setDraft] = useState<ModelId[]>(active);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  // Follow the saved state (after a save, or if it changed elsewhere)
  useEffect(() => { setDraft(active); }, [active]);

  if (!canToggle && !alwaysShow) return null;

  const sameSet = (a: ModelId[], b: ModelId[]) => a.length === b.length && a.every((x) => b.includes(x));
  const dirty = !sameSet(draft, active);

  function toggle(id: ModelId) {
    const next = draft.includes(id) ? draft.filter((m) => m !== id) : [...draft, id];
    if (next.length === 0) return setError("Keep at least one model enabled.");
    setError("");
    setSaved(false);
    setDraft(next);
  }

  async function save() {
    if (busy || !dirty) return;
    setError("");
    setSaved(false);
    setBusy(true);
    try {
      await setEnabled(draft);
      setSaved(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="w-full rounded-2xl border border-[#1e2a45] bg-[#0d1528] p-6 shadow-lg shadow-black/30 lg:p-8">
      <h2 className="mb-2 text-2xl font-semibold tracking-tight text-white">Active models</h2>
      <p className="mb-6 text-lg text-slate-400">
        Turn a model off to hide its module and stop assigning it to cameras. Your plan and payment are not affected.
      </p>

      {!canToggle ? (
        <p className="text-lg text-slate-400">
          You have one model, so there is nothing to switch.{" "}
          <Link href="/purchases" className="text-blue-400 underline-offset-4 hover:underline">Buy more models</Link>
        </p>
      ) : (
        <>
          <div className="divide-y divide-[#1e2a45]">
            {MODELS.filter((m) => purchased.includes(m.id)).map((m) => {
              const on = draft.includes(m.id);
              const lastOn = on && draft.length === 1;
              return (
                <div key={m.id} className="flex items-center justify-between gap-4 py-5">
                  <div className="min-w-0">
                    <div className="text-xl font-semibold text-white">{m.name}</div>
                    <div className="mt-1 text-base text-slate-400">{lastOn ? "At least one model must stay on." : m.description}</div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    aria-label={`${on ? "Disable" : "Enable"} ${m.name}`}
                    disabled={busy || lastOn}
                    onClick={() => toggle(m.id)}
                    className={`relative h-8 w-14 shrink-0 rounded-full transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${on ? "bg-[#2563eb]" : "bg-[#1e2a45]"}`}
                  >
                    <span className={`absolute left-1 top-1 h-6 w-6 rounded-full bg-white transition-transform duration-200 ${on ? "translate-x-6" : ""}`} />
                  </button>
                </div>
              );
            })}
          </div>

          {error && <Banner tone="err">{error}</Banner>}
          {saved && !dirty && <Banner tone="ok">Model settings saved.</Banner>}

          <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-[#1e2a45] pt-5">
            <Button variant="ghost" disabled={!dirty || busy} onClick={() => { setDraft(active); setError(""); }}>Reset</Button>
            <Button variant="primary" disabled={!dirty || busy} onClick={save}>{busy ? "Saving…" : "Save changes"}</Button>
          </div>
        </>
      )}
    </section>
  );
}