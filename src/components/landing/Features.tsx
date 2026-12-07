import { BarChart3, Car, ScanFace, Smartphone } from "lucide-react";
import type { ReactNode } from "react";

function Card({ className = "", icon, title, text, children }: { className?: string; icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <div
      className={`group relative overflow-hidden rounded-2xl border border-[#1e2a47] bg-[#0f172b] p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition duration-300 hover:-translate-y-0.5 hover:border-blue-500/40 ${className}`}
    >
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-blue-600/0 blur-3xl transition duration-500 group-hover:bg-blue-600/20" />
      <div className="relative">
        <span className="grid h-9 w-9 place-items-center rounded-lg border border-[#243252] bg-[#121b33] text-blue-400">{icon}</span>
        <h3 className="mt-4 text-lg font-semibold text-white">{title}</h3>
        <p className="mt-1.5 max-w-md text-sm leading-relaxed text-slate-400">{text}</p>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

export default function Features() {
  return (
    <section id="features" className="scroll-mt-24 border-t border-white/[0.06] py-24">
      <div className="mx-auto max-w-[1920px] px-4 sm:px-6 lg:px-10 2xl:px-16">
        <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Buy only the models you need</h2>
        <p className="mt-3 max-w-xl text-slate-400">Each model works on the cameras you choose, with data kept separate for every company.</p>

        <div className="mt-12 grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2" icon={<ScanFace className="h-5 w-5" />} title="Face Recognition" text="Recognise registered employees and visitors, flag unknown faces, and keep one best snapshot per person.">
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                { n: "Priya Sharma", t: "Employee", c: "text-emerald-400 border-emerald-500/30" },
                { n: "Rahul Verma", t: "Visitor", c: "text-blue-400 border-blue-500/30" },
                { n: "Unknown", t: "Flagged", c: "text-amber-400 border-amber-500/30" },
              ].map((p) => (
                <div key={p.n} className={`flex items-center gap-3 rounded-xl border bg-[#121b33] p-3 ${p.c}`}>
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-[#1a2540] text-xs font-semibold text-slate-300">{p.n[0]}</span>
                  <div>
                    <p className="text-sm font-medium text-white">{p.n}</p>
                    <p className="text-xs">{p.t}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card icon={<Smartphone className="h-5 w-5" />} title="Phone Detection" text="Alerts when a phone stays in hand for too long. Works with or without Face Recognition.">
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-amber-400">Phone in hand</span>
                <span className="text-slate-400">02:14</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#1a2540]">
                <div className="h-full w-[72%] rounded-full bg-amber-400" />
              </div>
              <p className="mt-2 text-xs text-slate-500">Limit: 3 min · Floor 2</p>
            </div>
          </Card>

          <Card icon={<Car className="h-5 w-5" />} title="Traffic Management" text="Lane and speed detection with number plate reading, using your existing calibration files.">
            <div className="flex flex-wrap gap-2">
              {[
                { p: "DL 4C AB 1234", s: "42 km/h" },
                { p: "HR 26 CD 5678", s: "61 km/h" },
                { p: "UP 14 EF 9012", s: "38 km/h" },
              ].map((v) => (
                <span key={v.p} className="rounded-md border border-[#243252] bg-[#121b33] px-2.5 py-1.5 text-xs text-white">
                  {v.p} <span className="text-slate-500">· {v.s}</span>
                </span>
              ))}
            </div>
          </Card>

          <Card className="lg:col-span-2" icon={<BarChart3 className="h-5 w-5" />} title="Alerts and reports in one dashboard" text="Live view, detections, alerts and exportable reports for every camera, in one place.">
            <div className="flex h-24 items-end gap-2">
              {[38, 52, 44, 70, 58, 86, 64, 92, 74, 60, 80, 96].map((h, i) => (
                <div key={i} className="flex-1 rounded-t bg-gradient-to-t from-blue-700/40 to-blue-500 transition-all duration-300 group-hover:from-blue-600/50 group-hover:to-blue-400" style={{ height: `${h}%` }} />
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">Detections per hour, last 12 hours</p>
          </Card>
        </div>
      </div>
    </section>
  );
}