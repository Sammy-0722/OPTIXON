import { Lock, ScanFace, Zap } from "lucide-react";
import ProductPreview from "@/components/landing/ProductPreview";

const highlights = [
  { icon: ScanFace, text: "Recognise employees and visitors on your own streams" },
  { icon: Zap, text: "Alerts the moment a phone, plate or unknown face appears" },
  { icon: Lock, text: "Separate data for every company" },
];

export default function BrandPanel() {
  return (
    <div className="relative flex h-full flex-col justify-center overflow-hidden border-t border-[#1e2a47] bg-[#0c1428] px-6 py-14 sm:px-12 lg:border-l lg:border-t-0">
      <div className="pointer-events-none absolute -right-24 -top-24 h-[420px] w-[420px] rounded-full bg-blue-600/20 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-32 -left-20 h-[360px] w-[360px] rounded-full bg-indigo-500/10 blur-[120px]" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(148,163,184,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.04)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(70%_70%_at_50%_50%,black,transparent)]" />

      <div className="relative mx-auto w-full max-w-md">
        <h2 className="text-2xl font-bold leading-tight text-white sm:text-3xl">Know what your cameras see, without watching them.</h2>
        <div className="mt-10">
          <ProductPreview compact />
        </div>
        <ul className="mt-10 space-y-3">
          {highlights.map((h) => (
            <li key={h.text} className="flex items-center gap-3 text-sm text-slate-400">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#243252] bg-[#121b33] text-blue-400">
                <h.icon className="h-4 w-4" />
              </span>
              {h.text}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}