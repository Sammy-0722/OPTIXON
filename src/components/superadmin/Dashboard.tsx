'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  getCatalog,
  getDetections,
  getHealth,
  type CatalogItem,
  type CompanyItem,
  type DetectionsResponse,
  type HealthResponse,
  type HealthStatus,
} from '@/lib/superadmin/api';
import {
  MODELS,
  buildCsv,
  companyIssues,
  companyName,
  companyStatus,
  downloadText,
  fmtDate,
  matchesQuery,
  modelView,
  rowHealth,
  scopeStats,
  stageLabel,
} from '@/lib/superadmin/derive';

interface Props {
  companies: CompanyItem[] | null;
  scope: string;
  setScope: (id: string) => void;
  q: string;
  email: string;
  onProfile: () => void;
  onError: (e: unknown) => void;
  onRefresh: () => Promise<void>;
}

type Days = 1 | 7 | 30;

const PERIODS: { label: string; days: Days }[] = [
  { label: 'Last 24 hours', days: 1 },
  { label: 'Last 7 days', days: 7 },
  { label: 'Last 30 days', days: 30 },
];

const HEALTH_TAG: Record<HealthStatus, { cls: string; text: string }> = {
  ok: { cls: 'ok', text: 'OK' },
  warn: { cls: 'wn', text: 'Degraded' },
  bad: { cls: 'bd', text: 'Down' },
  unknown: { cls: '', text: 'No data' },
};

function Tile({ icon, cls = '', title, value, sub }: { icon: string; cls?: string; title: string; value: ReactNode; sub: string }) {
  return (
    <div className="tl">
      <i className={`ic ${cls}`} aria-hidden="true">{icon}</i>
      {title}
      <b>{value}</b>
      <small>{sub}</small>
    </div>
  );
}

function Card({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="cd">
      <div className="ch">
        <div>
          <h3>{title}</h3>
          {sub && <div className="mu">{sub}</div>}
        </div>
      </div>
      {children}
    </div>
  );
}

/** Paid, switched-on, unexpired models priced at today's catalog price. Null if unknown. */
function monthlyRevenue(companies: CompanyItem[], catalog: CatalogItem[] | null) {
  if (!catalog) return null;
  let total = 0;
  for (const c of companies) {
    if (!c.purchase.paid) continue;
    for (const m of MODELS) {
      const v = modelView(c, m.id);
      if (!v.purchased || !v.enabled || v.expired) continue;
      const price = catalog.find((p) => p.modelId === (m.id as string))?.priceMonthly;
      if (price === undefined) return null;
      total += price;
    }
  }
  return total;
}

