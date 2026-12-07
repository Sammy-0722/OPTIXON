import { Bell, Camera, ScanFace, Smartphone } from "lucide-react";

const detections = [
  { name: "Priya Sharma", meta: "Main gate · 09:41", tag: "Employee", tone: "text-emerald-400 bg-emerald-500/10" },
  { name: "Unknown face", meta: "Reception · 09:38", tag: "Flagged", tone: "text-amber-400 bg-amber-500/10" },
  { name: "Rahul Verma", meta: "Floor 2 · 09:31", tag: "Visitor", tone: "text-blue-400 bg-blue-500/10" },
];

export default function ProductPreview({ compact = false }: { compact?: boolean }) {
  return (
    <div className="relative">
      <div className="pointer-events-none absolute -inset-10 -z-10 bg-[radial-gradient(50%_50%_at_50%_40%,rgba(37,99,235,0.28),transparent)]" />
      <div className="overflow-hidden rounded-2xl border border-[#1e2a47] bg-[#0f172b]/90 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur">
        {/* window bar */}
        <div className="flex items-center gap-2 border-b border-[#1e2a47] px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-[#2a3552]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#2a3552]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#2a3552]" />
          <span className="ml-3 truncate text-xs text-slate-500">optixon / dashboard / live view</span>
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-400">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> Live
          </span>
        </div>

        <div className="space-y-3 p-4">
          {/* stats */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { icon: Camera, label: "Cameras online", value: "8 / 10" },
              { icon: ScanFace, label: "People recognised", value: "214" },
              { icon: Smartphone, label: "Phone alerts", value: "3" },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-[#1e2a47] bg-[#121b33] p-3">
                <s.icon className="h-4 w-4 text-blue-400" />
                <p className="mt-2 text-lg font-bold text-white sm:text-xl">{s.value}</p>
                <p className="text-[11px] text-slate-500">{s.label}</p>
              </div>
            ))}
          </div>

          {/* camera feed */}
          <div className={`relative overflow-hidden rounded-xl border border-[#1e2a47] bg-[#0a1020] ${compact ? "h-36" : "h-44 sm:h-56"}`}>
            <div className="absolute inset-0 bg-[linear-gradient(rgba(148,163,184,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.06)_1px,transparent_1px)] bg-[size:28px_28px]" />
            <div className="absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_100%,rgba(37,99,235,0.18),transparent)]" />
            <span className="absolute left-3 top-3 rounded bg-black/50 px-2 py-0.5 text-[11px] text-slate-300">CAM 01 · Main gate</span>
            <div className="absolute left-[14%] top-[34%] h-[46%] w-[22%] rounded-md border-2 border-emerald-400/80">
              <span className="absolute -top-5 left-[-2px] whitespace-nowrap rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] font-medium text-white">Priya S. 98%</span>
            </div>
            <div className="absolute left-[56%] top-[28%] h-[50%] w-[20%] rounded-md border-2 border-amber-400/80">
              <span className="absolute -top-5 left-[-2px] whitespace-nowrap rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-medium text-black">Unknown</span>
            </div>
          </div>

          {/* detections */}
          {!compact && (
            <div className="rounded-xl border border-[#1e2a47] bg-[#121b33] p-1.5">
              {detections.map((d) => (
                <div key={d.name} className="flex items-center gap-3 rounded-lg px-2.5 py-2">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-[#1a2540] text-xs font-semibold text-slate-300">
                    {d.name === "Unknown face" ? "?" : d.name.split(" ").map((p) => p[0]).join("")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-white">{d.name}</p>
                    <p className="truncate text-xs text-slate-500">{d.meta}</p>
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] ${d.tone}`}>{d.tag}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* floating alert */}
      <div className="absolute -bottom-5 -left-3 hidden items-center gap-3 rounded-xl border border-[#1e2a47] bg-[#121b33]/95 px-3.5 py-2.5 shadow-xl backdrop-blur sm:flex">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-amber-500/10 text-amber-400"><Bell className="h-4 w-4" /></span>
        <div>
          <p className="text-xs font-medium text-white">Phone in use for 2 min</p>
          <p className="text-[11px] text-slate-500">Floor 2 · Alert sent</p>
        </div>
      </div>
    </div>
  );
}