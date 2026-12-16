"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  Building2,
  Camera,
  CheckCircle2,
  Download,
  IndianRupee,
  Mail,
  Printer,
  RefreshCw,
} from "lucide-react";
import {
  getCatalog,
  getDetections,
  getHealth,
  type CatalogItem,
  type CompanyItem,
  type DetectionsResponse,
  type HealthResponse,
  type HealthStatus,
} from "@/lib/superadmin/api";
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
} from "@/lib/superadmin/derive";
import {
  Badge,
  StatCard,
  btnGhost,
  btnPrimary,
  selectCls,
  surface,
  tableShell,
  thCls,
  type BadgeTone,
} from "@/components/ui/kit";
import { HourlyTelemetryChart } from "@/components/charts/TelemetryCharts";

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
  { label: "Last 24 hours", days: 1 },
  { label: "Last 7 days", days: 7 },
  { label: "Last 30 days", days: 30 },
];

const HEALTH_TAG: Record<HealthStatus, { tone: BadgeTone; text: string }> = {
  ok: { tone: "emerald", text: "OK" },
  warn: { tone: "amber", text: "Degraded" },
  bad: { tone: "rose", text: "Down" },
  unknown: { tone: "slate", text: "No data" },
};

const TONE_MAP: Record<"" | "ok" | "wn" | "bd", BadgeTone> = {
  "": "slate",
  ok: "emerald",
  wn: "amber",
  bd: "rose",
};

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

