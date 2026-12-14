'use client';

import { useState } from 'react';
import {
  errorMessage,
  isAuthError,
  updateCompanyAccess,
  type AccessUpdateBody,
  type CompanyItem,
  type ModelId,
} from '@/lib/superadmin/api';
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
} from '@/lib/superadmin/derive';
import type { Notify } from './SuperAdminApp';

interface Props {
  companies: CompanyItem[] | null;
  q: string;
  onChanged: () => Promise<void>;
  onError: (e: unknown) => void;
  notify: Notify;
}

interface Row {
  on: boolean;
  start: string;
  expiry: string;
}

/* ---------------------------------------------------- Configure access */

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

  // the expiry as first shown, so only changed or newly granted models send a date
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
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const patch = (id: ModelId, p: Partial<Row>) => setRows((r) => ({ ...r, [id]: { ...r[id], ...p } }));

  async function save() {
    setErr('');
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

    // The backend reads an empty "enabled" list as "all purchased models", so it cannot store "none on".
    if (enabled.length === 0 && company.purchase.models.length > 0) {
      setErr('Keep at least one model on. To stop the company completely, switch off activation instead.');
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
    <div className="ov" onClick={onClose}>
      <div className="mdl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <h3>Configure access · {companyName(company)}</h3>
        <div className="mu">Set when each model expires. The start date only helps you work out the expiry; the backend stores the expiry.</div>

        {MODELS.map((m) => {
          const r = rows[m.id];
          return (
            <div className="cf" key={m.id}>
              <label className="trow" style={{ color: 'var(--tx)', fontSize: 15 }}>
                <b>{m.name}</b>
                <input type="checkbox" className="sw" checked={r.on} onChange={(e) => patch(m.id, { on: e.target.checked })} />
              </label>
              <div className="z">
                <label>
                  Start
                  <input type="date" value={r.start} onChange={(e) => patch(m.id, { start: e.target.value })} />
                </label>
                <label>
                  Expiry
                  <input type="date" value={r.expiry} onChange={(e) => patch(m.id, { expiry: e.target.value })} />
                </label>
                <span>
                  {[3, 6, 12].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className="g"
                      onClick={() => patch(m.id, { expiry: addMonthsToDate(r.start || today, n) })}
                    >
                      +{n} mo
                    </button>
                  ))}
                </span>
              </div>
            </div>
          );
        })}

        <div className="cf">
          <label className="trow" style={{ color: 'var(--tx)', fontSize: 15 }}>
            <span>
              <b>Company activated</b>
              <div className="mu">Switches this company’s dashboard on or off.</div>
            </span>
            <input type="checkbox" className="sw" checked={activated} onChange={(e) => setActivated(e.target.checked)} />
          </label>
        </div>

        <p className="err">{err}</p>
        <div style={{ textAlign: 'right' }}>
          <button className="g" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button onClick={() => void save()} disabled={saving}>
            {saving ? 'Saving…' : 'Save access'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- page */

export default function Companies({ companies, q, onChanged, onError, notify }: Props) {
  const [sel, setSel] = useState<string | null>(null);
  const [cfg, setCfg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (!companies) return <div className="skel">Loading live data…</div>;

  const rows = companies.filter((c) => matchesQuery(c, q));
  const current = companies.find((c) => c.tenantId === sel) ?? rows[0] ?? null;
  const configuring = companies.find((c) => c.tenantId === cfg) ?? null;

  async function toggle(c: CompanyItem, m: ModelId, on: boolean) {
    const v = modelView(c, m);

    // Not bought, or expired: a switch cannot decide the dates, so open the form.
    if (on && (!v.purchased || v.expired)) {
      setCfg(c.tenantId);
      return;
    }

    const base = c.enabledModels.length ? c.enabledModels : c.purchase.models;
    const next = on ? Array.from(new Set([...base, m])) : base.filter((x) => x !== m);

    if (!on && next.length === 0) {
      notify('bd', 'Keep at least one model on. To stop a company completely, open Configure and switch off activation.');
      return;
    }

    setBusy(`${c.tenantId}:${m}`);
    try {
      await updateCompanyAccess(c.tenantId, { enabledModels: next });
      await onChanged();
      notify('ok', `${modelName(m)} switched ${on ? 'on' : 'off'} for ${companyName(c)}.`);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <h1>Companies</h1>
      <p className="sub">Switch a model on or off per company, and use Configure to set expiry dates. Select a row to see what that admin sees.</p>

      <div className="cols">
        <div className="cd">
          <div className="ch">
            <div>
              <h3>Company access</h3>
              <div className="mu">One switch per model, with its expiry date</div>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Company</th>
                {MODELS.map((m) => (
                  <th key={m.id}>{m.name}</th>
                ))}
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const s = companyStatus(c);
                return (
                  <tr key={c.tenantId} className={`clk ${current?.tenantId === c.tenantId ? 'sel' : ''}`} onClick={() => setSel(c.tenantId)}>
                    <td>
                      <i className="ava">{companyName(c).charAt(0).toUpperCase()}</i>
                      <span className="co">
                        <b>{companyName(c)}</b>
                        <small>{c.company.contactEmail || c.tenantId}</small>
                      </span>
                    </td>
                    {MODELS.map((m) => {
                      const v = modelView(c, m.id);
                      return (
                        <td key={m.id}>
                          <input
                            type="checkbox"
                            className="sw"
                            checked={v.enabled}
                            disabled={busy === `${c.tenantId}:${m.id}`}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => void toggle(c, m.id, e.target.checked)}
                            aria-label={`${m.name} for ${companyName(c)}`}
                          />
                          <span className="mu">{v.purchased ? (v.expiry ? `until ${fmtDate(v.expiry)}` : 'No expiry set') : 'Not bought'}</span>
                          {v.expired && <span className="t bd" style={{ marginLeft: 6 }}>expired</span>}
                        </td>
                      );
                    })}
                    <td>
                      <span className={`t ${s.tone}`}>{s.label}</span>
                    </td>
                    <td>
                      <button
                        className="g"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCfg(c.tenantId);
                        }}
                      >
                        Configure
                      </button>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={MODELS.length + 3} className="mu">
                    {companies.length === 0 ? 'No companies have registered yet.' : 'No company matches your search.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {current && (
          <div className="cd">
            <div className="ch">
              <div>
                <h3>{companyName(current)}</h3>
                <div className="mu">What this admin sees in their sidebar</div>
              </div>
            </div>
            <div className="cb">
              <div className="pvh" style={{ marginTop: 0 }}>OVERVIEW</div>
              <span className="pv on">Dashboard</span>
              <span className="pv">Cameras</span>
              <div className="pvh">MODULES</div>
              {MODELS.map((m) => {
                const v = modelView(current, m.id);
                if (!v.purchased || !v.enabled) return <span key={m.id} className="pv lk">🔒 {m.name} (locked)</span>;
                return (
                  <span key={m.id} className="pv">
                    {m.name} {v.expired && <span className="t bd">expired</span>}
                  </span>
                );
              })}
              <div className="pvh">CONFIGURATION</div>
              <span className="pv">Setup Wizard</span>
              <span className="pv">Settings</span>
              <p className="mu" style={{ marginTop: 16 }}>
                {current.registeredPeople} people, {current.camerasTotal} cameras ({current.camerasOnline} online),{' '}
                {current.activated ? 'dashboard live' : 'still in setup'}.
              </p>
            </div>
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
            notify('ok', `Access updated for ${companyName(configuring)}.`);
          }}
          onError={onError}
        />
      )}
    </>
  );
}