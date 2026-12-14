"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ProductPreview from "./ProductPreview";
import { errorMessage, startNewSetup } from "@/lib/setup/api";

const stats = [
  { value: "3", label: "models ready" },
  { value: "3", label: "coming soon" },
  { value: "Minutes", label: "to set up" },
  { value: "Separate", label: "data for every company" },
];

export default function Hero() {
  const router = useRouter();
  const [starting, setStarting] = useState(false);

  async function handleCreateCompany() {
    if (starting) return;
    setStarting(true);
    try {
      await startNewSetup();
    } catch (e) {
      // Agar user abhi signed-in nahi hai ya setup session start nahi ho paya,
      // toh bhi flow /signup par ja sake (401 par request() khud /login bhej deta hai).
      console.warn(errorMessage(e));
    } finally {
      setStarting(false);
      router.push("/signup");
    }
  }

  return (
    <section className="relative w-full overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[720px] bg-[radial-gradient(60%_60%_at_50%_0%,rgba(37,99,235,0.22),transparent)]" />
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(rgba(148,163,184,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.04)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(70%_60%_at_50%_0%,black,transparent)]" />

      <div className="mx-auto grid w-full max-w-[1920px] items-center gap-16 px-4 pb-24 pt-16 sm:px-6 sm:pt-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-12 lg:px-10 2xl:px-16">
        {/* left: copy */}
        <div>
          <h1 className="text-2xl font-extrabold leading-[1.05] tracking-tight text-white sm:text-6xl xl:text-7xl">
            Know what your cameras see, <span className="text-slate-500">without watching them.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-slate-400 sm:text-lg xl:text-xl">
            OPTIXON runs AI models on your own camera streams. Recognise your people, spot phone use on the floor,
            manage traffic, and get alerts and reports in one dashboard.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleCreateCompany}
              disabled={starting}
              className="rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white shadow-[0_0_32px_-6px_rgba(37,99,235,0.9)] transition hover:bg-blue-500 disabled:opacity-60"
            >
              {starting ? "Starting…" : "Create your company"}
            </button>
            <Link
              href="/login"
              className="rounded-lg border border-[#1e2a47] bg-white/[0.02] px-3.5 py-2 text-sm font-semibold text-white transition hover:border-slate-500 hover:bg-white/[0.05]"
            >
              Sign in
            </Link>
          </div>

          <dl className="mt-12 grid grid-cols-2 gap-x-8 gap-y-6 sm:flex sm:gap-12">
            {stats.map((s) => (
              <div key={s.label}>
                <dt className="text-2xl font-bold text-white">{s.value}</dt>
                <dd className="mt-0.5 text-sm text-slate-500">{s.label}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* right: product preview */}
        <div className="w-full lg:pl-6">
          <ProductPreview />
        </div>
      </div>
    </section>
  );
}