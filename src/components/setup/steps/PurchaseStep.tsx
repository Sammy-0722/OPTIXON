"use client";
import { useState } from "react";
import { useSetup } from "../SetupProvider";
import { Badge, Banner, StepNav } from "../ui";
import InfoPanel from "../InfoPanel";
import { canProceed, nextStep, paidModels } from "@/lib/setup/progress";
import { errorMessage, payPurchase, savePurchase } from "@/lib/setup/api";
import { formatINR, MODELS, PLANS, planPrice, planSuffix } from "@/lib/setup/types";
import type { ModelId, Plan } from "@/lib/setup/types";
import { panel, primaryBtn, labelCls } from "../stepStyles";

export default function PurchaseStep() {
  const { setup, sync } = useSetup();
  const paid = paidModels(setup);
  const [selected, setSelected] = useState<ModelId[]>(() =>
    paid.length === 0 ? setup.purchase?.models ?? [] : []
  );
  const [plan, setPlan] = useState<Plan>(setup.purchase?.plan ?? "monthly");
  const [banner, setBanner] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const toggle = (id: ModelId) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const selectedDefs = MODELS.filter((m) => selected.includes(m.id));
  const subtotal = selectedDefs.reduce((sum, m) => sum + planPrice(m, plan), 0);

  async function pay() {
    setBanner("");
    setError("");
    if (selected.length === 0) return setError("Select at least one model.");
    setBusy(true);
    try {
      // Keep models that are already paid in the selection so saving never drops them.
      await savePurchase({ models: [...new Set([...paid, ...selected])], plan });
      await sync(await payPurchase());
      setBanner("Payment confirmed. Your models are now active.");
      setSelected([]);
    } catch (e) {
      // Unpaid or invalid: stay on this step and show why.
      setError(errorMessage(e, "Payment failed. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className={panel}>
        <div className="mb-4 max-w-sm">
          <span className={labelCls}>Billing</span>
          <div role="group" aria-label="Billing plan" className="grid h-10 grid-cols-2 rounded-xl border border-[#1e2a45] bg-[#0a1020] p-1">
            {PLANS.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={busy}
                onClick={() => setPlan(p.id)}
                className={`rounded-lg text-sm font-medium transition-colors duration-200 ${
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
            const active = paid.includes(m.id);
            const checked = selected.includes(m.id);

            return (
              <div
                key={m.id}
                className={`-mx-3 flex flex-wrap items-center justify-between gap-4 rounded-xl px-3 py-4 transition-colors duration-200 ${
                  checked ? "bg-[#2563eb]/[0.06]" : ""
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white">{m.name}</div>
                  <div className="mt-1.5 text-sm text-slate-400">{m.description}</div>
                </div>

                <div className="flex items-center gap-4">
                  <span className="text-sm font-medium text-slate-200">
                    {formatINR(planPrice(m, plan))}{planSuffix(plan)}
                  </span>
                  {active ? (
                    <Badge tone="ok">Active</Badge>
                  ) : (
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0 accent-[#2563eb]"
                      checked={checked}
                      disabled={busy}
                      onChange={() => toggle(m.id)}
                      aria-label={`Select ${m.name}`}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {error && <div className="mt-4"><Banner tone="err">{error}</Banner></div>}
        {banner && <div className="mt-4"><Banner tone="ok">{banner}</Banner></div>}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-[#1e2a45] pt-4">
          <div className="text-sm text-slate-300">
            {selected.length > 0 ? (
              <>
                <span className="font-semibold text-white">
                  {selected.length} model{selected.length > 1 ? "s" : ""}
                </span>{" "}
                · {formatINR(subtotal)}{planSuffix(plan)} + GST
              </>
            ) : (
              <span className="text-slate-500">No models selected</span>
            )}
          </div>

          <button type="button" className={primaryBtn} disabled={selected.length === 0 || busy} onClick={pay}>
            {busy ? "Processing…" : selected.length > 0 ? `Pay now · ${formatINR(subtotal)}${planSuffix(plan)}` : "Pay now"}
          </button>
        </div>
      </section>

      <InfoPanel
        title="Choosing models"
        items={[
          <><strong className="font-medium text-white">Active</strong> models are paid for and can be assigned to cameras.</>,
          <>Tick one or more models, choose <strong className="font-medium text-white">Monthly</strong> or <strong className="font-medium text-white">Yearly</strong> billing, then use Pay now. The final amount is confirmed when you pay.</>,
          <>If payment fails, the reason is shown here and your selection is kept so you can try again.</>,
          <>At least one paid model is required to continue to the next step.</>,
        ]}
      />

      <StepNav
        back="company"
        next={nextStep(setup, "purchase")}
        canContinue={canProceed(setup, "purchase")}
        hint="Purchase at least one model to continue."
      />
    </div>
  );
}