// components/ui/kit.tsx — shared design tokens + small primitives for every internal page.
import type { ReactNode } from "react";
import { Inbox, type LucideIcon } from "lucide-react";

/* ---------- class tokens ---------- */
export const surface =
  "rounded-2xl border border-[#1e2a47] bg-[#0f172b] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]";

export const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_-6px_rgba(37,99,235,0.7)] transition hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/30 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none";

export const btnGhost =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-[#243252] bg-white/[0.03] px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:border-slate-500 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/20 disabled:cursor-not-allowed disabled:opacity-50";

export const inputCls =
  "w-full rounded-lg border border-[#243252] bg-[#0d1528] px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15";

export const tableShell =
  "overflow-x-auto rounded-xl border border-[#1e2a47] bg-[#0f172b] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]";
export const thCls = "px-4 py-3 text-xs font-medium text-slate-400";

export const segmentWrap =
  "inline-flex flex-wrap gap-1 rounded-xl border border-[#1e2a47] bg-white/[0.03] p-1";
export const segBtn = (active: boolean) =>
  `inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
    active
      ? "bg-blue-600/15 text-blue-300 shadow-[inset_0_0_0_1px_rgba(59,130,246,0.35)]"
      : "text-slate-400 hover:bg-white/[0.05] hover:text-white"
  }`;

/* ---------- layout ---------- */
export function PageContainer({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[1920px] px-4 py-6 sm:px-6 lg:px-10 lg:py-8 2xl:px-16">
      {children}
    </div>
  );
}

export function PageHeader({
  icon: Icon,
  title,
  subtitle,
  badge,
  actions,
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  badge?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col justify-between gap-4 border-b border-white/[0.08] pb-6 lg:flex-row lg:items-center">
      <div className="flex items-center gap-4">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-blue-500/30 bg-blue-500/10 text-blue-400 shadow-[0_0_28px_-8px_rgba(37,99,235,0.7)]">
          <Icon className="h-6 w-6" />
        </span>
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{title}</h1>
            {badge}
          </div>
          <p className="mt-1 text-sm text-slate-400">{subtitle}</p>
        </div>
      </div>
      {actions}
    </div>
  );
}

/* ---------- small pieces ---------- */
const tones = {
  emerald: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
  amber: "border-amber-500/30 bg-amber-500/10 text-amber-400",
  rose: "border-rose-500/30 bg-rose-500/10 text-rose-400",
  blue: "border-blue-500/30 bg-blue-500/10 text-blue-300",
  slate: "border-slate-600/40 bg-white/[0.04] text-slate-400",
};

export function Badge({
  tone = "slate",
  dot = false,
  children,
}: {
  tone?: keyof typeof tones;
  dot?: boolean;
  children: ReactNode;
}) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {dot && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-white/[0.06] ${className}`} />;
}

export function StatCard({
  title,
  value,
  loading = false,
  icon: Icon,
}: {
  title: string;
  value: string;
  loading?: boolean;
  icon?: LucideIcon;
}) {
  const empty = value === "--";
  return (
    <div className={`${surface} p-4 transition hover:border-blue-500/30`}>
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-400">{title}</p>
        {Icon && <Icon className="h-4 w-4 text-blue-400" />}
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-7 w-20" />
      ) : (
        <p className={`mt-2 text-2xl font-bold ${empty ? "text-slate-600" : "text-white"}`}>{value}</p>
      )}
    </div>
  );
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  text,
}: {
  icon?: LucideIcon;
  title: string;
  text?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-xl border border-[#243252] bg-white/[0.03] text-slate-500">
        <Icon className="h-5 w-5" />
      </span>
      <p className="mt-3 text-sm font-medium text-slate-300">{title}</p>
      {text && <p className="mt-1 max-w-sm text-xs text-slate-500">{text}</p>}
    </div>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
      {children}
    </p>
  );
}