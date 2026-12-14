"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSetup } from "../SetupProvider";
import { Banner } from "../ui";
import { hasFace, stepInfo, missingSlugs, paidModels, visibleSteps } from "@/lib/setup/progress";
import { activateSetup, ApiError, errorMessage } from "@/lib/setup/api";
import { STEPS } from "@/lib/setup/types";
import type { StepSlug } from "@/lib/setup/types";
import { panel, primaryBtn, ghostBtn, smallBtn, badgeOk, badgeWarn } from "../stepStyles";

const labelOf = (slug: StepSlug) => STEPS.find((s) => s.slug === slug)?.label ?? slug;

export default function ActivateStep() {
const { setup, sync, refresh } = useSetup();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [serverMissing, setServerMissing] = useState<StepSlug[]>([]);

  // Make sure the checklist reflects what the backend holds right now.
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const pending = missingSlugs(setup, serverMissing);
  const ready = pending.length === 0;

  const items = visibleSteps(setup).filter((s) => s.slug !== "activate").map((s) => {
    const i = stepInfo(setup, s.slug);
    return { slug: s.slug, label: s.label, done: i.done, notNeeded: !i.done && !i.required };
  });

  async function activate() {
    if (setup.activated) return router.push("/dashboard");
    setError("");
    setServerMissing([]);
    setBusy(true);
    try {
  await sync(await activateSetup());
      router.push("/dashboard");
    } catch (e) {
      if (e instanceof ApiError && e.status === 400 && e.missing.length > 0) {
        setServerMissing(e.missing);
        setError("Some required steps are incomplete.");
        await refresh();
      } else {
        setError(errorMessage(e, "Could not activate the dashboard."));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className={panel}>
        <h2 className="text-base font-semibold tracking-tight text-white">
          {paidModels(setup).length} models · {setup.cameraCount} cameras{hasFace(setup) && ` · ${setup.peopleCount} people`}
        </h2>

        <div className="mt-4 divide-y divide-[#1e2a45] border-y border-[#1e2a45]">
          {items.map(({ slug, label, done, notNeeded }) => (
            <div key={slug} className="flex items-center justify-between gap-4 py-3">
              <span className="text-sm text-slate-200">{label}</span>
              <span className={done || notNeeded ? badgeOk : badgeWarn}>
                {done ? "Done" : notNeeded ? "Not needed" : "Pending"}
              </span>
            </div>
          ))}
        </div>

        {error && <div className="mt-4"><Banner tone="err">{error}</Banner></div>}

        {!setup.activated && pending.length > 0 && (
          <div className="mt-4">
            <Banner tone="err">Finish these steps before activating:</Banner>
            <div className="flex flex-wrap gap-3">
              {pending.map((slug) => (
                <button key={slug} type="button" className={smallBtn} onClick={() => router.push(`/setup/${slug}`)}>
                  {labelOf(slug)}
                </button>
              ))}
            </div>
          </div>
        )}

        {setup.activated && <div className="mt-4"><Banner tone="ok">Setup is complete. The dashboard is unlocked.</Banner></div>}
      </section>

      <div className="flex items-center justify-between">
        <button type="button" className={ghostBtn} onClick={() => router.push("/setup/alerts")}>Back</button>
        <button type="button" className={primaryBtn} disabled={busy || (!setup.activated && !ready)} onClick={activate}>
          {setup.activated ? "Go to dashboard" : busy ? "Activating…" : "Activate dashboard"}
        </button>
      </div>
    </div>
  );
}