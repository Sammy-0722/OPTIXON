"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Check, SlidersHorizontal, X } from "lucide-react";
import {
  errorMessage,
  getCatalog,
  updateCatalogItem,
  type CatalogItem,
  type CatalogModelId,
  type CatalogPatch,
  type CompanyItem,
} from "@/lib/superadmin/api";
import { Badge, btnGhost, btnPrimary, inputCls, surface } from "@/components/ui/kit";

type Notify = (tone: "ok" | "bd" | "wa", msg: string) => void;

const MODELS: Record<CatalogModelId, { name: string; subtitle: string; features: string[] }> = {
  face: {
    name: "Face Recognition",
    subtitle: "Identify registered people on camera",
    features: ["People roster by employee ID", "Live, photo and video analysis", "Unknown face labelling"],
  },
  phone: {
    name: "Phone Detection",
    subtitle: "Spot phone use in monitored areas",
    features: ["Live, image and video detection", "Timed phone-use alerts", "Works alongside face results"],
  },
  traffic: {
    name: "Traffic Management",
    subtitle: "Monitor vehicles and road activity",
    features: ["Vehicle counting", "Live traffic view", "Per-camera calibration"],
  },
};

const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });

const isExpired = (date?: string | null) => !!date && new Date(date).getTime() <= Date.now();

function isUsing(c: CompanyItem, id: CatalogModelId) {
  const has = (list?: string[] | null) => !!list?.some((m) => m.toLowerCase() === id);
  if (!c.activated || !has(c.purchase.models) || !has(c.enabledModels)) return false;
  return !isExpired(c.purchase.modelExpiresAt?.[id] ?? c.purchase.expiresAt);
}

