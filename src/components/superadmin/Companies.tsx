"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Lock, SlidersHorizontal, Trash2, X } from "lucide-react";
import {
  ApiError,
  errorMessage,
  getSession,
  isAuthError,
  removeCompany,
  updateCompanyAccess,
  type AccessUpdateBody,
  type CompanyItem,
  type ModelId,
} from "@/lib/superadmin/api";
import {
  MODELS,
  addMonthsToDate,
  companyName,
  companyStatus,
  endOfDayUtcIso,
  fmtDate,
  matchesQuery,
  modelName,
  modelView,
  toDateInput,
} from "@/lib/superadmin/derive";
import {
  Badge,
  btnDanger,
  btnGhost,
  btnPrimary,
  inputCls,
  insetSurface,
  surface,
  tableShell,
  thCls,
  type BadgeTone,
} from "@/components/ui/kit";
import type { Notify } from "./SuperAdminApp";

interface Props {
  companies: CompanyItem[] | null;
  q: string;
  onChanged: () => Promise<void>;
  onRemoved: (tenantId: string) => void;
  onError: (e: unknown) => void;
  notify: Notify;
}

interface Row {
  on: boolean;
  start: string;
  expiry: string;
}

const TONE_MAP: Record<"" | "ok" | "wn" | "bd", BadgeTone> = {
  "": "slate",
  ok: "emerald",
  wn: "amber",
  bd: "rose",
};

