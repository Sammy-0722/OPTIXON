"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  DashboardSummary,
  getDashboardSummary,
  sightingImageUrl,
} from "../../../lib/faceApi";
import {
  DashboardOverview,
  ModelPlan,
  PhoneSummary,
  getDashboardOverview,
  phoneSnapshotUrl,
} from "../../../lib/dashboardApi";
import { useModelAccess } from "@/components/setup/SetupGate";
import ModelToggles from "@/components/setup/ModelToggles";
import { MODULE_ROUTES, modelName } from "@/lib/setup/types";
import type { ModelId } from "@/lib/setup/types";

// Same hrefs as the sidebar MODULES (one shared map)
const FACE_PATH = MODULE_ROUTES.face;
const PHONE_PATH = MODULE_ROUTES.phone;
const TRAFFIC_PATH = MODULE_ROUTES.traffic;
const CAMERAS_PATH = "/cameras";
const SETTINGS_PATH = "/settings"; // where "Model settings" goes: copy the href from your sidebar
const REFRESH_MS = 30_000;

type Tab = "all" | "face" | "phone" | "traffic";

const TABS: { key: Tab; label: string }[] = [
  { key: "all", label: "All summaries" },
  { key: "face", label: "Face Detection" },
  { key: "phone", label: "Phone Detection" },
  { key: "traffic", label: "Traffic Management" },
];

const TRAFFIC_STATE_LABEL: Record<string, string> = {
  idle: "Idle",
  starting: "Starting",
  running: "Running",
  reconnecting: "Reconnecting",
  stopping: "Stopping",
  error: "Error",
  unavailable: "Unavailable",
};

const fmt = (n: number) => n.toLocaleString();
const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const hourOf = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric" });
const dateOf = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

const card = "rounded-xl border border-slate-800 bg-[#111c30]";

const HEADINGS: Record<Tab, { title: string; subtitle: string }> = {
  all: {
    title: "Dashboard",
    subtitle: "Monitor every AI model, camera and plan in one place.",
  },
  face: {
    title: "Face Detection summary",
    subtitle: "Everything about this model in one place.",
  },
  phone: {
    title: "Phone Detection summary",
    subtitle: "Everything about this model in one place.",
  },
  traffic: {
    title: "Traffic Management summary",
    subtitle: "Everything about this model in one place.",
  },
};

// Whole days from today (UTC) until a yyyy-MM-dd date
const daysUntil = (isoDate: string) => {
  const target = Date.parse(`${isoDate}T00:00:00Z`);
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.max(0, Math.round((target - today) / 86_400_000));
};

type TrafficViewEvent = {
  id: string;
  kind: string;
  trackId: number;
  detail: string;
  when?: string;
};

type TrafficView = {
  vehicles: number;
  violations: number;
  speedEvents: number;
  laneEvents: number;
  evidence: number;
  hourly: { hour: string; vehicles: number; violations: number }[];
  events: TrafficViewEvent[];
};

// Realistic made-up traffic so the layout can be previewed with no live stream
function makeDemoTraffic(): TrafficView {
  const start = new Date();
  start.setMinutes(0, 0, 0);

  const hourly = Array.from({ length: 24 }, (_, i) => {
    const hour = new Date(start.getTime() - (23 - i) * 3_600_000);
    const h = hour.getHours();
    const rush = (h >= 7 && h <= 10) || (h >= 16 && h <= 19);
    const base = rush ? 45 : h >= 6 && h <= 22 ? 22 : 6;
    const vehicles = Math.round(base * (0.7 + Math.random() * 0.6));
    const violations = Math.round(vehicles * (0.04 + Math.random() * 0.08));
    return { hour: hour.toISOString(), vehicles, violations };
  });

  const vehicles = hourly.reduce((sum, p) => sum + p.vehicles, 0);
  const violations = hourly.reduce((sum, p) => sum + p.violations, 0);
  const speedEvents = Math.round(violations * 0.6);
  const laneEvents = violations - speedEvents;

  const events: TrafficViewEvent[] = Array.from({ length: 8 }, (_, i) => {
    const isSpeed = Math.random() < 0.6;
    const from = 1 + Math.floor(Math.random() * 3);
    const to = from === 3 ? 2 : from + 1;
    return {
      id: `DEMO-${String(i + 1).padStart(2, "0")}`,
      kind: isSpeed ? "speed" : "lane",
      trackId: 100 + Math.floor(Math.random() * 400),
      detail: isSpeed
        ? `${68 + Math.floor(Math.random() * 30)} km/h  ·  limit 60`
        : `Lane ${from} → ${to}`,
      when: `${i * 4 + 1} min ago`,
    };
  });

  return {
    vehicles,
    violations,
    speedEvents,
    laneEvents,
    evidence: Math.min(violations, 100),
    hourly,
    events,
  };
}

/* ---------- small building blocks ---------- */

