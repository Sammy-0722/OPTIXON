"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import Logo from "./Logo";

// The year never changes while the page is open, so there is nothing to subscribe to
const subscribe = () => () => {};

// Build / server render: a fixed fallback year. In the browser: the real current year.
// (Reading new Date() directly during render is blocked by Next 16 prerendering.)
function CurrentYear({ fallback = 2026 }: { fallback?: number }) {
  const year = useSyncExternalStore(
    subscribe,
    () => new Date().getFullYear(),
    () => fallback
  );

  return <>{year}</>;
}

export function CtaBanner() {
  return (
    <section className="px-4 sm:px-6 lg:px-10 2xl:px-16 pb-24">
      <div className="relative mx-auto max-w-[1920px] overflow-hidden rounded-3xl border border-[#1e2a47] bg-[#0f172b] px-6 py-16 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] sm:px-12">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_80%_at_50%_0%,rgba(37,99,235,0.35),transparent)]" />
        <div className="relative">
          <h2 className="mx-auto max-w-2xl text-lg font-bold tracking-tight text-white sm:text-lg">Put your cameras to work today</h2>
          <p className="mx-auto mt-4 max-w-xl text-slate-400">Create your company, switch on the models you need and see detections on your own streams within minutes.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/signup" className="rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white shadow-[0_0_32px_-6px_rgba(37,99,235,0.9)] transition hover:bg-blue-500">Create your company</Link>
            <Link href="/login" className="rounded-lg border border-[#243252] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-white/[0.05]">Sign in</Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-white/[0.06]">
      <div className="mx-auto flex max-w-[1920px] flex-col gap-8 px-4 sm:px-6 lg:px-10 2xl:px-16 py-12 md:flex-row md:justify-between">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm text-slate-500">AI video analytics that runs on your own camera streams.</p>
        </div>
        <div className="grid grid-cols-2 gap-12 text-sm">
          <div className="space-y-2.5">
            <p className="font-medium text-white">Product</p>
            <a href="#features" className="block text-slate-500 hover:text-white">Features</a>
            <a href="#how-it-works" className="block text-slate-500 hover:text-white">How it works</a>
            <a href="#capabilities" className="block text-slate-500 hover:text-white">Pricing</a>
          </div>
          <div className="space-y-2.5">
            <p className="font-medium text-white">Account</p>
            <Link href="/login" className="block text-slate-500 hover:text-white">Log in</Link>
            <Link href="/signup" className="block text-slate-500 hover:text-white">Create account</Link>
          </div>
        </div>
      </div>
      <div className="border-t border-white/[0.06] py-5 text-center text-xs text-slate-600">© <CurrentYear /> OPTIXON Video Analytics</div>
    </footer>
  );
}