export default function Catalog({
  companies,
  q,
  notify,
}: {
  companies: CompanyItem[] | null;
  q: string;
  notify: Notify;
}) {
  const [items, setItems] = useState<CatalogItem[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<Partial<Record<CatalogModelId, boolean>>>({});
  const [editing, setEditing] = useState<CatalogItem | null>(null);

  useEffect(() => {
    let cancelled = false;
    getCatalog()
      .then((data) => !cancelled && setItems(data))
      .catch((e) => !cancelled && setLoadError(errorMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  async function save(id: CatalogModelId, patch: CatalogPatch, success: string) {
    setBusy((b) => ({ ...b, [id]: true }));
    try {
      const updated = await updateCatalogItem(id, patch);
      setItems((list) => list?.map((i) => (i.modelId === id ? updated : i)) ?? null);
      notify("ok", success);
      return true;
    } catch (e) {
      notify("bd", errorMessage(e));
      return false;
    } finally {
      setBusy((b) => ({ ...b, [id]: false }));
    }
  }

  const term = q.trim().toLowerCase();
  const visible = (items ?? []).filter((item) => {
    const m = MODELS[item.modelId];
    return [m.name, m.subtitle, ...m.features].join(" ").toLowerCase().includes(term);
  });

  return (
    <section className="space-y-5">
      <div className="border-b border-white/[0.07] pb-4">
        <h1 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">Model catalog</h1>
        <p className="mt-1 text-sm text-slate-400">Set pricing, default durations, camera limits, and availability.</p>
      </div>

      {loadError ? (
        <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
          {loadError}{" "}
          <button
            type="button"
            className="ml-2 font-semibold underline"
            onClick={() => {
              setLoadError("");
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </button>
        </div>
      ) : !items ? (
        <p className="py-12 text-center text-sm text-slate-400">Loading catalog…</p>
      ) : visible.length === 0 ? (
        <p className="py-12 text-center text-sm text-slate-400">No models match “{q}”.</p>
      ) : (
        <div className="grid gap-5 md:grid-cols-3">
          {visible.map((item) => {
            const { name, subtitle, features } = MODELS[item.modelId];
            const rows = [
              ["Price", `₹${inr.format(item.priceMonthly)} / month`],
              ["Default period", `${item.defaultMonths} month${item.defaultMonths === 1 ? "" : "s"}`],
              ["Max cameras", String(item.maxCameras)],
              ["Active tenants", companies ? String(companies.filter((c) => isUsing(c, item.modelId)).length) : "…"],
            ];

            return (
              <article key={item.modelId} className={`${surface} flex flex-col p-5`}>
                <header className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-white">{name}</h3>
                    <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>
                  </div>
                  <Badge tone={item.availableToBuy ? "emerald" : "rose"}>
                    {item.availableToBuy ? "Available" : "Unavailable"}
                  </Badge>
                </header>

                <dl className="mt-5 divide-y divide-white/[0.06] rounded-xl border border-white/[0.07] bg-[#090b11] px-3.5 text-xs">
                  {rows.map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between gap-3 py-2.5">
                      <dt className="text-slate-400">{label}</dt>
                      <dd className="font-mono font-semibold text-slate-100 tabular-nums">{value}</dd>
                    </div>
                  ))}
                </dl>

                <ul className="my-5 flex-1 space-y-2 text-xs text-slate-300">
                  {features.map((f) => (
                    <li key={f} className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                      {f}
                    </li>
                  ))}
                </ul>

                <div className="mt-auto space-y-3 border-t border-white/[0.07] pt-4">
                  <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-slate-300">
                    Available to buy
                    <input
                      type="checkbox"
                      role="switch"
                      className="h-5 w-9 cursor-pointer appearance-none rounded-full bg-white/15 transition checked:bg-indigo-500 disabled:opacity-50"
                      checked={item.availableToBuy}
                      disabled={busy[item.modelId]}
                      onChange={(e) =>
                        void save(
                          item.modelId,
                          { availableToBuy: e.target.checked },
                          `${name} is ${e.target.checked ? "now" : "no longer"} available to buy.`
                        )
                      }
                    />
                  </label>

                  <button
                    type="button"
                    className={`${btnGhost} w-full`}
                    disabled={busy[item.modelId]}
                    onClick={() => setEditing(item)}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Edit price and limits
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editing && (
        <EditModal
          item={editing}
          saving={!!busy[editing.modelId]}
          onClose={() => setEditing(null)}
          onSave={async (patch) => {
            const ok = await save(editing.modelId, patch, `${MODELS[editing.modelId].name} price and limits saved.`);
            if (ok) setEditing(null);
          }}
        />
      )}
    </section>
  );
}

function EditModal({
  item,
  saving,
  onClose,
  onSave,
}: {
  item: CatalogItem;
  saving: boolean;
  onClose: () => void;
  onSave: (patch: CatalogPatch) => void;
}) {
  const [price, setPrice] = useState(String(item.priceMonthly));
  const [months, setMonths] = useState(String(item.defaultMonths));
  const [cameras, setCameras] = useState(String(item.maxCameras));

  function submit(e: FormEvent) {
    e.preventDefault();
    onSave({ priceMonthly: Number(price), defaultMonths: Number(months), maxCameras: Number(cameras) });
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={() => !saving && onClose()}
    >
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#11141f] p-6 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cat-edit-title"
      >
        <div className="mb-5 flex items-center justify-between border-b border-white/[0.07] pb-3.5">
          <h3 id="cat-edit-title" className="text-base font-semibold text-white">
            Edit {MODELS[item.modelId].name}
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
            className="grid h-8 w-8 place-items-center rounded-lg border border-white/[0.1] bg-[#090b11] text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-300">Price per month (₹)</span>
            <input
              type="number"
              required
              min={0}
              step="0.01"
              className={inputCls}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-300">Default period (months)</span>
            <input
              type="number"
              required
              min={1}
              max={60}
              className={inputCls}
              value={months}
              onChange={(e) => setMonths(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-300">Max cameras</span>
            <input
              type="number"
              required
              min={1}
              max={1000}
              className={inputCls}
              value={cameras}
              onChange={(e) => setCameras(e.target.value)}
            />
          </label>
        </div>

        <div className="mt-6 flex justify-end gap-3 border-t border-white/[0.07] pt-4">
          <button type="button" className={btnGhost} disabled={saving} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={saving}>
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
