"use client";

import { useState } from "react";
import { useSetup } from "../SetupProvider";
import { Badge, Banner, StepNav } from "../ui";
import InfoPanel from "../InfoPanel";
import { formatINR, MODELS, PLANS, planPrice, planSuffix } from "@/lib/setup/types";
import type { ModelId, Plan } from "@/lib/setup/types";
import { isStepDone } from "@/lib/setup/progress";
import { errorMessage, payPurchase, savePurchase } from "@/lib/setup/api";
import { panel, primaryBtn } from "../stepStyles";

export default function PurchaseStep() {
  const { state, sync } = useSetup();
  const paid = state.purchase?.paid ?? false;
  const [selected, setSelected] = useState<ModelId[]>(state.purchase?.models ?? []);
  const [plan, setPlan] = useState<Plan>(state.purchase?.plan ?? "monthly");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");

  const toggle = (id: ModelId) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const selectedDefs = MODELS.filter((m) => selected.includes(m.id));
  const subtotal = selectedDefs.reduce((sum, m) => sum + planPrice(m, plan), 0);
  const suffix = planSuffix(plan);

  async function pay() {
    if (selected.length === 0) return setError("Select at least one model.");
    setError("");
    setBanner("");
    setBusy(true);
    try {
      const saved = await savePurchase({ models: selected, plan });
      const paidState = await payPurchase();
      const next = await sync(paidState ?? saved);
      if (next?.purchase?.paid) setBanner("Payment confirmed. Your models are now active.");
      else setError("Payment has not been completed yet. Please try again.");
    } catch (e) {
      setError(errorMessage(e));
      await sync(null); // keep the UI honest about what the backend actually has
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className={panel}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-4">
          <span className="text-xl font-semibold text-white">Billing plan</span>
          <div role="group" aria-label="Billing plan" className="grid h-14 grid-cols-2 rounded-xl border border-[#1e2a45] bg-[#0a1020] p-1">
            {PLANS.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={paid || busy}
                onClick={() => setPlan(p.id)}
                className={`rounded-lg px-8 text-lg font-medium transition-colors duration-200 disabled:cursor-not-allowed ${
                  plan === p.id ? "bg-[#2563eb] text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[#1e2a45]">
          {MODELS.map((m) => {
            const checked = selected.includes(m.id);
            return (
              <div
                key={m.id}
                className={`-mx-3 flex flex-wrap items-center justify-between gap-4 rounded-xl px-3 py-7 transition-colors duration-200 ${
                  checked ? "bg-[#2563eb]/6" : ""
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xl font-semibold text-white">{m.name}</div>
                  <div className="mt-1.5 text-lg text-slate-400">{m.description}</div>
                </div>

                <div className="flex items-center gap-5">
                  <span className="text-xl font-medium text-slate-200">
                    {formatINR(planPrice(m, plan))}{suffix}
                  </span>
                  {paid && checked ? (
                    <Badge tone="ok">Active</Badge>
                  ) : (
                    <input
                      type="checkbox"
                      className="h-7 w-7 shrink-0 accent-[#2563eb]"
                      checked={checked}
                      disabled={paid || busy}
                      onChange={() => toggle(m.id)}
                      aria-label={`Select ${m.name}`}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {error && <div className="mt-6"><Banner tone="err">{error}</Banner></div>}
        {banner && <div className="mt-6"><Banner tone="ok">{banner}</Banner></div>}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#1e2a45] pt-6">
          <div className="text-xl text-slate-300">
            {selected.length > 0 ? (
              <>
                <span className="font-semibold text-white">
                  {selected.length} model{selected.length > 1 ? "s" : ""}
                </span>{" "}
                · {formatINR(subtotal)}{suffix} + GST
              </>
            ) : (
              <span className="text-slate-500">No models selected</span>
            )}
          </div>

          {paid ? (
            <Badge tone="ok">Paid</Badge>
          ) : (
            <button type="button" className={primaryBtn} disabled={selected.length === 0 || busy} onClick={pay}>
              {busy ? "Processing…" : selected.length > 0 ? `Pay now · ${formatINR(subtotal)}${suffix}` : "Pay now"}
            </button>
          )}
        </div>
      </section>

      <InfoPanel
        title="Choosing models"
        items={[
          <><strong className="font-medium text-white">Face Recognition</strong>, <strong className="font-medium text-white">Phone Detection</strong> and <strong className="font-medium text-white">Traffic Management</strong> can be bought together. Tick one or more, pick a monthly or yearly plan, then choose Pay now.</>,
          <>Your selection is saved first and then paid. If payment fails you stay on this step with the reason shown, and nothing is activated.</>,
          <>Prices shown here are for reference. GST is added at checkout.</>,
          <>Payment must be confirmed before you can continue to the Cameras step.</>,
        ]}
      />

      <StepNav
        back="company"
        next="cameras"
        canContinue={isStepDone(state, "purchase")}
        hint="Complete payment for at least one model to continue."
      />
    </div>
  );
}