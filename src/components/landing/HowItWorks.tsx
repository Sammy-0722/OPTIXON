import { Activity, CreditCard, Plug, UserPlus } from "lucide-react";

const steps = [
  { icon: UserPlus, title: "Register", text: "Create your company account and accept the data agreement." },
  { icon: CreditCard, title: "Buy models", text: "Pick the models you need and pay securely. They switch on at once." },
  { icon: Plug, title: "Set up", text: "Enable each model, connect your cameras and add your people." },
  { icon: Activity, title: "Monitor", text: "Watch live view, detections and alerts from one dashboard." },
];

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-24 border-t border-white/[0.06] py-24">
      <div className="mx-auto max-w-[1920px] px-4 sm:px-6 lg:px-10 2xl:px-16">
        <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">From sign-up to live detections in minutes</h2>

        <ol className="relative mt-12 grid gap-4 md:grid-cols-4">
          <div className="pointer-events-none absolute left-[12%] right-[12%] top-[38px] hidden h-px bg-gradient-to-r from-transparent via-blue-500/40 to-transparent md:block" />
          {steps.map((s, i) => (
            <li key={s.title} className="relative rounded-2xl border border-[#1e2a47] bg-[#0f172b] p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
              <span className="relative grid h-11 w-11 place-items-center rounded-full border border-blue-500/40 bg-[#14234a] text-blue-300">
                <s.icon className="h-5 w-5" />
                <span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-blue-600 text-[11px] font-bold text-white">{i + 1}</span>
              </span>
              <h3 className="mt-5 font-semibold text-white">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}