function StatCard({
  label,
  value,
  note,
  small,
  valueFirst,
}: {
  label: string;
  value: string;
  note?: string;
  small?: boolean;
  valueFirst?: boolean;
}) {
  const valueClass = `truncate font-bold text-white ${
    small ? "text-[26px]" : "text-[36px]"
  }`;

  return (
    <div className={`${card} p-5`}>
      {valueFirst ? (
        <>
          <p className={valueClass}>{value}</p>
          <p className="mt-1.5 text-[18px] text-slate-400">{label}</p>
        </>
      ) : (
        <>
          <p className="text-[18px] text-slate-400">{label}</p>
          <p className={`mt-2 ${valueClass}`}>{value}</p>
        </>
      )}
      {note && <p className="mt-1.5 text-[15px] text-slate-500">{note}</p>}
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex-1 rounded-lg border border-slate-800 bg-[#0b1425] p-3.5">
      <p className="text-[26px] font-bold text-white">{value}</p>
      <p className="mt-1 text-[15px] text-slate-400">{label}</p>
    </div>
  );
}

function StatusPill({ status }: { status: ModelPlan["status"] }) {
  const styles = {
    running: "bg-emerald-500/10 text-emerald-400",
    needs_setup: "bg-amber-500/10 text-amber-400",
    stopped: "bg-red-500/10 text-red-400",
  }[status];
  const label = {
    running: "Running",
    needs_setup: "Needs setup",
    stopped: "Stopped",
  }[status];

  return (
    <span className={`rounded-full px-3.5 py-1 text-sm font-medium ${styles}`}>
      {label}
    </span>
  );
}

type Series = { label: string; bar: string; dot: string; values: number[] };

function HourlyChart({
  hours,
  series,
  mode = "stacked",
  labelEvery = 4,
  formatHour = hourOf,
}: {
  hours: string[];
  series: Series[];
  mode?: "stacked" | "grouped";
  labelEvery?: number;
  formatHour?: (iso: string) => string;
}) {
  const totals = hours.map((_, i) =>
    series.reduce((sum, s) => sum + (s.values[i] ?? 0), 0)
  );
  const peak =
    mode === "grouped"
      ? Math.max(1, ...series.flatMap((s) => s.values))
      : Math.max(1, ...totals);

  return (
    <div>
      <div className="flex h-52 items-end justify-between gap-1 border-b border-slate-800 px-2">
        {hours.map((h, i) => {
          const tip = series
            .map((s) => `${s.label}: ${s.values[i] ?? 0}`)
            .join(", ");

          if (mode === "grouped") {
            return (
              <div
                key={h}
                title={`${formatHour(h)} - ${tip}`}
                className="flex h-full flex-1 items-end justify-center gap-[2px]"
              >
                {series.map((s) => {
                  const v = s.values[i] ?? 0;
                  const pct = v > 0 ? Math.max(4, (v / peak) * 100) : 0;
                  return (
                    <div
                      key={s.label}
                      style={{ height: `${pct}%` }}
                      className={`w-full max-w-[10px] rounded-t-sm ${s.bar}`}
                    />
                  );
                })}
              </div>
            );
          }

          const height = totals[i] > 0 ? Math.max(4, (totals[i] / peak) * 100) : 0;
          return (
            <div
              key={h}
              title={`${formatHour(h)} - ${tip}`}
              className="flex h-full flex-1 items-end"
            >
              <div
                style={{ height: `${height}%` }}
                className="flex w-full flex-col overflow-hidden rounded-t-md"
              >
                {series.map((s) => (
                  <div
                    key={s.label}
                    style={{ flex: s.values[i] ?? 0 }}
                    className={s.bar}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-2.5 flex justify-between gap-1 px-2">
        {hours.map((h, i) => (
          <span
            key={h}
            className="flex-1 text-center text-[13px] text-slate-400"
          >
            {i % labelEvery === 0 ? formatHour(h) : ""}
          </span>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-5 text-sm text-slate-300">
        {series.map((s) => (
          <span key={s.label} className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-full ${s.dot}`} /> {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function ButtonRow({
  onFull,
  href,
  openLabel,
}: {
  onFull: () => void;
  href: string;
  openLabel: string;
}) {
  return (
    <div className="mt-5 flex flex-wrap gap-2.5">
      <button
        onClick={onFull}
        className="rounded-lg bg-blue-600 px-4 py-2.5 text-[15px] font-medium text-white hover:bg-blue-500"
      >
        Full summary
      </button>
      <Link
        href={href}
        className="rounded-lg border border-slate-700 px-4 py-2.5 text-[15px] text-slate-200 hover:bg-slate-800/60"
      >
        {openLabel}
      </Link>
    </div>
  );
}

/* ---------- page ---------- */

export default function DashboardPage() {
  const { isActive } = useModelAccess(); // models that are purchased AND enabled
  const faceOn = isActive("face");
  const phoneOn = isActive("phone");
  const trafficOn = isActive("traffic");

  const [faceData, setFaceData] = useState<DashboardSummary | null>(null);
  const [data, setData] = useState<DashboardOverview | null>(null);
  const [error, setError] = useState("");
  const [demo, setDemo] = useState<TrafficView | null>(null); // 'Simulate activity (demo)'
  const [tabState, setTab] = useState<Tab>("all");

  // Only tabs for active models. If the open tab's model gets switched off, fall back to "All summaries".
  const tabs = TABS.filter((t) => t.key === "all" || isActive(t.key as ModelId));
  const tab: Tab = tabs.some((t) => t.key === tabState) ? tabState : "all";

  useEffect(() => {
    let cancelled = false;

    // Face data comes with the overview. If the overview has no face data,
    // fall back to the old summary call. Either way, a failure shows its reason.
    const load = async () => {
      const problems: string[] = [];
      const why = (e: unknown) => (e instanceof Error ? e.message : String(e));

      let overview: DashboardOverview | null = null;
      try {
        overview = await getDashboardOverview();
      } catch (e) {
        problems.push(`Overview failed: ${why(e)}`);
      }

      let faceSummary: DashboardSummary | null = overview?.face ?? null;
      if (!faceSummary && faceOn) {
        try {
          faceSummary = await getDashboardSummary();
        } catch (e) {
          problems.push(`Face summary failed: ${overview?.faceError ?? why(e)}`);
        }
      }

      if (cancelled) return;
      if (overview) setData(overview);
      if (faceSummary) setFaceData(faceSummary);
      setError(problems.join("  |  "));
    };

    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [faceOn]);

  // Everything below is limited to active models, so a disabled model never shows up anywhere.
  const face: DashboardSummary | undefined = faceOn ? faceData ?? undefined : undefined;
  const phone: PhoneSummary | undefined = phoneOn ? data?.phone : undefined;
  const traffic = trafficOn ? data?.traffic : undefined;
  const activeNames = (["face", "phone", "traffic"] as ModelId[]).filter(isActive).map(modelName);
  const models = (data?.models ?? []).filter((m) => isActive(m.key as ModelId));
  const cameras = (data?.cameras ?? []).map((c) => ({
    ...c,
    models: c.models.filter((n) => activeNames.includes(n)),
  }));

  const recognized = face?.recognized24h ?? 0;
  const unknown = face?.unknown24h ?? 0;
  const faceTotal = recognized + unknown;
  const matchRate = faceTotal > 0 ? (recognized / faceTotal) * 100 : null;
  const phoneCount = phone?.detections24h ?? 0;

  const modelStatus = (key: string) =>
    models.find((m) => m.key === key)?.status ?? "needs_setup";

  const running = models.filter((m) => m.status === "running").length;
  const attention = models.length - running;
  const camerasOnline = cameras.filter((c) => c.online).length;
  const events24h = recognized + unknown + phoneCount + (traffic?.violations ?? 0);

  const donutBackground =
    matchRate !== null
      ? `conic-gradient(#3b82f6 0 ${matchRate}%, #fbbf24 ${matchRate}% 100%)`
      : "#1e293b";

  const faceHours = face?.hourly.map((h) => h.hour) ?? [];
  const phoneHours = phone?.hourly.map((h) => h.hour) ?? [];
  const chartHours = faceHours.length > 0 ? faceHours : phoneHours;

  const faceHourly = face?.hourly.map((h) => h.recognized + h.unknown) ?? [];
  const phoneHourly = phone?.hourly.map((h) => h.count) ?? [];
  const trafficStateLabel = traffic
    ? TRAFFIC_STATE_LABEL[traffic.state] ?? traffic.state
    : "--";

  // "Activity by model" chart: only the active models get a series
  const activitySeries: Series[] = [
    ...(faceOn
      ? [{ label: "Face Recognition", bar: "bg-blue-500/80", dot: "bg-blue-500", values: faceHourly }]
      : []),
    ...(phoneOn
      ? [{ label: "Phone Detection", bar: "bg-emerald-400/80", dot: "bg-emerald-400", values: phoneHourly }]
      : []),
  ];

  // Traffic tab: live numbers, or demo numbers after "Simulate activity (demo)"
  const trafficCameras = cameras.filter((c) => c.models.includes("Traffic Management"));
  const trafficPlan = models.find((m) => m.key === "traffic");
  const liveTraffic: TrafficView | null = traffic
    ? {
        vehicles: traffic.vehiclesLogged,
        violations: traffic.violations,
        speedEvents: traffic.speedEvents,
        laneEvents: traffic.laneEvents,
        evidence: traffic.evidenceCount,
        hourly: traffic.hourly,
        events: traffic.recentEvents.map((e) => ({
          id: e.id,
          kind: e.kind,
          trackId: e.trackId,
          detail: e.detail,
        })),
      }
    : null;
  const tv = demo ?? liveTraffic;
  const violationRate =
    tv && tv.vehicles > 0 ? Math.min(100, (tv.violations / tv.vehicles) * 100) : null;

  const recentAll = [
    ...(face?.recent ?? []).map((a) => ({
      key: `face-${a.id}`,
      model: "Face Recognition",
      dot: "bg-blue-500",
      title: a.employeeId === "UNKNOWN" ? "Unknown person" : a.name,
      detail: `${a.source} · ${(a.similarity * 100).toFixed(1)}%`,
      image: sightingImageUrl(a.id),
      at: a.seenAt,
    })),
    ...(phone?.recent ?? []).map((s) => ({
      key: `phone-${s.fileName}`,
      model: "Phone Detection",
      dot: "bg-emerald-400",
      title: "Phone detected",
      detail: "Snapshot saved",
      image: phoneSnapshotUrl(s.fileName),
      at: s.capturedAt,
    })),
  ]
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 10);

  return (
    <div className="min-h-screen bg-[#0b1425] p-6 lg:p-8">
      {/* Heading */}
      <div className="mb-6">
        <h1 className="text-[44px] font-bold text-white">{HEADINGS[tab].title}</h1>
        <p className="mt-1.5 text-[21px] text-slate-400">{HEADINGS[tab].subtitle}</p>
      </div>

      {/* Tabs */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-800 bg-[#0e182b] p-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`rounded-lg px-4 py-2 text-[15px] transition ${
                tab === t.key
                  ? "bg-blue-600/80 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <span className="rounded-full border border-slate-700 bg-[#0e182b] px-3.5 py-1 text-sm text-slate-300">
          Last 24 hours
        </span>
      </div>

      {error && (
        <p className="mb-5 rounded-md border border-red-500/30 bg-red-500/10 p-3.5 text-[15px] text-red-400">
          {error}
        </p>
      )}

      {/* ================= ALL SUMMARIES ================= */}
      {tab === "all" && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Models running"
              value={data ? `${running} / ${models.length}` : "--"}
            />
            <StatCard
              label="Cameras online"
              value={data ? `${camerasOnline} / ${cameras.length}` : "--"}
            />
            <StatCard
              label="Events (24h)"
              value={data ? fmt(events24h) : "--"}
            />
            <StatCard
              label="Models needing attention"
              value={data ? String(attention) : "--"}
            />
            <StatCard
              label="Next expiry"
              value={data ? `${data.nextExpiryDays} days` : "--"}
            />
            <StatCard
              label="Offline cameras"
              value={data ? String(cameras.length - camerasOnline) : "--"}
            />
            <StatCard
              label="Alert recipient"
              value={data?.alertEmail ?? "--"}
              small
            />
            {faceOn && (
              <StatCard
                label="People registered"
                value={face ? fmt(face.registeredPeople) : "--"}
              />
            )}
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 xl:grid-cols-3">
            {/* Model summaries */}
            <div className="xl:col-span-2">
              <h2 className="mb-4 text-[24px] font-semibold text-white">
                Model summaries
              </h2>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {/* Face */}
                {faceOn && (
                  <div className={`${card} p-5`}>
                    <div className="flex items-center justify-between">
                      <h3 className="text-[20px] font-semibold text-white">
                        Face Recognition
                      </h3>
                      <StatusPill status={modelStatus("face")} />
                    </div>
                    <div className="mt-4 flex gap-3">
                      <MiniStat label="Recognized" value={face ? fmt(recognized) : "--"} />
                      <MiniStat label="Unknown" value={face ? fmt(unknown) : "--"} />
                      <MiniStat
                        label="Match rate"
                        value={matchRate !== null ? `${matchRate.toFixed(0)}%` : "--"}
                      />
                    </div>
                    <ButtonRow
                      onFull={() => setTab("face")}
                      href={FACE_PATH}
                      openLabel="Open Face Recognition"
                    />
                  </div>
                )}

                {/* Phone */}
                {phoneOn && (
                  <div className={`${card} p-5`}>
                    <div className="flex items-center justify-between">
                      <h3 className="text-[20px] font-semibold text-white">
                        Phone Detection
                      </h3>
                      <StatusPill status={modelStatus("phone")} />
                    </div>
                    <div className="mt-4 flex gap-3">
                      <MiniStat
                        label="Detections (24h)"
                        value={phone ? fmt(phoneCount) : "--"}
                      />
                      <MiniStat
                        label="Latest"
                        value={phone?.latestAt ? timeOf(phone.latestAt) : "--"}
                      />
                    </div>
                    <ButtonRow
                      onFull={() => setTab("phone")}
                      href={PHONE_PATH}
                      openLabel="Open Phone Detection"
                    />
                  </div>
                )}

                {/* Traffic */}
                {trafficOn && (
                  <div className={`${card} p-5`}>
                    <div className="flex items-center justify-between">
                      <h3 className="text-[20px] font-semibold text-white">
                        Traffic Management
                      </h3>
                      <StatusPill status={modelStatus("traffic")} />
                    </div>
                    <div className="mt-4 flex gap-3">
                      <MiniStat
                        label="Vehicles logged"
                        value={traffic ? fmt(traffic.vehiclesLogged) : "--"}
                      />
                      <MiniStat
                        label="Violations"
                        value={traffic ? fmt(traffic.violations) : "--"}
                      />
                    </div>
                    <p className="mt-3 text-sm text-slate-400">
                      Analysis: {trafficStateLabel} · counts are for the current session
                    </p>
                    <ButtonRow
                      onFull={() => setTab("traffic")}
                      href={TRAFFIC_PATH}
                      openLabel="Open Traffic Management"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Right column */}
            <div className="space-y-6">
              <div className={`${card} p-5`}>
                <h2 className="text-[22px] font-semibold text-white">
                  Models and plan
                </h2>
                <div className="mt-3 divide-y divide-slate-800">
                  {models.map((m) => (
                    <div
                      key={m.key}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div>
                        <p className="text-[16px] font-medium text-white">{m.name}</p>
                        <p className="text-sm text-slate-400">
                          {m.status === "running"
                            ? "Running"
                            : m.status === "needs_setup"
                            ? "Needs setup"
                            : "Stopped"}
                        </p>
                      </div>
                      <span className="whitespace-nowrap rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400">
                        Active until {dateOf(m.activeUntil)}
                      </span>
                    </div>
                  ))}
                  {!data && <p className="py-3 text-[15px] text-slate-500">Loading...</p>}
                </div>
              </div>

              <div className={`${card} p-5`}>
                <h2 className="text-[22px] font-semibold text-white">Cameras</h2>
                <div className="mt-3 divide-y divide-slate-800">
                  {cameras.map((c) => (
                    <div
                      key={c.name}
                      className="flex items-start justify-between gap-3 py-3"
                    >
                      <div>
                        <p className="text-[16px] font-medium text-white">{c.name}</p>
                        <p className="text-sm text-slate-400">
                          {c.models.join(", ")}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          c.online
                            ? "bg-emerald-500/10 text-emerald-400"
                            : "bg-red-500/10 text-red-400"
                        }`}
                      >
                        {c.online ? "Online" : "Offline"}
                      </span>
                    </div>
                  ))}
                  {data && cameras.length === 0 && (
                    <p className="py-3 text-[15px] text-slate-500">No cameras added yet.</p>
                  )}
                </div>
                <Link
                  href={CAMERAS_PATH}
                  className="mt-3 inline-block rounded-lg border border-slate-700 px-4 py-2 text-[15px] text-slate-200 hover:bg-slate-800/60"
                >
                  Open Cameras
                </Link>
              </div>
            </div>
          </div>

          {/* Activity by model */}
          <div className={`${card} mt-6 p-6`}>
            <h2 className="text-[22px] font-semibold text-white">
              Activity by model{" "}
              <span className="text-[15px] font-normal text-slate-400">
                · detections per hour
              </span>
            </h2>
            <div className="mt-6">
              <HourlyChart hours={chartHours} series={activitySeries} />
            </div>
          </div>

          {/* Recent activity */}
          <div className={`${card} mt-6 p-6`}>
            <h2 className="text-[22px] font-semibold text-white">
              Recent activity (all models)
            </h2>
            {!data || recentAll.length === 0 ? (
              <p className="mt-4 text-[15px] text-slate-500">
                {data ? "No activity yet." : "Loading..."}
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-800">
                {recentAll.map((r) => (
                  <div key={r.key} className="flex items-center gap-4 py-3.5">
                    <img
                      src={r.image}
                      alt={r.title}
                      className="h-11 w-11 rounded-full bg-[#0b1425] object-cover"
                    />
                    <div className="flex-1">
                      <p className="text-[16px] font-medium text-white">{r.title}</p>
                      <p className="text-sm text-slate-400">{r.detail}</p>
                    </div>
                    <span className="flex items-center gap-2 text-[15px] text-slate-300">
                      <span className={`h-2.5 w-2.5 rounded-full ${r.dot}`} />
                      {r.model}
                    </span>
                    <span className="w-18 text-right text-[15px] text-slate-400">
                      {timeOf(r.at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Switch purchased models on/off (renders nothing unless 2+ models are purchased) */}
          <div className="mt-6 empty:hidden">
            <ModelToggles />
          </div>
        </>
      )}

      {/* ================= FACE ================= */}
      {tab === "face" && (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Registered People"
              value={face ? fmt(face.registeredPeople) : "--"}
              note={face ? `+${face.newPeopleThisWeek} this week` : "Loading..."}
            />
            <StatCard
              label="Faces Recognized (24h)"
              value={face ? fmt(recognized) : "--"}
              note={face ? `${face.uniquePeople24h} different people` : "Loading..."}
            />
            <StatCard
              label="Unknown Faces (24h)"
              value={face ? fmt(unknown) : "--"}
              note="Snapshots kept for 24 hours"
            />
            <StatCard
              label="Match Rate (24h)"
              value={matchRate !== null ? `${matchRate.toFixed(1)}%` : "--"}
              note={
                face && recognized > 0
                  ? `Average similarity ${(face.averageSimilarity * 100).toFixed(0)}%`
                  : "No recognized faces yet"
              }
            />
          </div>

          <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-3">
            <div className={`${card} p-6 xl:col-span-2`}>
              <h2 className="text-[22px] font-semibold text-white">
                Recognition Activity
              </h2>
              <p className="mt-1 text-[15px] text-slate-400">Snapshots saved per hour</p>
              <div className="mt-8">
                <HourlyChart
                  hours={faceHours}
                  series={[
                    {
                      label: "Recognized",
                      bar: "bg-blue-500/80",
                      dot: "bg-blue-500",
                      values: face?.hourly.map((h) => h.recognized) ?? [],
                    },
                    {
                      label: "Unknown",
                      bar: "bg-amber-400/80",
                      dot: "bg-amber-400",
                      values: face?.hourly.map((h) => h.unknown) ?? [],
                    },
                  ]}
                />
              </div>
            </div>

            <div className={`${card} p-6`}>
              <h2 className="text-[20px] font-semibold text-white">Match Rate</h2>
              <p className="mt-1 text-sm text-slate-400">Recognized vs unknown faces</p>

              <div className="mt-6 flex justify-center">
                <div
                  style={{ background: donutBackground }}
                  className="flex h-36 w-36 items-center justify-center rounded-full"
                >
                  <div className="flex h-28 w-28 items-center justify-center rounded-full bg-[#111c30]">
                    <div className="text-center">
                      <p className="text-2xl font-bold text-white">
                        {matchRate !== null ? `${matchRate.toFixed(1)}%` : "--"}
                      </p>
                      <p className="text-xs text-slate-400">Match rate</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 space-y-4">
                {[
                  { label: "Recognized", value: recognized, color: "bg-blue-500" },
                  { label: "Unknown", value: unknown, color: "bg-amber-400" },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${item.color}`} />
                      <span className="text-[15px] text-slate-300">{item.label}</span>
                    </div>
                    <span className="text-[15px] font-semibold text-white">
                      {face ? fmt(item.value) : "--"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className={`${card} mt-6 overflow-hidden`}>
            <div className="flex items-center justify-between border-b border-slate-800 p-5">
              <div>
                <h2 className="text-[28px] font-semibold text-white">
                  Recent Recognition Activity
                </h2>
                <p className="mt-1 text-sm text-slate-400">Latest saved face snapshots</p>
              </div>
              <Link
                href={`${FACE_PATH}/history`}
                className="text-[15px] text-blue-400 hover:text-blue-300"
              >
                View All →
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-base">
                <thead className="bg-[#0b1425] text-slate-400">
                  <tr>
                    {["Person", "Time", "Source", "Similarity", "Status"].map((h) => (
                      <th key={h} className="px-5 py-4 text-[17px] font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {!face || face.recent.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-[15px] text-slate-500">
                        {face ? "No activity in the last 24 hours." : "Loading..."}
                      </td>
                    </tr>
                  ) : (
                    face.recent.map((a) => {
                      const isUnknown = a.employeeId === "UNKNOWN";
                      return (
                        <tr key={a.id} className="transition hover:bg-slate-800/40">
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <img
                                src={sightingImageUrl(a.id)}
                                alt={a.name}
                                className="h-10 w-10 rounded-full bg-[#0b1425] object-cover"
                              />
                              <div>
                                <p className="text-[19px] font-medium text-white">
                                  {isUnknown ? "Unknown Person" : a.name}
                                </p>
                                {!isUnknown && (
                                  <p className="font-mono text-[15px] text-slate-400">
                                    {a.employeeId}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-4 text-[17px] text-slate-300">
                            {timeOf(a.seenAt)}
                          </td>
                          <td className="px-5 py-4 text-[17px] text-slate-300">
                            {a.source}
                          </td>
                          <td className="px-5 py-4 text-[17px] text-slate-300">
                            {(a.similarity * 100).toFixed(1)}%
                          </td>
                          <td className="px-5 py-4">
                            <span
                              className={`rounded-full px-3.5 py-1 text-sm ${
                                isUnknown
                                  ? "bg-amber-500/10 text-amber-400"
                                  : "bg-emerald-500/10 text-emerald-400"
                              }`}
                            >
                              {isUnknown ? "Unknown" : "Recognized"}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ================= PHONE ================= */}
      {tab === "phone" && (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <StatCard
              label="Phone Detections (24h)"
              value={phone ? fmt(phoneCount) : "--"}
              note="Saved snapshots"
            />
            <StatCard
              label="Latest Detection"
              value={phone?.latestAt ? timeOf(phone.latestAt) : "--"}
              note={phone?.latestAt ? dateOf(phone.latestAt) : "No detections yet"}
            />
            <StatCard
              label="Status"
              value={
                modelStatus("phone") === "running" ? "Running" : "Not running"
              }
              note={`Alerts go to ${data?.alertEmail ?? "--"}`}
              small
            />
          </div>

          <div className={`${card} mt-6 p-6`}>
            <h2 className="text-[22px] font-semibold text-white">
              Phone Detection Activity
            </h2>
            <p className="mt-1 text-[15px] text-slate-400">Snapshots saved per hour</p>
            <div className="mt-8">
              <HourlyChart
                hours={phoneHours}
                series={[
                  {
                    label: "Phone detections",
                    bar: "bg-emerald-400/80",
                    dot: "bg-emerald-400",
                    values: phoneHourly,
                  },
                ]}
              />
            </div>
          </div>

          <div className={`${card} mt-6 p-6`}>
            <div className="flex items-center justify-between">
              <h2 className="text-[22px] font-semibold text-white">
                Recent phone snapshots
              </h2>
              <Link
                href={PHONE_PATH}
                className="text-[15px] text-blue-400 hover:text-blue-300"
              >
                Open Phone Detection →
              </Link>
            </div>

            {!phone || phone.recent.length === 0 ? (
              <p className="mt-4 text-[15px] text-slate-500">
                {phone ? "No phone detections in the last 24 hours." : "Loading..."}
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
                {phone.recent.map((s) => (
                  <div
                    key={s.fileName}
                    className="overflow-hidden rounded-lg border border-slate-800 bg-[#0b1425]"
                  >
                    <img
                      src={phoneSnapshotUrl(s.fileName)}
                      alt="Phone snapshot"
                      loading="lazy"
                      className="h-36 w-full object-cover"
                    />
                    <p className="p-2.5 text-sm text-slate-300">{timeOf(s.capturedAt)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* ================= TRAFFIC ================= */}
      {tab === "traffic" && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              valueFirst
              label="Vehicles logged"
              value={tv ? fmt(tv.vehicles) : "--"}
            />
            <StatCard
              valueFirst
              label="Violations"
              value={tv ? fmt(tv.violations) : "--"}
            />
            <StatCard
              valueFirst
              label="Violation rate"
              value={violationRate !== null ? `${violationRate.toFixed(1)}%` : "--"}
            />
            <StatCard
              valueFirst
              label="Cameras running"
              value={data ? String(trafficCameras.length) : "--"}
            />
          </div>

          {!demo && traffic?.message && (
            <p className="mt-5 rounded-md border border-amber-500/30 bg-amber-500/10 p-3.5 text-[15px] text-amber-300">
              {traffic.message}
            </p>
          )}

          <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
            {/* Left column */}
            <div className="space-y-6 xl:col-span-2">
              <div className={`${card} p-6`}>
                <h2 className="text-[22px] font-semibold text-white">
                  Traffic Management activity{" "}
                  <span className="text-[15px] font-normal text-slate-400">
                    · detections per hour
                  </span>
                </h2>
                <div className="mt-6">
                  <HourlyChart
                    hours={tv?.hourly.map((p) => p.hour) ?? []}
                    mode="grouped"
                    labelEvery={3}
                    formatHour={(iso) => `${new Date(iso).getHours()}:00`}
                    series={[
                      {
                        label: "Vehicles",
                        bar: "bg-emerald-400/80",
                        dot: "bg-emerald-400",
                        values: tv?.hourly.map((p) => p.vehicles) ?? [],
                      },
                      {
                        label: "Violations",
                        bar: "bg-red-400/80",
                        dot: "bg-red-400",
                        values: tv?.hourly.map((p) => p.violations) ?? [],
                      },
                    ]}
                  />
                </div>
              </div>

              <div id="traffic-recent" className={`${card} p-6`}>
                <h2 className="text-[22px] font-semibold text-white">
                  Recent Traffic Management activity
                </h2>

                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={() => setDemo(makeDemoTraffic())}
                    className="rounded-lg border border-slate-700 bg-[#0e182b] px-4 py-2 text-[15px] text-slate-200 hover:bg-slate-800/60"
                  >
                    Simulate activity (demo)
                  </button>
                  {demo && (
                    <button
                      onClick={() => setDemo(null)}
                      className="rounded-lg border border-slate-700 px-4 py-2 text-[15px] text-slate-400 hover:text-white"
                    >
                      Clear demo
                    </button>
                  )}
                </div>

                {demo && (
                  <p className="mt-3 text-sm text-amber-300">
                    Showing demo data, not live traffic.
                  </p>
                )}

                {!tv || tv.events.length === 0 ? (
                  <p className="mt-6 text-[15px] text-slate-500">
                    {tv ? "No activity yet." : "Loading..."}
                  </p>
                ) : (
                  <div className="mt-4 divide-y divide-slate-800">
                    {tv.events.map((e) => (
                      <div
                        key={e.id}
                        className="flex items-start justify-between gap-3 py-3.5"
                      >
                        <div>
                          <p className="text-[16px] font-medium text-white">{e.detail}</p>
                          <p className="text-sm text-slate-400">
                            {e.id} · vehicle #{e.trackId}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-medium ${
                              e.kind === "speed"
                                ? "bg-amber-500/10 text-amber-400"
                                : "bg-blue-500/10 text-blue-400"
                            }`}
                          >
                            {e.kind === "speed" ? "Speeding" : "Lane change"}
                          </span>
                          {e.when && (
                            <span className="text-xs text-slate-400">{e.when}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right column */}
            <div className="space-y-6">
              <div className={`${card} p-5`}>
                <h2 className="text-[22px] font-semibold text-white">Model status</h2>
                <div className="mt-3 divide-y divide-slate-800 text-[15px]">
                  <div className="flex items-center justify-between py-3">
                    <span className="text-slate-300">Status</span>
                    <StatusPill status={modelStatus("traffic")} />
                  </div>
                  <div className="flex items-center justify-between gap-3 py-3">
                    <span className="text-slate-300">Plan</span>
                    <span className="text-right font-medium text-white">
                      {trafficPlan
                        ? `Until ${dateOf(trafficPlan.activeUntil)} (${daysUntil(
                            trafficPlan.activeUntil
                          )} days)`
                        : "--"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <span className="text-slate-300">Cameras running</span>
                    <span className="font-semibold text-white">
                      {data ? trafficCameras.length : "--"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <span className="text-slate-300">Analysis</span>
                    <span className="font-medium text-white">
                      {trafficStateLabel}
                      {traffic ? ` · ${traffic.processingFps} fps` : ""}
                    </span>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link
                    href={TRAFFIC_PATH}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-[15px] font-medium text-white hover:bg-blue-500"
                  >
                    Open Traffic Management
                  </Link>
                  <Link
                    href={SETTINGS_PATH}
                    className="rounded-lg border border-slate-700 px-4 py-2 text-[15px] text-slate-200 hover:bg-slate-800/60"
                  >
                    Model settings
                  </Link>
                  <button
                    onClick={() =>
                      document
                        .getElementById("traffic-recent")
                        ?.scrollIntoView({ behavior: "smooth", block: "start" })
                    }
                    className="rounded-lg border border-slate-700 px-4 py-2 text-[15px] text-slate-200 hover:bg-slate-800/60"
                  >
                    Evidence ({tv?.evidence ?? 0})
                  </button>
                </div>
              </div>

              <div className={`${card} p-5`}>
                <h2 className="text-[22px] font-semibold text-white">
                  Cameras running this model
                </h2>
                {!data ? (
                  <p className="mt-4 text-[15px] text-slate-500">Loading...</p>
                ) : trafficCameras.length === 0 ? (
                  <p className="mt-4 text-[15px] text-slate-500">No cameras use this model yet.</p>
                ) : (
                  <div className="mt-3 divide-y divide-slate-800">
                    {trafficCameras.map((c) => (
                      <div
                        key={c.name}
                        className="flex items-start justify-between gap-3 py-3"
                      >
                        <div>
                          <p className="text-[16px] font-medium text-white">{c.name}</p>
                          <p className="text-sm text-slate-400">
                            {[
                              trafficCameras.length === 1 && tv
                                ? `${tv.violations} events`
                                : null,
                              c.trafficPipeline,
                              c.trafficCalibration,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-medium ${
                            c.online
                              ? "bg-emerald-500/10 text-emerald-400"
                              : "bg-red-500/10 text-red-400"
                          }`}
                        >
                          {c.online ? "Online" : "Offline"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className={`${card} p-5`}>
                <h2 className="text-[22px] font-semibold text-white">Violations</h2>
                <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-red-400"
                    style={{ width: `${violationRate ?? 0}%` }}
                  />
                </div>
                <div className="mt-3 divide-y divide-slate-800 text-[15px]">
                  {[
                    { label: "Violations", value: tv?.violations },
                    {
                      label: "Normal vehicles",
                      value: tv ? Math.max(0, tv.vehicles - tv.violations) : undefined,
                    },
                    { label: "Lane crossings", value: tv?.laneEvents },
                    { label: "Over speed limit", value: tv?.speedEvents },
                  ].map((row) => (
                    <div key={row.label} className="flex items-center justify-between py-3">
                      <span className="text-slate-300">{row.label}</span>
                      <span className="font-semibold text-white">
                        {row.value !== undefined ? fmt(row.value) : "--"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <p className="mt-5 text-sm text-slate-400">
            Totals come from the running analysis and reset when a new analysis starts
            or the API restarts. The chart covers the last 24 hours since the API started.
          </p>
        </>
      )}
    </div>
  );
}