export default function Dashboard({ companies, scope, setScope, q, email, onProfile, onError, onRefresh }: Props) {
  const [days, setDays] = useState<Days>(1);
  const [det, setDet] = useState<DetectionsResponse | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[] | null>(null);
  const [checking, setChecking] = useState(false);

  const list = companies ?? [];
  const one = scope === 'all' ? null : (list.find((c) => c.tenantId === scope) ?? null);
  const scoped = one ? [one] : list;
  const stats = scopeStats(scoped);
  const revenue = monthlyRevenue(scoped, catalog);
  const companyId = one?.tenantId;
  const period = PERIODS.find((p) => p.days === days)!;
  const scopeName = one ? companyName(one) : 'All companies';

  useEffect(() => {
    let stale = false;
    setDet(null);
    getDetections(days, companyId)
      .then((d) => !stale && setDet(d))
      .catch((e) => !stale && onError(e));
    return () => {
      stale = true;
    };
  }, [days, companyId, onError]);

  useEffect(() => {
    getCatalog().then(setCatalog).catch(onError);
  }, [onError]);

  const runHealth = useCallback(async () => {
    setChecking(true);
    try {
      setHealth(await getHealth());
    } catch (e) {
      onError(e);
    } finally {
      setChecking(false);
    }
  }, [onError]);

  useEffect(() => {
    void runHealth();
  }, [runHealth]);

  const buckets = det?.buckets ?? [];
  const max = Math.max(1, ...buckets.map((b) => b.recognized + b.unknown));
  const labelEvery = buckets.length > 24 ? 5 : buckets.length > 8 ? 3 : 1;
  const bucketLabel = (iso: string) => {
    const d = new Date(iso);
    return det?.granularity === 'day'
      ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
      : `${d.getHours()}:00`;
  };

  function downloadCsv() {
    downloadText(
      `optixon-report-${scopeName.toLowerCase().replace(/\W+/g, '-')}-${new Date().toISOString().slice(0, 10)}.csv`,
      buildCsv({
        scopeName,
        periodLabel: period.label,
        granularity: det?.granularity ?? 'hour',
        companies: scoped,
        buckets,
        health: health?.services ?? [],
      }),
    );
  }

  /** Opens the mail app with a text summary. Nothing is sent by the server. */
  function emailReport() {
    const body = [
      `Scope: ${scopeName}`,
      `Companies live: ${stats.live} / ${stats.companies}`,
      `Active subscriptions: ${stats.subscriptions}`,
      `Cameras online: ${stats.camerasOnline} / ${stats.camerasTotal}`,
      `Detections (24h): ${stats.detections24h}`,
      `Open issues: ${stats.issues.length}`,
    ].join('\n');
    window.location.href = `mailto:${email}?subject=${encodeURIComponent('OPTIXON report')}&body=${encodeURIComponent(body)}`;
  }

  if (!companies) return <div className="skel">Loading live data…</div>;

  const rows = list.filter((c) => matchesQuery(c, q));

  return (
    <>
      <h1>Super Admin Overview</h1>
      <p className="sub">Control which AI models each company can use.</p>

      <div className="ntc noprint">
        🔔 Notifications currently appear in the bell. Check your contact details in{' '}
        <button type="button" className="lnk" onClick={onProfile}>Profile</button>.
      </div>

      <div className="cd noprint">
        <div className="cb tbx">
          <label>
            Company
            <select value={one?.tenantId ?? 'all'} onChange={(e) => setScope(e.target.value)}>
              <option value="all">All companies (combined)</option>
              {list.map((c) => (
                <option key={c.tenantId} value={c.tenantId}>{companyName(c)}</option>
              ))}
            </select>
          </label>
          <label>
            Period
            <select value={days} onChange={(e) => setDays(Number(e.target.value) as Days)}>
              {PERIODS.map((p) => (
                <option key={p.days} value={p.days}>{p.label}</option>
              ))}
            </select>
          </label>
          <div className="acts">
            <button
              type="button"
              className="g"
              disabled={checking}
              onClick={() => {
                void runHealth();
                void onRefresh();
              }}
            >
              {checking ? 'Checking…' : '⟳ Health check'}
            </button>
            <button type="button" className="g" onClick={downloadCsv}>Download CSV</button>
            <button type="button" className="g" onClick={() => window.print()}>Print / Save as PDF</button>
            <button type="button" onClick={emailReport}>Email report</button>
          </div>
        </div>
      </div>

      <p className="mu">
        Showing {one ? scopeName : 'all companies'} · {period.label} · generated {new Date().toLocaleString()}
      </p>

      <div className="tiles">
        <Tile icon="▣" title="Companies" value={`${stats.live} / ${stats.companies}`} sub="Live, of all registered" />
        <Tile icon="✓" cls="g" title="Active subscriptions" value={stats.subscriptions} sub="Models switched on" />
        <Tile icon="◔" cls="b" title="Cameras online" value={`${stats.camerasOnline} / ${stats.camerasTotal}`} sub={one ? 'This company' : 'All companies'} />
        <Tile icon="◎" title="Detections (24h)" value={stats.detections24h.toLocaleString('en-IN')} sub="Recognised and unknown faces" />
        <Tile icon="!" cls="a" title="Open issues" value={stats.issues.length} sub="Need attention" />
        <Tile
          icon="₹"
          cls="b"
          title="Monthly revenue"
          value={revenue === null ? '—' : `₹${revenue.toLocaleString('en-IN')}`}
          sub={revenue === null ? 'No data' : 'Active models at list price'}
        />
      </div>

      <div className="dg">
        <Card title={`Detections per ${det?.granularity ?? 'hour'}`} sub={`${period.label} · recognised vs unknown`}>
          <div className="cb">
            {!det ? (
              <div className="skel">Loading…</div>
            ) : buckets.length === 0 ? (
              <div className="skel">No data</div>
            ) : (
              <>
                <div className="bars">
                  {buckets.map((b, i) => (
                    <div key={b.start} title={`${bucketLabel(b.start)}: ${b.recognized} recognised, ${b.unknown} unknown`}>
                      <i style={{ height: `${(b.recognized / max) * 100}%`, background: 'var(--ac)' }} />
                      <i style={{ height: `${(b.unknown / max) * 100}%`, background: 'var(--wn)' }} />
                      {i % labelEvery === 0 ? bucketLabel(b.start) : '\u00A0'}
                    </div>
                  ))}
                </div>
                <span className="mu">
                  <span style={{ color: 'var(--ac)' }}>●</span> Recognised &nbsp;
                  <span style={{ color: 'var(--wn)' }}>●</span> Unknown
                </span>
              </>
            )}
          </div>
        </Card>

        <Card title="Service health" sub={health ? `Last check ${new Date(health.checkedAtUtc).toLocaleTimeString()}` : 'Checking…'}>
          {health?.services.map((s) => (
            <div className="rq" key={s.id}>
              <div className="fl">
                {s.name}
                <div className="mu">{s.detail}</div>
              </div>
              <span className={`t ${HEALTH_TAG[s.status].cls}`}>{HEALTH_TAG[s.status].text}</span>
              <span className="mu">{s.latencyMs !== null ? `${s.latencyMs} ms` : '—'}</span>
            </div>
          ))}
        </Card>
      </div>

      {one && (
        <Card title="Models" sub="Status and expiry for this company">
          <table>
            <thead>
              <tr><th>Model</th><th>Status</th><th>Expires</th></tr>
            </thead>
            <tbody>
              {MODELS.map((m) => {
                const v = modelView(one, m.id);
                if (!v.purchased) return null;
                return (
                  <tr key={m.id}>
                    <td><b>{m.name}</b></td>
                    <td>
                      <span className={`t ${v.expired ? 'bd' : v.enabled ? 'ok' : 'wn'}`}>
                        {v.expired ? 'Expired' : v.enabled ? 'Running' : 'Switched off'}
                      </span>
                    </td>
                    <td>{v.expiry ? fmtDate(v.expiry) : 'Not set'}</td>
                  </tr>
                );
              })}
              {one.purchase.models.length === 0 && (
                <tr><td colSpan={3} className="mu">No model has been bought yet.</td></tr>
              )}
            </tbody>
          </table>
        </Card>
      )}

      <Card title="Company monitoring" sub="Click a row to open that company’s own view.">
        <table>
          <thead>
            <tr><th>Company</th><th>Stage</th><th>Cameras</th><th>People</th><th>Detections</th><th>Health</th></tr>
          </thead>
          <tbody>
            {rows.map((c) => {
              const h = rowHealth(companyIssues(c));
              return (
                <tr key={c.tenantId} className={`clk ${one?.tenantId === c.tenantId ? 'sel' : ''}`} onClick={() => setScope(c.tenantId)}>
                  <td>
                    <b>{companyName(c)}</b>
                    <div className="mu">{companyStatus(c).label}</div>
                  </td>
                  <td>{stageLabel(c)}</td>
                  <td>{c.camerasOnline}/{c.camerasTotal}</td>
                  <td>{c.registeredPeople}</td>
                  <td>{(c.recognized24h + c.unknown24h).toLocaleString('en-IN')}</td>
                  <td><span className={`t ${h.tone}`}>{h.label}</span></td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="mu">
                  {list.length === 0 ? 'No companies have registered yet.' : 'No company matches your search.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </>
  );
}