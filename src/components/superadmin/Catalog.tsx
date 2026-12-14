'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  errorMessage,
  getCatalog,
  updateCatalogItem,
  type CatalogItem,
  type CatalogModelId,
  type CatalogPatch,
  type CompanyItem,
} from '@/lib/superadmin/api';

type Notify = (tone: 'ok' | 'bd' | 'wa', msg: string) => void;

const MODELS: Record<CatalogModelId, { name: string; subtitle: string; features: string[] }> = {
  face: {
    name: 'Face Recognition',
    subtitle: 'Identify registered people on camera',
    features: ['People roster by employee ID', 'Live, photo and video analysis', 'Unknown face labelling'],
  },
  phone: {
    name: 'Phone Detection',
    subtitle: 'Spot phone use in monitored areas',
    features: ['Live, image and video detection', 'Timed phone-use alerts', 'Works alongside face results'],
  },
  traffic: {
    name: 'Traffic Management',
    subtitle: 'Monitor vehicles and road activity',
    features: ['Vehicle counting', 'Live traffic view', 'Per-camera calibration'],
  },
};

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

/** A missing date means no expiry. */
const isExpired = (date?: string | null) => !!date && new Date(date).getTime() <= Date.now();

function isUsing(c: CompanyItem, id: CatalogModelId) {
  const has = (list?: string[] | null) => !!list?.some((m) => m.toLowerCase() === id);
  if (!c.activated || !has(c.purchase.models) || !has(c.enabledModels)) return false;
  // A model's own expiry wins over the plan expiry.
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
  const [loadError, setLoadError] = useState('');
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
      notify('ok', success);
      return true;
    } catch (e) {
      notify('bd', errorMessage(e));
      return false;
    } finally {
      setBusy((b) => ({ ...b, [id]: false }));
    }
  }

  const term = q.trim().toLowerCase();
  const visible = (items ?? []).filter((item) => {
    const m = MODELS[item.modelId];
    return [m.name, m.subtitle, ...m.features].join(' ').toLowerCase().includes(term);
  });

  return (
    <section>
      <style>{CSS}</style>
      <h2>Model catalog</h2>
      <p className="sub">Set price, limits and availability for each model.</p>

      {loadError ? (
        <p role="alert">
          {loadError}{' '}
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              setLoadError('');
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </button>
        </p>
      ) : !items ? (
        <p className="mu">Loading catalog…</p>
      ) : visible.length === 0 ? (
        <p className="mu">No models match “{q}”.</p>
      ) : (
        <div className="cat-grid">
          {visible.map((item) => {
            const { name, subtitle, features } = MODELS[item.modelId];
            const rows = [
              ['Price', `₹${inr.format(item.priceMonthly)} / month`],
              ['Default period', `${item.defaultMonths} month${item.defaultMonths === 1 ? '' : 's'}`],
              ['Max cameras', String(item.maxCameras)],
              ['Companies using it', companies ? String(companies.filter((c) => isUsing(c, item.modelId)).length) : '…'],
            ];

            return (
              <article key={item.modelId} className="cat-card">
                <header className="cat-row">
                  <h3>{name}</h3>
                  <span className={`cat-badge ${item.availableToBuy ? 'yes' : 'no'}`}>
                    {item.availableToBuy ? 'Available' : 'Unavailable'}
                  </span>
                </header>
                <p className="cat-muted">{subtitle}</p>

                <dl>
                  {rows.map(([label, value]) => (
                    <div key={label} className="cat-row">
                      <dt className="cat-muted">{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>

                <ul>
                  {features.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>

                <label className="cat-row cat-foot">
                  Available to buy
                  <input
                    type="checkbox"
                    role="switch"
                    className="cat-switch"
                    checked={item.availableToBuy}
                    disabled={busy[item.modelId]}
                    onChange={(e) =>
                      void save(
                        item.modelId,
                        { availableToBuy: e.target.checked },
                        `${name} is ${e.target.checked ? 'now' : 'no longer'} available to buy.`,
                      )
                    }
                  />
                </label>

                <button
                  type="button"
                  className="cat-btn"
                  disabled={busy[item.modelId]}
                  onClick={() => setEditing(item)}
                >
                  Edit price and limits
                </button>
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
  const ref = useRef<HTMLDialogElement>(null);
  const [price, setPrice] = useState(String(item.priceMonthly));
  const [months, setMonths] = useState(String(item.defaultMonths));
  const [cameras, setCameras] = useState(String(item.maxCameras));

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  function submit(e: FormEvent) {
    e.preventDefault();
    onSave({ priceMonthly: Number(price), defaultMonths: Number(months), maxCameras: Number(cameras) });
  }

  return (
    <dialog
      ref={ref}
      className="cat-modal"
      aria-labelledby="cat-edit-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) onClose();
      }}
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <h3 id="cat-edit-title">Edit price and limits: {MODELS[item.modelId].name}</h3>
        <label>
          Price per month (₹)
          <input type="number" required min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
        <label>
          Default period (months)
          <input type="number" required min={1} max={60} value={months} onChange={(e) => setMonths(e.target.value)} />
        </label>
        <label>
          Max cameras
          <input type="number" required min={1} max={1000} value={cameras} onChange={(e) => setCameras(e.target.value)} />
        </label>
        <div className="cat-actions">
          <button type="button" className="cat-btn" disabled={saving} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="cat-btn primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </dialog>
  );
}

// Colours derive from the current text colour, so this works on light or dark themes.
const CSS = `
.cat-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
@media (max-width: 960px) { .cat-grid { grid-template-columns: 1fr; } }
.cat-card { display: flex; flex-direction: column; padding: 18px; border-radius: 12px;
  border: 1px solid color-mix(in srgb, currentColor 16%, transparent);
  background: color-mix(in srgb, currentColor 3%, transparent); }
.cat-card h3 { margin: 0; font-size: 16px; }
.cat-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.cat-muted { opacity: .65; margin: 4px 0; }
.cat-card dl { display: grid; gap: 8px; margin: 14px 0; }
.cat-card dd { margin: 0; font-weight: 600; }
.cat-card ul { margin: 0 0 16px; padding-left: 18px; line-height: 1.7; }
.cat-badge { padding: 2px 10px; border-radius: 99px; font-size: 12px; white-space: nowrap; }
.cat-badge.yes { color: #16a34a; background: #16a34a22; }
.cat-badge.no { color: #dc2626; background: #dc262622; }
.cat-foot { margin-top: auto; padding-top: 14px;
  border-top: 1px solid color-mix(in srgb, currentColor 16%, transparent); }
.cat-switch { appearance: none; width: 40px; height: 22px; margin: 0; flex: none; border-radius: 99px; cursor: pointer;
  background: radial-gradient(circle at 11px 11px, #fff 8px, transparent 9px) #94a3b8; }
.cat-switch:checked { background: radial-gradient(circle at 29px 11px, #fff 8px, transparent 9px) #2563eb; }
.cat-switch:disabled { opacity: .5; cursor: wait; }
.cat-btn { padding: 8px 14px; border-radius: 8px; cursor: pointer; font: inherit; color: inherit; background: transparent;
  border: 1px solid color-mix(in srgb, currentColor 25%, transparent); }
.cat-card > .cat-btn { margin-top: 14px; }
.cat-btn.primary { background: #2563eb; border-color: #2563eb; color: #fff; }
.cat-btn:disabled { opacity: .5; }
.cat-modal { width: min(380px, 92vw); padding: 20px; border-radius: 12px; background: Canvas; color: CanvasText;
  border: 1px solid color-mix(in srgb, currentColor 20%, transparent); }
.cat-modal::backdrop { background: rgb(0 0 0 / .6); }
.cat-modal form { display: grid; gap: 12px; }
.cat-modal h3 { margin: 0; font-size: 16px; }
.cat-modal label { display: grid; gap: 4px; }
.cat-modal input { padding: 8px 10px; border-radius: 8px; font: inherit; color: inherit; background: transparent;
  border: 1px solid color-mix(in srgb, currentColor 25%, transparent); }
.cat-actions { display: flex; justify-content: flex-end; gap: 8px; }
`;