export default function Dashboard({
  companies,
  scope,
  setScope,
  q,
  email,
  onProfile,
  onError,
  onRefresh,
}: Props) {
  const [days, setDays] = useState<Days>(1);
  const [detState, setDetState] = useState<{ key: string; data: DetectionsResponse } | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[] | null>(null);
  const [checking, setChecking] = useState(false);

  const list = companies ?? [];
  const one = scope === "all" ? null : list.find((c) => c.tenantId === scope) ?? null;
  const scoped = one ? [one] : list;
  const stats = scopeStats(scoped);
  const revenue = monthlyRevenue(scoped, catalog);
  const companyId = one?.tenantId;
  const period = PERIODS.find((p) => p.days === days)!;
  const scopeName = one ? companyName(one) : "All companies";
  const scopeKey = `${days}:${companyId ?? "all"}`;
  const det = detState?.key === scopeKey ? detState.data : null;

  useEffect(() => {
    let stale = false;
    getDetections(days, companyId)
      .then((data) => !stale && setDetState({ key: scopeKey, data }))
      .catch((e) => !stale && onError(e));
    return () => {
      stale = true;
    };
  }, [days, companyId, scopeKey, onError]);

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
    void Promise.resolve().then(runHealth);
  }, [runHealth]);

  const buckets = det?.buckets ?? [];
  const labelEvery = buckets.length > 24 ? 5 : buckets.length > 8 ? 3 : 1;
  const bucketLabel = (iso: string) => {
    const d = new Date(iso);
    return det?.granularity === "day"
      ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })
      : `${d.getHours()}:00`;
  };

  function downloadCsv() {
    downloadText(
      `optixon-report-${scopeName.toLowerCase().replace(/\W+/g, "-")}-${new Date().toISOString().slice(0, 10)}.csv`,
      buildCsv({
        scopeName,
        periodLabel: period.label,
        granularity: det?.granularity ?? "hour",
        companies: scoped,
        buckets,
        health: health?.services ?? [],
      })
    );
  }

  function emailReport() {
    const body = [
      `Scope: ${scopeName}`,
      `Companies live: ${stats.live} / ${stats.companies}`,
      `Active subscriptions: ${stats.subscriptions}`,
      `Cameras online: ${stats.camerasOnline} / ${stats.camerasTotal}`,
      `Detections (24h): ${stats.detections24h}`,
      `Open issues: ${stats.issues.length}`,
    ].join("\n");
    window.location.href = `mailto:${email}?subject=${encodeURIComponent("OPTIXON report")}&body=${encodeURIComponent(body)}`;
  }

  if (!companies) {
    return (
      <div className="py-16 text-center text-sm text-slate-400">Loading live platform telemetry…</div>
    );
  }

  const rows = list.filter((c) => matchesQuery(c, q));

  return (
    <div className="space-y-5">
      <div className="border-b border-white/[0.07] pb-4">
        <h1 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
          Super Admin Overview
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Monitor tenant deployments, service latency, and model entitlements.
        </p>
      </div>

      <div className="sa-noprint flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
        <Bell className="h-4 w-4 shrink-0 text-amber-400" />
        <span>
          Notifications appear in the top-right bell. Verify your contact details in{" "}
          <button type="button" className="font-semibold underline underline-offset-4" onClick={onProfile}>
            Settings
          </button>
          .
        </span>
      </div>

      {/* Filters & exports */}
      <div className={`sa-noprint ${surface} p-4`}>
        <div className="flex flex-wrap items-end gap-4">
          <label className="min-w-[220px] flex-1">
            <span className="mb-1.5 block text-xs font-medium text-slate-400">Company scope</span>
            <select
              className={selectCls}
              value={one?.tenantId ?? "all"}
              onChange={(e) => setScope(e.target.value)}
            >
              <option value="all">All companies (combined)</option>
              {list.map((c) => (
                <option key={c.tenantId} value={c.tenantId}>
                  {companyName(c)}
                </option>
              ))}
            </select>
          </label>

          <label className="min-w-[180px]">
            <span className="mb-1.5 block text-xs font-medium text-slate-400">Period</span>
            <select
              className={selectCls}
              value={days}
              onChange={(e) => setDays(Number(e.target.value) as Days)}
            >
              {PERIODS.map((p) => (
                <option key={p.days} value={p.days}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={btnGhost}
              disabled={checking}
              onClick={() => {
                void runHealth();
                void onRefresh();
              }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} />
              {checking ? "Checking…" : "Health check"}
            </button>
            <button type="button" className={btnGhost} onClick={downloadCsv}>
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button type="button" className={btnGhost} onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </button>
            <button type="button" className={btnPrimary} onClick={emailReport}>
              <Mail className="h-3.5 w-3.5" />
              Email report
            </button>
          </div>
        </div>
      </div>

      <p className="font-mono text-[11px] text-slate-500">
        Scope: {one ? scopeName : "all companies"} · {period.label} · generated{" "}
        {new Date().toLocaleString()}
      </p>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          title="Companies"
          value={`${stats.live} / ${stats.companies}`}
          hint="Live of registered"
          icon={Building2}
          accent="indigo"
        />
        <StatCard
          title="Subscriptions"
          value={String(stats.subscriptions)}
          hint="Models active"
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          title="Cameras online"
          value={`${stats.camerasOnline} / ${stats.camerasTotal}`}
          hint={one ? "This company" : "All companies"}
          icon={Camera}
          accent="cyan"
        />
        <StatCard
          title="Detections (24h)"
          value={stats.detections24h.toLocaleString("en-IN")}
          hint="Recognised & unknown"
          icon={Activity}
          accent="indigo"
        />
        <StatCard
          title="Open issues"
          value={String(stats.issues.length)}
          hint="Needs attention"
          icon={AlertTriangle}
          accent={stats.issues.length > 0 ? "amber" : "emerald"}
        />
        <StatCard
          title="Monthly revenue"
          value={revenue === null ? "—" : `₹${revenue.toLocaleString("en-IN")}`}
          hint={revenue === null ? "No catalog data" : "Active at list price"}
          icon={IndianRupee}
          accent="cyan"
        />
      </div>

      {/* Chart + Service Health */}
      <div className="grid gap-5 xl:grid-cols-3">
        <div className={`${surface} p-5 xl:col-span-2`}>
          <div className="mb-4">
            <h2 className="text-base font-semibold text-white">
              Detections per {det?.granularity ?? "hour"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {period.label} · recognised vs unknown
            </p>
          </div>
          {!det ? (
            <div className="flex h-48 items-center justify-center text-xs text-slate-500">
              Loading detection buckets…
            </div>
          ) : (
            <HourlyTelemetryChart
              hours={buckets.map((b) => b.start)}
              labelEvery={labelEvery}
              formatHour={bucketLabel}
              series={[
                {
                  label: "Recognised",
                  color: "#6366f1",
                  dotClass: "bg-indigo-500",
                  values: buckets.map((b) => b.recognized),
                },
                {
                  label: "Unknown",
                  color: "#f59e0b",
                  dotClass: "bg-amber-400",
                  values: buckets.map((b) => b.unknown),
                },
              ]}
            />
          )}
        </div>

        <div className={`${surface} p-5`}>
          <h2 className="text-base font-semibold text-white">Service health</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            {health ? `Last check ${new Date(health.checkedAtUtc).toLocaleTimeString()}` : "Checking…"}
          </p>
          <div className="mt-4 divide-y divide-white/[0.06]">
            {health?.services.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-100">{s.name}</p>
                  <p className="truncate text-xs text-slate-500">{s.detail}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2.5">
                  <Badge tone={HEALTH_TAG[s.status].tone}>{HEALTH_TAG[s.status].text}</Badge>
                  <span className="w-14 text-right font-mono text-xs text-slate-400 tabular-nums">
                    {s.latencyMs !== null ? `${s.latencyMs} ms` : "—"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Selected Company Models */}
      {one && (
        <div className={tableShell}>
          <div className="border-b border-white/[0.07] px-5 py-4">
            <h2 className="text-base font-semibold text-white">Models · {companyName(one)}</h2>
            <p className="mt-0.5 text-xs text-slate-400">Status and expiry for this company</p>
          </div>
          <table className="w-full text-left">
            <thead>
              <tr>
                <th className={thCls}>Model</th>
                <th className={thCls}>Status</th>
                <th className={thCls}>Expires</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {MODELS.map((m) => {
                const v = modelView(one, m.id);
                if (!v.purchased) return null;
                return (
                  <tr key={m.id}>
                    <td className="px-4 py-3 text-sm font-semibold text-white">{m.name}</td>
                    <td className="px-4 py-3">
                      <Badge tone={v.expired ? "rose" : v.enabled ? "emerald" : "amber"}>
                        {v.expired ? "Expired" : v.enabled ? "Running" : "Switched off"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-300">
                      {v.expiry ? fmtDate(v.expiry) : "Not set"}
                    </td>
                  </tr>
                );
              })}
              {one.purchase.models.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-center text-xs text-slate-500">
                    No model has been bought yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Company Monitoring Table */}
      <div className={tableShell}>
        <div className="border-b border-white/[0.07] px-5 py-4">
          <h2 className="text-base font-semibold text-white">Company monitoring</h2>
          <p className="mt-0.5 text-xs text-slate-400">Click a row to scope telemetry to that company.</p>
        </div>
        <table className="w-full min-w-[680px] text-left">
          <thead>
            <tr>
              <th className={thCls}>Company</th>
              <th className={thCls}>Stage</th>
              <th className={thCls}>Cameras</th>
              <th className={thCls}>People</th>
              <th className={thCls}>Detections</th>
              <th className={thCls}>Health</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {rows.map((c) => {
              const h = rowHealth(companyIssues(c));
              const selected = one?.tenantId === c.tenantId;
              return (
                <tr
                  key={c.tenantId}
                  onClick={() => setScope(c.tenantId)}
                  className={`cursor-pointer transition ${
                    selected ? "bg-indigo-500/10" : "hover:bg-white/[0.025]"
                  }`}
                >
                  <td className="px-4 py-3">
                    <p className="text-sm font-semibold text-white">{companyName(c)}</p>
                    <p className="text-xs text-slate-400">{companyStatus(c).label}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-300">{stageLabel(c)}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-200 tabular-nums">
                    {c.camerasOnline}/{c.camerasTotal}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-200 tabular-nums">
                    {c.registeredPeople}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-cyan-300 tabular-nums">
                    {(c.recognized24h + c.unknown24h).toLocaleString("en-IN")}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={TONE_MAP[h.tone]}>{h.label}</Badge>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                  {list.length === 0 ? "No companies have registered yet." : "No company matches your search."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
