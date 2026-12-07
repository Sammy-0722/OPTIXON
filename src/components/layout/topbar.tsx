import { Bell, Search } from "lucide-react";

export default function Topbar() {
  return (
    <header className="sticky top-0 z-30 flex h-20 shrink-0 items-center justify-between gap-4 border-b border-white/[0.08] bg-[#0b1425]/75 pl-20 pr-4 backdrop-blur-xl sm:pr-6 lg:pr-10 2xl:pr-16">
      <div className="group flex w-full max-w-md items-center gap-3 rounded-lg border border-[#1e2a47] bg-white/[0.03] px-4 py-2.5 transition focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/15">
        <Search className="h-4 w-4 shrink-0 text-slate-500 transition group-focus-within:text-blue-400" />
        <input
          type="search"
          placeholder="Search cameras, detections, alerts..."
          className="w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-500"
        />
      </div>

      <div className="flex shrink-0 items-center gap-4">
        <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-400 md:inline-flex">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> System online
        </span>

        <button
          type="button"
          aria-label="Notifications"
          className="relative grid h-10 w-10 place-items-center rounded-lg border border-[#1e2a47] bg-white/[0.03] text-slate-400 transition hover:border-slate-500 hover:text-white"
        >
          <Bell className="h-[18px] w-[18px]" />
          <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-[#0b1425]" />
        </button>

        <div className="h-7 w-px bg-[#1e2a47]" />

        <div className="flex items-center gap-3">
          <div className="grid h-9 w-9 place-items-center rounded-full bg-blue-600 text-sm font-bold text-white shadow-[0_0_20px_-4px_rgba(37,99,235,0.8)]">
            A
          </div>
          <div className="hidden sm:block">
            <p className="text-sm font-semibold leading-tight text-white">Admin User</p>
            <p className="text-xs text-slate-500">Administrator</p>
          </div>
        </div>
      </div>
    </header>
  );
}