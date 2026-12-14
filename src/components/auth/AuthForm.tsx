"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail, User } from "lucide-react";
import { authenticate, requestPasswordReset, type AuthMode } from "@/lib/auth";
import { getPostAuthRoute, resetSetup } from "@/lib/setup/storage";

type View = AuthMode | "forgot";
type Errors = { name?: string; email?: string; password?: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const inputBase =
  "h-11 w-full rounded-lg border bg-[#0d1528] pl-10 pr-3 text-sm text-white placeholder:text-slate-500 outline-none transition focus:ring-4";
const inputOk = "border-[#243252] focus:border-blue-500 focus:ring-blue-500/15";
const inputBad = "border-red-500/60 focus:border-red-500 focus:ring-red-500/15";

export default function AuthForm({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const [view, setView] = useState<View>(mode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const isSignup = view === "signup";
  const isForgot = view === "forgot";

  function validate(): Errors {
    const e: Errors = {};
    if (isSignup && name.trim().length < 2) e.name = "Enter your full name.";
    if (!EMAIL_RE.test(email.trim())) e.email = "Enter a valid email address, like name@company.com.";
    if (!isForgot) {
      if (!password) e.password = "Enter your password.";
      else if (isSignup && password.length < 8) e.password = "Use at least 8 characters.";
    }
    return e;
  }

  /** New accounts start the wizard; returning users go wherever their setup state says. */
  async function goAfterAuth() {
    if (isSignup) {
      resetSetup();
      router.push("/setup");
    } else {
      router.push(await getPostAuthRoute());
    }
  }

  // Submit handler: wire `authenticate` in lib/auth.ts to your backend.
  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setFormError("");
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;

    setLoading(true);
    try {
      if (isForgot) {
        await requestPasswordReset(email.trim());
        setResetSent(true);
      } else {
        await authenticate(isSignup ? "signup" : "login", { name: name.trim(), email: email.trim(), password });
        await goAfterAuth();
        return; // keep the spinner while navigating
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    }
    setLoading(false);
  }

  /* ---------- forgot password ---------- */
  if (isForgot) {
    return (
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-bold text-white">Reset your password</h1>
        <p className="mt-2 text-sm text-slate-400">Enter your email and we will send you a link to choose a new password.</p>

        {resetSent ? (
          <div className="mt-8 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm text-emerald-300">
            <CheckCircle2 className="mb-2 h-5 w-5" />
            If an account exists for {email}, a reset link is on its way. Check your inbox.
          </div>
        ) : (
          <form onSubmit={onSubmit} noValidate className="mt-8 space-y-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-300">Email</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" />
                <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" aria-invalid={!!errors.email} className={`${inputBase} ${errors.email ? inputBad : inputOk}`} />
              </div>
              {errors.email && <p className="mt-1.5 text-xs text-red-400">{errors.email}</p>}
            </div>
            {formError && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/5 px-3 py-2 text-sm text-red-300">{formError}</p>}
            <button type="submit" disabled={loading} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:opacity-60">
              {loading && <Loader2 className="h-4 w-4 animate-spin" />} Send reset link
            </button>
          </form>
        )}

        <button type="button" onClick={() => { setView(mode); setResetSent(false); setErrors({}); setFormError(""); }} className="mt-6 text-sm text-slate-400 transition hover:text-white">
          Back to log in
        </button>
      </div>
    );
  }

  /* ---------- log in / sign up ---------- */
  return (
    <div className="w-full max-w-sm">
      <h1 className="text-2xl font-bold text-white">{isSignup ? "Create your company" : "Welcome back"}</h1>
      <p className="mt-2 text-sm text-slate-400">
        {isSignup ? "Set up your account and start adding cameras in minutes." : "Log in to see your cameras, detections and alerts."}
      </p>

      {/* tab switcher (separate linked routes) */}
      <div className="mt-8 grid grid-cols-2 rounded-lg border border-[#1e2a47] bg-[#0d1528] p-1 text-sm">
        <Link href="/login" aria-current={!isSignup ? "page" : undefined} className={`rounded-md py-2 text-center font-medium transition ${!isSignup ? "bg-[#1a2745] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]" : "text-slate-400 hover:text-white"}`}>Log in</Link>
        <Link href="/signup" aria-current={isSignup ? "page" : undefined} className={`rounded-md py-2 text-center font-medium transition ${isSignup ? "bg-[#1a2745] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]" : "text-slate-400 hover:text-white"}`}>Create account</Link>
      </div>

      <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
        {isSignup && (
          <div>
            <label htmlFor="name" className="mb-1.5 block text-sm font-medium text-slate-300">Full name</label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" />
              <input id="name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Priya Sharma" aria-invalid={!!errors.name} className={`${inputBase} ${errors.name ? inputBad : inputOk}`} />
            </div>
            {errors.name && <p className="mt-1.5 text-xs text-red-400">{errors.name}</p>}
          </div>
        )}

        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-300">Email</label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" />
            <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" aria-invalid={!!errors.email} className={`${inputBase} ${errors.email ? inputBad : inputOk}`} />
          </div>
          {errors.email && <p className="mt-1.5 text-xs text-red-400">{errors.email}</p>}
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="password" className="block text-sm font-medium text-slate-300">Password</label>
            {!isSignup && (
              <button type="button" onClick={() => { setView("forgot"); setErrors({}); setFormError(""); }} className="text-xs text-blue-400 transition hover:text-blue-300">
                Forgot password?
              </button>
            )}
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" />
            <input id="password" type={showPassword ? "text" : "password"} autoComplete={isSignup ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={isSignup ? "At least 8 characters" : "Your password"} aria-invalid={!!errors.password} className={`${inputBase} pr-11 ${errors.password ? inputBad : inputOk}`} />
            <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"} className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-md text-slate-500 transition hover:text-white">
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && <p className="mt-1.5 text-xs text-red-400">{errors.password}</p>}
        </div>

        {formError && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/5 px-3 py-2 text-sm text-red-300">{formError}</p>}

        <button type="submit" disabled={loading} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 text-sm font-semibold text-white shadow-[0_0_28px_-8px_rgba(37,99,235,0.9)] transition hover:bg-blue-500 disabled:opacity-60">
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? (isSignup ? "Creating account" : "Logging in") : isSignup ? "Create account" : "Log in"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-400">
        {isSignup ? "Already have an account? " : "New to OPTIXON? "}
        <Link href={isSignup ? "/login" : "/signup"} className="font-medium text-blue-400 transition hover:text-blue-300">
          {isSignup ? "Log in" : "Create your company"}
        </Link>
      </p>
    </div>
  );
}