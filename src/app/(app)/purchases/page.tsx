"use client";
import { useState } from "react";
import AdminPage from "@/components/setup/admin/AdminPage";
import { useModelAccess } from "@/components/setup/SetupGate";
import { Badge, Banner, Button, Card, inputCls, mutedCls } from "@/components/setup/ui";
import { errorMessage, payPurchase, savePurchase } from "@/lib/setup/api";
import { expiryFor } from "@/lib/setup/progress";
import { formatDate, formatINR, MODELS, PLANS, planPrice, planSuffix } from "@/lib/setup/types";
import type { ModelId } from "@/lib/setup/types";

const NOTE_MAX = 500;

export default function PurchasesPage() {
  const { state, sync, active } = useModelAccess();
  const purchase = state.purchase; // always paid here: the gate sends unpaid accounts to the wizard
  const plan = purchase?.plan ?? "monthly";
  const owned = purchase?.models ?? [];
  const pending = purchase?.pendingModels ?? [];

  const [selected, setSelected] = useState<ModelId[]>(pending);
  const [note, setNote] = useState(purchase?.note ?? "");
  const [busy, setBusy] = useState<"save" | "pay" | null>(null);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");

  const available = MODELS.filter((m) => !owned.includes(m.id));
  const total = MODELS.filter((m) => selected.includes(m.id)).reduce((sum, m) => sum + planPrice(m, plan), 0);
  const suffix = planSuffix(plan);
  const planLabel = PLANS.find((p) => p.id === plan)?.label ?? plan;
  // Read the clock once, when the page opens, so rendering stays pure.
  const [now] = useState(() => Date.now());

  const toggle = (id: ModelId) => {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
    setBanner("");
    setError("");
  };

  async function submit(payNow: boolean) {
    if (busy) return;
    if (payNow && selected.length === 0) return setError("Select at least one extra model to pay for.");
    setError("");
    setBanner("");
    setBusy(payNow ? "pay" : "save");
    try {
      // Paid models are always sent back, so nothing that is active gets switched off
      const saved = await savePurchase({ models: [...owned, ...selected], plan, note: note.trim() });
      if (!payNow) {
        await sync(saved);
        setBanner(selected.length > 0 ? "Request saved. Pay when you're ready." : "Note saved.");
        return;
      }
      const next = await sync((await payPurchase()) ?? saved);
      if (next.purchase && next.purchase.pendingModels.length === 0) {
        setSelected([]);
        setBanner("Payment confirmed. Your new models are active.");
      } else {
        setError("Payment has not been completed yet. Please try again.");
      }
    } catch (e) {
      setError(errorMessage(e));
      await sync(null).catch(() => undefined); // show what the server really has
    } finally {
      setBusy(null);
    }
  }

  return (
    <AdminPage title="Purchases" subtitle="See your active models and plan dates, and add more models.">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card title={`Your models · ${planLabel} plan`}>
            {owned.length === 0 ? (
              <p className={mutedCls}>No models purchased yet.</p>
            ) : (
              <div className="divide-y divide-slate-800">
                {MODELS.filter((m) => owned.includes(m.id)).map((m) => {
                  const until = purchase ? expiryFor(purchase, m.id) : null;
                  const expired = until ? new Date(until).getTime() < now : false;
                  return (
                    <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="font-medium text-white">{m.name}</p>
                        <p className="text-sm text-slate-500">{m.description}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {!active.includes(m.id) && <Badge tone="muted">Switched off</Badge>}
                        {until ? (
                          <Badge tone={expired ? "err" : "ok"}>{expired ? "Expired" : "Active until"} {formatDate(until)}</Badge>
                        ) : (
                          <Badge tone="ok">Active</Badge>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card title="Add models">
            {available.length === 0 ? (
              <p className={mutedCls}>You already have every available model.</p>
            ) : (
              <div className="divide-y divide-slate-800">
                {available.map((m) => {
                  const checked = selected.includes(m.id);
                  return (
                    <label
                      key={m.id}
                      className={`-mx-2 flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-lg px-2 py-4 transition-colors ${checked ? "bg-blue-600/[0.06]" : ""}`}
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-white">{m.name}</p>
                        <p className="text-sm text-slate-500">{m.description}</p>
                      </div>
                      <div className="flex items-center gap-4">
                        {pending.includes(m.id) && <Badge tone="warn">Awaiting payment</Badge>}
                        <span className="font-medium text-slate-200">{formatINR(planPrice(m, plan))}{suffix}</span>
                        <input
                          type="checkbox"
                          className="h-5 w-5 shrink-0 cursor-pointer accent-blue-600"
                          checked={checked}
                          disabled={busy !== null}
                          onChange={() => toggle(m.id)}
                          aria-label={`Select ${m.name}`}
                        />
                      </div>
                    </label>
                  );
                })}
              </div>
            )}

            <label className="mt-6 block">
              <span className="mb-2 flex items-center justify-between text-sm font-medium text-slate-300">
                <span>Note for the super admin (optional)</span>
                <span className="text-xs text-slate-500">{note.length}/{NOTE_MAX}</span>
              </span>
              <textarea
                className={`${inputCls} min-h-[96px] resize-y`}
                maxLength={NOTE_MAX}
                value={note}
                onChange={(e) => { setNote(e.target.value); setBanner(""); }}
                placeholder="Anything we should know about this request, such as a start date or a question about pricing."
              />
            </label>

            {error && <Banner tone="err">{error}</Banner>}
            {banner && <Banner tone="ok">{banner}</Banner>}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800/80 pt-5">
              <div className="text-slate-300">
                {selected.length > 0 ? (
                  <>
                    <span className="font-semibold text-white">{selected.length} extra model{selected.length > 1 ? "s" : ""}</span>
                    {" "}· {formatINR(total)}{suffix} + GST
                  </>
                ) : (
                  <span className="text-slate-500">No extra models selected</span>
                )}
              </div>
              <div className="flex flex-wrap gap-3">
                <Button variant="ghost" disabled={busy !== null} onClick={() => submit(false)}>
                  {busy === "save" ? "Saving…" : "Save without paying"}
                </Button>
                <Button variant="primary" disabled={busy !== null || selected.length === 0} onClick={() => submit(true)}>
                  {busy === "pay" ? "Processing…" : selected.length > 0 ? `Pay now · ${formatINR(total)}${suffix}` : "Pay now"}
                </Button>
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Plan summary">
            <div className="divide-y divide-slate-800 text-sm">
              <div className="flex items-center justify-between py-3 first:pt-0">
                <span className="text-slate-300">Billing plan</span>
                <span className="font-medium text-white">{planLabel}</span>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-slate-300">Models owned</span>
                <span className="font-medium text-white">{owned.length}</span>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-slate-300">Last payment</span>
                <span className="font-medium text-white">{purchase?.paidAt ? formatDate(purchase.paidAt) : "--"}</span>
              </div>
              <div className="flex items-center justify-between py-3 last:pb-0">
                <span className="text-slate-300">Next expiry</span>
                <span className="font-medium text-white">{purchase?.expiresAt ? formatDate(purchase.expiresAt) : "--"}</span>
              </div>
            </div>
          </Card>

          <Card title="Good to know">
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-400">
              <li>Extra models use your current {planLabel.toLowerCase()} plan and start on the day you pay.</li>
              <li>Models you already own stay active while you add more.</li>
              <li>Saving without paying keeps your request and note until you pay.</li>
              <li>Prices shown are for reference. GST is added at checkout.</li>
            </ul>
          </Card>
        </div>
      </div>
    </AdminPage>
  );
}