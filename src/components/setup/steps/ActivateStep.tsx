"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSetup } from "../SetupProvider";
import { Banner } from "../ui";
import { checklist } from "@/lib/setup/progress";
import { activateSetup, ApiError, errorMessage } from "@/lib/setup/api";
import { STEPS } from "@/lib/setup/types";
import type { StepSlug } from "@/lib/setup/types";
import { panel, primaryBtn, ghostBtn, badgeOk, badgeWarn } from "../stepStyles";

export default function ActivateStep() {
  const { state, sync } = useSetup();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState<StepSlug[]>([]);

  const items = checklist(state);
  const ready = items.length > 0 && (state.steps?.length ?? 0) > 0 && items.filter((i) => i.required).every((i) => i.done);

  // Counts come from the normalised GET /api/setup payload (purchase.models, cameraCount, peopleCount).
  const modelCount = state.purchase?.models?.length ?? 0;
  const cameraCount = state.cameraCount ?? 0;
  const peopleCount = state.peopleCount ?? 0;
  const label = (slug: StepSlug) => STEPS.find((s) => s.slug === slug)?.label ?? slug;

  async function activate() {
    setError("");
    setMissing([]);
    setBusy(true);
    try {
      await sync(await activateSetup());
      router.push("/dashboard");
    } catch (e) {
      if (e instanceof ApiError && e.status === 400 && e.missing.length > 0) {
        setMissing(e.missing);
        setError("Setup can't be activated yet. These required steps are incomplete:");
      } else {
        setError(errorMessage(e));
      }
      await sync(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className={panel}>
        <h2 className="text-2xl font-semibold tracking-tight text-white">
          {modelCount} models · {cameraCount} cameras · {peopleCount} people
        </h2>

        <div className="mt-7 divide-y divide-[#1e2a45] border-y border-[#1e2a45]">
          {items.map((i) => (
            <div key={i.slug} className="flex items-center justify-between gap-4 py-6">
              <span className="text-xl text-slate-200">{i.label}</span>
              <span className={i.done ? badgeOk : i.required ? badgeWarn : badgeOk}>
                {i.done ? "Done" : i.required ? "Pending" : "Not needed"}
              </span>
            </div>
          ))}
        </div>

        {error && (
          <div className="mt-6">
            <Banner tone="err">
              {error}
              {missing.length > 0 && (
                <span className="mt-3 flex flex-wrap gap-2">
                  {missing.map((slug) => (
                    <button key={slug} type="button" className="rounded-lg border border-red-500/40 px-3 py-1.5 text-sm font-medium text-red-200 transition-colors hover:bg-red-500/10" onClick={() => router.push(`/setup/${slug}`)}>
                      Go to {label(slug)}
                    </button>
                  ))}
                </span>
              )}
            </Banner>
          </div>
        )}
        {state.activated && <div className="mt-6"><Banner tone="ok">Setup is complete. The dashboard is unlocked.</Banner></div>}
      </section>

      <div className="flex items-center justify-between">
        <button type="button" className={ghostBtn} onClick={() => router.push("/setup/alerts")}>Back</button>
        <button type="button" className={primaryBtn} disabled={(!ready && !state.activated) || busy} onClick={state.activated ? () => router.push("/dashboard") : activate}>
          {state.activated ? "Go to dashboard" : busy ? "Activating…" : "Activate dashboard"}
        </button>
      </div>
    </div>
  );
}