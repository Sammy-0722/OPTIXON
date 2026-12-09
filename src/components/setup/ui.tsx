"use client";

import { ButtonHTMLAttributes, ReactNode } from "react";
import { useRouter } from "next/navigation";

export const inputCls =
  "block w-full rounded-xl border border-slate-800 bg-[#091020] px-4 py-3 text-[15px] text-slate-100 placeholder:text-slate-500 transition focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/15 disabled:opacity-50";

export const fileCls =
  inputCls +
  " cursor-pointer text-sm file:mr-4 file:cursor-pointer file:rounded-lg file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-blue-500";

export const checkCls =
  "h-5 w-5 shrink-0 cursor-pointer rounded border-slate-700 bg-[#091020] accent-blue-600";

export const linkCls =
  "font-medium text-blue-400 underline decoration-blue-400/40 underline-offset-4 transition hover:text-blue-300 hover:decoration-blue-300";

export const mutedCls = "text-sm leading-relaxed text-slate-400";

export function Card({
  title,
  children,
  className = "",
}: {
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-slate-800/90 bg-[#0f182e] p-6 shadow-xl shadow-black/20 sm:p-7 ${className}`}
    >
      {title && (
        <h2 className="mb-5 border-b border-slate-800/80 pb-3.5 text-lg font-semibold tracking-tight text-white">
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="mb-5 block">
      <span className="mb-2 block text-sm font-medium text-slate-300">
        {label}
      </span>
      {children}
    </label>
  );
}

export function Banner({
  tone = "ok",
  children,
}: {
  tone?: "ok" | "err" | "info";
  children: ReactNode;
}) {
  const tones = {
    ok: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    err: "border-red-500/30 bg-red-500/10 text-red-300",
    info: "border-blue-500/30 bg-blue-500/10 text-blue-200",
  };
  return (
    <div className={`my-4 rounded-xl border px-4 py-3 text-sm ${tones[tone]}`}>
      {children}
    </div>
  );
}

export function Badge({
  tone = "muted",
  children,
}: {
  tone?: "ok" | "warn" | "err" | "muted";
  children: ReactNode;
}) {
  const tones = {
    ok: "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30",
    warn: "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30",
    err: "bg-red-500/15 text-red-400 ring-1 ring-red-500/30",
    muted: "bg-slate-800 text-slate-300 ring-1 ring-slate-700/70",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

type Variant = "primary" | "secondary" | "ghost";

export function Button({
  variant = "secondary",
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const variants: Record<Variant, string> = {
    primary:
      "bg-blue-600 text-white font-semibold shadow-md shadow-blue-600/20 hover:bg-blue-500",
    secondary:
      "border border-slate-700/90 bg-[#0b1326] text-slate-100 hover:border-slate-500 hover:bg-slate-800/70",
    ghost:
      "border border-slate-800 bg-transparent text-slate-300 hover:border-slate-700 hover:bg-slate-800/50 hover:text-white",
  };
  return (
    <button
      {...rest}
      className={`inline-flex items-center justify-center rounded-xl px-5 py-2.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${variants[variant]} ${className}`}
    />
  );
}

export function StepNav({
  back,
  next,
  canContinue,
  hint,
}: {
  back?: string;
  next: string;
  canContinue: boolean;
  hint?: string;
}) {
  const router = useRouter();
  return (
    <div className="pt-2">
      {!canContinue && hint && (
        <p className="mb-3 text-sm text-amber-400">{hint}</p>
      )}
      <div className="flex items-center justify-between gap-4">
        <Button
           className="px-12 py-4 text-x"
          variant="ghost"
          disabled={!back}
          onClick={() => back && router.push(`/setup/${back}`)}
        >
          ← Back
        </Button>
        <Button
            className="px-12 py-4 text-base"
          variant="primary"
          disabled={!canContinue}
          onClick={() => router.push(`/setup/${next}`)}
        >
          Continue →
        </Button>
      </div>
    </div>
  );
}