function ConfigureModal({
  company,
  onClose,
  onSaved,
  onError,
}: {
  company: CompanyItem;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (e: unknown) => void;
}) {
  const today = toDateInput(new Date());

  const [initial] = useState<Record<ModelId, string>>(() => {
    const out = {} as Record<ModelId, string>;
    for (const m of MODELS) {
      const v = modelView(company, m.id);
      out[m.id] = v.purchased && v.expiry ? toDateInput(v.expiry) : addMonthsToDate(today, m.defaultMonths);
    }
    return out;
  });

  const [rows, setRows] = useState<Record<ModelId, Row>>(() => {
    const out = {} as Record<ModelId, Row>;
    for (const m of MODELS) {
      const v = modelView(company, m.id);
      out[m.id] = { on: v.purchased && v.enabled, start: today, expiry: initial[m.id] };
    }
    return out;
  });
  const [activated, setActivated] = useState(company.activated);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  const patch = (id: ModelId, p: Partial<Row>) => setRows((r) => ({ ...r, [id]: { ...r[id], ...p } }));

  async function save() {
    setErr("");
    const expiries: Record<string, string> = {};
    const enabled: string[] = [];

    for (const m of MODELS) {
      const r = rows[m.id];
      if (!r.on) continue;
      if (!r.start || !r.expiry || !(r.expiry > r.start)) {
        setErr(`${m.name}: pick an expiry date after the start date.`);
        return;
      }
      enabled.push(m.id);
      const v = modelView(company, m.id);
      if (!v.purchased || r.expiry !== initial[m.id]) expiries[m.id] = endOfDayUtcIso(r.expiry);
    }

    if (enabled.length === 0 && company.purchase.models.length > 0) {
      setErr("Keep at least one model on. To stop the company completely, switch off activation instead.");
      return;
    }

    const body: AccessUpdateBody = {};
    if (activated !== company.activated) body.activated = activated;
    if (enabled.length > 0) body.enabledModels = enabled;
    if (Object.keys(expiries).length > 0) body.modelExpiresAtUtc = expiries;

    if (Object.keys(body).length === 0) {
      onClose();
      return;
    }

    setSaving(true);
    try {
      await updateCompanyAccess(company.tenantId, body);
      await onSaved();
      onClose();
    } catch (e) {
      if (isAuthError(e)) onError(e);
      else setErr(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#11141f] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.07] pb-4">
          <div>
            <h3 className="text-lg font-semibold text-white">
              Configure access · {companyName(company)}
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Set model enablement and expiry dates. The start date helps calculate duration; the backend stores the expiry.
            </p>
          </div>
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

        <div className="divide-y divide-white/[0.06]">
          {MODELS.map((m) => {
            const r = rows[m.id];
            return (
              <div className="py-4" key={m.id}>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-semibold text-white">{m.name}</span>
                  <input
                    type="checkbox"
                    role="switch"
                    className="h-6 w-11 cursor-pointer appearance-none rounded-full bg-white/15 transition checked:bg-indigo-500"
                    checked={r.on}
                    onChange={(e) => patch(m.id, { on: e.target.checked })}
                    aria-label={`Enable ${m.name}`}
                  />
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                  <label className="block">
                    <span className="mb-1 block text-xs text-slate-400">Start</span>
                    <input
                      type="date"
                      className={inputCls}
                      value={r.start}
                      onChange={(e) => patch(m.id, { start: e.target.value })}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs text-slate-400">Expiry</span>
                    <input
                      type="date"
                      className={inputCls}
                      value={r.expiry}
                      onChange={(e) => patch(m.id, { expiry: e.target.value })}
                    />
                  </label>
                  <div className="flex gap-1.5">
                    {[3, 6, 12].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className="rounded-lg border border-white/[0.1] bg-[#090b11] px-2.5 py-2 font-mono text-xs text-cyan-300 hover:border-white/25"
                        onClick={() => patch(m.id, { expiry: addMonthsToDate(r.start || today, n) })}
                      >
                        +{n}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}

          <div className="flex items-center justify-between gap-4 py-4">
            <div>
              <p className="text-sm font-semibold text-white">Company activated</p>
              <p className="text-xs text-slate-400">Switches this organization&apos;s dashboard access on or off.</p>
            </div>
            <input
              type="checkbox"
              role="switch"
              className="h-6 w-11 cursor-pointer appearance-none rounded-full bg-white/15 transition checked:bg-emerald-500"
              checked={activated}
              onChange={(e) => setActivated(e.target.checked)}
              aria-label="Company activated"
            />
          </div>
        </div>

        {err && (
          <p className="mt-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
            {err}
          </p>
        )}

        <div className="mt-5 flex justify-end gap-3 border-t border-white/[0.07] pt-4">
          <button type="button" className={btnGhost} onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="button" className={btnPrimary} onClick={() => void save()} disabled={saving}>
            {saving ? "Saving…" : "Save access"}
          </button>
        </div>
      </div>
    </div>
  );
}

function RemoveCompanyModal({
  company,
  onClose,
  onSuccess,
  onError,
  notify,
}: {
  company: CompanyItem;
  onClose: () => void;
  onSuccess: () => void;
  onError: (e: unknown) => void;
  notify: Notify;
}) {
  const [removing, setRemoving] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !removing) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, removing]);

  async function confirmRemove() {
    const session = getSession();
    if (!session || session.user.role !== "SuperAdmin") {
      onClose();
      onError(new ApiError(403, "Only authorized Super Admin accounts can remove companies."));
      return;
    }

    setErr("");
    setRemoving(true);
    try {
      await removeCompany(company.tenantId);
      onSuccess();
    } catch (e) {
      if (isAuthError(e)) {
        onClose();
        onError(e);
      } else {
        const msg = errorMessage(e, "Failed to remove company.");
        setErr(msg);
        notify("bd", msg);
      }
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={() => {
        if (!removing) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-rose-500/25 bg-[#11141f] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="remove-company-title"
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.07] pb-4">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-rose-500/35 bg-rose-500/12 text-rose-300">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <div>
              <h3 id="remove-company-title" className="text-lg font-semibold text-white">
                Remove company
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Confirm organization removal and OPTIXON access revocation.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={removing}
            aria-label="Close"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/[0.1] bg-[#090b11] text-slate-300 hover:text-white disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className={`${insetSurface} mt-4 space-y-3 p-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">Company name</span>
            <span className="text-sm font-semibold text-white">{companyName(company)}</span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">Company ID</span>
            <code className="rounded-md border border-cyan-400/25 bg-cyan-400/10 px-2 py-0.5 font-mono text-xs text-cyan-300">
              {company.tenantId}
            </code>
          </div>
          {company.company.contactEmail && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">Contact</span>
              <span className="font-mono text-xs text-slate-300">{company.company.contactEmail}</span>
            </div>
          )}
        </div>

        <p className="mt-4 text-xs leading-relaxed text-slate-300">
          This soft-removes <span className="font-semibold text-white">{companyName(company)}</span> from the active
          Super Admin list, revokes logins and existing OPTIXON sessions, and stops active camera workers. Camera
          configurations, recordings, AI model settings, and historical records remain preserved.
        </p>

        {err && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300"
          >
            {err}
          </p>
        )}

        <div className="mt-5 flex flex-wrap justify-end gap-3 border-t border-white/[0.07] pt-4">
          <button type="button" className={btnGhost} onClick={onClose} disabled={removing}>
            Cancel
          </button>
          <button
            type="button"
            className={btnDanger}
            onClick={() => void confirmRemove()}
            disabled={removing}
          >
            <Trash2 className="h-4 w-4" />
            {removing ? "Removing…" : "Remove company"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Companies({ companies, q, onChanged, onRemoved, onError, notify }: Props) {
  const [sel, setSel] = useState<string | null>(null);
  const [cfg, setCfg] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<CompanyItem | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (!companies) {
    return <div className="py-16 text-center text-sm text-slate-400">Loading companies…</div>;
  }

  const isSuperAdmin = getSession()?.user.role === "SuperAdmin";
  const rows = companies.filter((c) => matchesQuery(c, q));
  const current = companies.find((c) => c.tenantId === sel) ?? rows[0] ?? null;
  const configuring = companies.find((c) => c.tenantId === cfg) ?? null;

  async function toggle(c: CompanyItem, m: ModelId, on: boolean) {
    const v = modelView(c, m);
    if (on && (!v.purchased || v.expired)) {
      setCfg(c.tenantId);
      return;
    }

    const base = c.enabledModels.length ? c.enabledModels : c.purchase.models;
    const next = on ? Array.from(new Set([...base, m])) : base.filter((x) => x !== m);

    if (!on && next.length === 0) {
      notify("bd", "Keep at least one model on. To stop a company completely, open Configure and switch off activation.");
      return;
    }

    setBusy(`${c.tenantId}:${m}`);
    try {
      await updateCompanyAccess(c.tenantId, { enabledModels: next });
      await onChanged();
      notify("ok", `${modelName(m)} switched ${on ? "on" : "off"} for ${companyName(c)}.`);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="border-b border-white/[0.07] pb-4">
        <h1 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">Companies</h1>
        <p className="mt-1 text-sm text-slate-400">
          Toggle AI modules per tenant and configure model expiry dates. Click a row to preview their sidebar.
        </p>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className={tableShell}>
          <div className="border-b border-white/[0.07] px-5 py-4">
            <h2 className="text-base font-semibold text-white">Company access</h2>
            <p className="mt-0.5 text-xs text-slate-400">One switch per model, with expiry status</p>
          </div>
          <table className="w-full min-w-[880px] text-left">
            <thead>
              <tr>
                <th className={thCls}>Company</th>
                {MODELS.map((m) => (
                  <th key={m.id} className={thCls}>{m.name}</th>
                ))}
                <th className={thCls}>Status</th>
                <th className={thCls} />
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {rows.map((c) => {
                const s = companyStatus(c);
                const selected = current?.tenantId === c.tenantId;
                return (
                  <tr
                    key={c.tenantId}
                    onClick={() => setSel(c.tenantId)}
                    className={`cursor-pointer transition ${
                      selected ? "bg-indigo-500/10" : "hover:bg-white/[0.025]"
                    }`}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-indigo-500/20 text-xs font-bold text-indigo-300">
                          {companyName(c).charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-white">{companyName(c)}</p>
                          <p className="truncate font-mono text-[11px] text-slate-500">
                            {c.company.contactEmail || c.tenantId}
                          </p>
                        </div>
                      </div>
                    </td>

                    {MODELS.map((m) => {
                      const v = modelView(c, m.id);
                      return (
                        <td key={m.id} className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              role="switch"
                              className="h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-white/15 transition checked:bg-indigo-500 disabled:opacity-50"
                              checked={v.enabled}
                              disabled={busy === `${c.tenantId}:${m.id}`}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => void toggle(c, m.id, e.target.checked)}
                              aria-label={`${m.name} for ${companyName(c)}`}
                            />
                            <div className="min-w-0">
                              <p className="font-mono text-[11px] text-slate-400">
                                {v.purchased ? (v.expiry ? fmtDate(v.expiry) : "No expiry") : "Not bought"}
                              </p>
                              {v.expired && <Badge tone="rose">expired</Badge>}
                            </div>
                          </div>
                        </td>
                      );
                    })}

                    <td className="px-4 py-3">
                      <Badge tone={TONE_MAP[s.tone]}>{s.label}</Badge>
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          className={btnGhost}
                          onClick={(e) => {
                            e.stopPropagation();
                            setCfg(c.tenantId);
                          }}
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                          Configure
                        </button>
                        {isSuperAdmin && (
                          <button
                            type="button"
                            className={`${btnDanger} px-3 py-2 text-xs`}
                            disabled={confirmRemove?.tenantId === c.tenantId}
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmRemove(c);
                            }}
                            aria-label={`Remove ${companyName(c)}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={MODELS.length + 3} className="px-4 py-8 text-center text-xs text-slate-500">
                    {companies.length === 0 ? "No companies have registered yet." : "No company matches your search."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {current && (
          <div className={`${surface} p-5 xl:sticky xl:top-20`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="truncate text-base font-semibold text-white">{companyName(current)}</h3>
                <p className="mt-0.5 font-mono text-[11px] text-slate-400">{current.tenantId}</p>
              </div>
              {isSuperAdmin && (
                <button
                  type="button"
                  className={`${btnDanger} shrink-0 px-2.5 py-1.5 text-xs`}
                  onClick={() => setConfirmRemove(current)}
                  aria-label={`Remove ${companyName(current)} from preview`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-400">Sidebar visibility preview</p>

            <div className="mt-4 space-y-1.5 rounded-xl border border-white/[0.07] bg-[#090b11] p-3 text-xs">
              <p className="px-2 pt-1 text-[10px] font-semibold tracking-wider text-slate-500">OVERVIEW</p>
              <span className="block rounded-lg bg-indigo-500/20 px-2.5 py-1.5 font-medium text-white">
                Dashboard
              </span>
              <span className="block rounded-lg px-2.5 py-1.5 text-slate-300">Cameras</span>

              <p className="px-2 pt-3 text-[10px] font-semibold tracking-wider text-slate-500">AI MODULES</p>
              {MODELS.map((m) => {
                const v = modelView(current, m.id);
                if (!v.purchased || !v.enabled) {
                  return (
                    <span key={m.id} className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-slate-600">
                      <Lock className="h-3 w-3" /> {m.name}
                    </span>
                  );
                }
                return (
                  <span key={m.id} className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-slate-200">
                    {m.name}
                    {v.expired && <Badge tone="rose">expired</Badge>}
                  </span>
                );
              })}

              <p className="px-2 pt-3 text-[10px] font-semibold tracking-wider text-slate-500">ADMINISTRATION</p>
              <span className="block rounded-lg px-2.5 py-1.5 text-slate-300">Purchases</span>
              <span className="block rounded-lg px-2.5 py-1.5 text-slate-300">Settings</span>
            </div>

            <p className="mt-3 font-mono text-[11px] text-slate-400">
              {current.registeredPeople} people · {current.camerasOnline}/{current.camerasTotal} cameras ·{" "}
              {current.activated ? "live" : "in setup"}
            </p>
          </div>
        )}
      </div>

      {configuring && (
        <ConfigureModal
          key={configuring.tenantId}
          company={configuring}
          onClose={() => setCfg(null)}
          onSaved={async () => {
            await onChanged();
            notify("ok", `Access updated for ${companyName(configuring)}.`);
          }}
          onError={onError}
        />
      )}

      {confirmRemove && (
        <RemoveCompanyModal
          key={confirmRemove.tenantId}
          company={confirmRemove}
          onClose={() => setConfirmRemove(null)}
          onSuccess={() => {
            const removed = confirmRemove;
            setConfirmRemove(null);
            if (sel === removed.tenantId) setSel(null);
            if (cfg === removed.tenantId) setCfg(null);
            onRemoved(removed.tenantId);
            notify("ok", `${companyName(removed)} (${removed.tenantId}) removed and access revoked.`);
            void onChanged();
          }}
          onError={onError}
          notify={notify}
        />
      )}
    </div>
  );
}
