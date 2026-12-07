import Link from "next/link";
import { Check } from "lucide-react";

const live = [
  { name: "Face Recognition", price: "₹4,999", points: ["Default period: 12 months", "Up to 10 cameras", "Snapshots kept 30 days"] },
  { name: "Phone Detection", price: "₹3,999", points: ["Default period: 6 months", "Up to 5 cameras", "Snapshots kept 30 days"] },
  { name: "Traffic Management", price: "₹5,999", points: ["Default period: 6 months", "Up to 5 cameras", "Snapshots kept 30 days"] },
];
const soon = [
  { name: "PPE Detection", text: "Checks helmets and vests" },
  { name: "Zone Intrusion", text: "Alerts when someone enters a marked area" },
  { name: "Crowd Counting", text: "Counts people in an area over time" },
];

export default function Capabilities() {
  return (
    <section id="capabilities" className="scroll-mt-24 border-t border-white/[0.06] py-24">
      <div className="mx-auto max-w-[1920px] px-4 sm:px-6 lg:px-10 2xl:px-16">
        <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Pricing and capabilities</h2>
        <p className="mt-3 text-slate-400">Monthly price per model, GST extra.</p>

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {live.map((m) => (
            <div key={m.name} className="flex flex-col rounded-2xl border border-[#1e2a47] bg-[#0f172b] p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition hover:border-blue-500/40">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-white">{m.name}</h3>
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs text-emerald-400">Available</span>
              </div>
              <p className="mt-4 text-3xl font-bold text-white">
                {m.price} <span className="text-sm font-normal text-slate-500">/ month</span>
              </p>
              <ul className="mt-5 flex-1 space-y-2.5">
                {m.points.map((p) => (
                  <li key={p} className="flex items-center gap-2 text-sm text-slate-300">
                    <Check className="h-4 w-4 text-blue-400" /> {p}
                  </li>
                ))}
              </ul>
              <Link href="/signup" className="mt-6 rounded-lg bg-blue-600 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-blue-500">
                Get started
              </Link>
            </div>
          ))}
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {soon.map((m) => (
            <div key={m.name} className="rounded-2xl border border-dashed border-[#243252] bg-[#0d1528] p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-slate-200">{m.name}</h3>
                <span className="rounded-full bg-[#1a2540] px-2.5 py-0.5 text-xs text-slate-400">Coming soon</span>
              </div>
              <p className="mt-2 text-sm text-slate-500">{m.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}