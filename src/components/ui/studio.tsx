import type { LucideIcon } from "lucide-react";

export type Status = "ready" | "processing" | "live" | "frozen" | "complete";

export const pct = (v: number | null) => (v === null ? "--" : `${(v * 100).toFixed(0)}%`);

/**
 * Full-width workspace container. No max-width cap, so it fills whatever the
 * layout gives it. It is a flex column that is at least one screen tall, so
 * the page body can stretch cards to fill the remaining height.
 */
export function Workspace({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[calc(100vh-4.5rem)] w-full flex-col px-5 py-5 lg:px-8 2xl:px-10">
      {children}
    </div>
  );
}

/** Restyles the raw URL input that LiveStream / MultiLiveStream render internally. */
export const streamSkin =
  "[&_input]:!rounded-lg [&_input]:!border-[#1e2a47] [&_input]:!bg-[#0b1425] [&_input]:!text-slate-200 " +
  "[&_input]:!shadow-none [&_input]:placeholder:!text-slate-500 [&_input:focus]:!border-blue-500/60 " +
  "[&_input:focus]:!outline-none [&_input:focus]:!ring-2 [&_input:focus]:!ring-blue-500/20";

/* ------------------------------ surfaces ------------------------------ */

export const glass = "rounded-xl border border-[#1e2a47] bg-[#0f172b]";

export const innerCard = "rounded-lg border border-[#1e2a47] bg-[#0b1425]/60";

export const sectionLabel = "text-xs font-medium text-slate-400";

export const tabBtn = (active: boolean) =>
  `inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md px-3 py-2.5 text-sm font-medium transition ${
    active
      ? "bg-blue-500/10 text-blue-300 ring-1 ring-inset ring-blue-500/30"
      : "text-slate-400 hover:bg-white/[0.04] hover:text-white"
  }`;

export const pillBtn = (active: boolean) =>
  `inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
    active
      ? "border-blue-500/40 bg-blue-500/10 text-blue-300"
      : "border-[#243252] text-slate-400 hover:border-slate-500 hover:text-white"
  }`;

export const statusStyle: Record<Status, { label: string; cls: string; dot: string; pulse: boolean }> = {
  ready: {
    label: "Ready",
    cls: "border-slate-500/30 bg-slate-500/10 text-slate-300",
    dot: "bg-slate-400",
    pulse: false,
  },
  processing: {
    label: "Processing",
    cls: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
    pulse: true,
  },
  live: {
    label: "Live",
    cls: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    dot: "bg-rose-400",
    pulse: true,
  },
  frozen: {
    label: "Frozen",
    cls: "border-sky-500/30 bg-sky-500/10 text-sky-300",
    dot: "bg-sky-400",
    pulse: false,
  },
  complete: {
    label: "Complete",
    cls: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    dot: "bg-emerald-400",
    pulse: false,
  },
};

/* ----------------------------- components ----------------------------- */

export function StatusPill({ status }: { status: Status }) {
  const s = statusStyle[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${s.cls}`}
    >
      <span className="relative flex h-1.5 w-1.5">
        {s.pulse && (
          <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${s.dot}`} />
        )}
        <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${s.dot}`} />
      </span>
      {s.label}
    </span>
  );
}

/**
 * Media frame. Grows to fill the viewport card (the card is a flex column), so
 * the empty state never leaves a dead band below it, and loaded media stays
 * centered at its natural size.
 */
export function Stage({ children, empty = false }: { children: React.ReactNode; empty?: boolean }) {
  return (
    <div
      className={`flex flex-1 items-center justify-center bg-[#0b1425] p-4 ${
        empty ? "min-h-[380px]" : ""
      }`}
    >
      <div className="flex w-full items-center justify-center">{children}</div>
    </div>
  );
}

export function ViewportEmpty({
  icon: Icon,
  title,
  text,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
}) {
  return (
    <div className="flex flex-col items-center py-8 text-center">
      <span className="mb-3 grid h-10 w-12 place-items-center rounded-lg bg-[#16213a] text-slate-300">
        <Icon className="h-5 w-5" />
      </span>
      <h3 className="text-base font-medium text-white">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm text-slate-400">{text}</p>
    </div>
  );
}

export function Metric({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="flex items-baseline gap-2 text-sm">
      <span className="text-slate-400">{label}</span>
      <span className="font-medium text-slate-100">{pct(value)}</span>
    </div>
  );
}

export function Chip({ tone, children }: { tone: "emerald" | "amber"; children: React.ReactNode }) {
  const cls =
    tone === "emerald"
      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
      : "border-amber-500/30 bg-amber-500/10 text-amber-300";
  return (
    <span className={`inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-medium ${cls}`}>
      {children}
    </span>
  );
}

/** Label/value list used by the "Session summary" panel; pinned to the bottom of the left card. */
export function SummaryPanel({ rows, status, footnote }: { rows: [string, string][]; status: Status; footnote: string }) {
  return (
    <div className="mt-auto pt-5">
      <div className={`${innerCard} p-4`}>
        <h3 className="text-sm font-semibold text-white">Session summary</h3>
        <dl className="mt-3 divide-y divide-[#1e2a47] text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
              <dt className="text-slate-400">{k}</dt>
              <dd className="max-w-[65%] truncate text-right text-slate-200">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="mt-4 flex items-center justify-between gap-4 text-xs text-slate-400">
        <span className="truncate">{footnote}</span>
        <StatusPill status={status} />
      </div>
    </div>
  );
}