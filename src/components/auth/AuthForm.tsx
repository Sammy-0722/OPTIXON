"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail, User } from "lucide-react";
import { authenticate, oauthSignIn, requestPasswordReset, type AuthMode } from "@/lib/auth";
import { getPostAuthRoute, resetSetup } from "@/lib/setup/storage";

type View = AuthMode | "forgot";
type Errors = { name?: string; email?: string; password?: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
    <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.57-5.17 3.57-8.81z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.88-3a7.2 7.2 0 0 1-4.05 1.14c-3.12 0-5.77-2.11-6.71-4.94H1.28v3.1A12 12 0 0 0 12 24z" />
    <path fill="#FBBC05" d="M5.29 14.29a7.2 7.2 0 0 1 0-4.58v-3.1H1.28a12 12 0 0 0 0 10.78l4.01-3.1z" />
    <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.94 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4.01 3.1C6.23 6.88 8.88 4.77 12 4.77z" />
  </svg>
);

const GitHubIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
    <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.69 1.25 3.35.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5z" />
  </svg>
);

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
  const [oauthLoading, setOauthLoading] = useState<"google" | "github" | null>(null);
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
      if (isSignup) {
  resetSetup();
  router.push("/setup");
} else {
  router.push(getPostAuthRoute());
}
        return; // keep the spinner while navigating
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    }
    setLoading(false);
  }

async function onOAuth(provider: "google" | "github") {
  setFormError("");
  setOauthLoading(provider);
  try {
    await oauthSignIn(provider);
    if (isSignup) {
      resetSetup();
      router.push("/setup");
    } else {
      router.push("/dashboard");
    }
    return; // keep spinner while navigating
  } catch (err) {
    setFormError(err instanceof Error ? err.message : `Could not continue with ${provider}.`);
    setOauthLoading(null);
  }
}

  const busy = loading || oauthLoading !== null;

  /* ---------- forgot password ---------- */
  if (isForgot) {
    return (
      <div className="w-full max-w-sm">
        <h1 className="text-3xl font-bold text-white">Reset your password</h1>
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
      <h1 className="text-3xl font-bold text-white">{isSignup ? "Create your company" : "Welcome back"}</h1>
      <p className="mt-2 text-sm text-slate-400">
        {isSignup ? "Set up your account and start adding cameras in minutes." : "Log in to see your cameras, detections and alerts."}
      </p>

      {/* tab switcher (separate linked routes) */}
      <div className="mt-8 grid grid-cols-2 rounded-lg border border-[#1e2a47] bg-[#0d1528] p-1 text-sm">
        <Link href="/login" aria-current={!isSignup ? "page" : undefined} className={`rounded-md py-2 text-center font-medium transition ${!isSignup ? "bg-[#1a2745] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]" : "text-slate-400 hover:text-white"}`}>Log in</Link>
        <Link href="/signup" aria-current={isSignup ? "page" : undefined} className={`rounded-md py-2 text-center font-medium transition ${isSignup ? "bg-[#1a2745] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]" : "text-slate-400 hover:text-white"}`}>Create account</Link>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3">
        <button type="button" disabled={busy} onClick={() => onOAuth("google")} className="flex h-11 items-center justify-center gap-2 rounded-lg border border-[#243252] bg-[#0d1528] text-sm font-medium text-white transition hover:border-slate-500 hover:bg-white/[0.04] disabled:opacity-60">
          {oauthLoading === "google" ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleIcon />} Google
        </button>
        <button type="button" disabled={busy} onClick={() => onOAuth("github")} className="flex h-11 items-center justify-center gap-2 rounded-lg border border-[#243252] bg-[#0d1528] text-sm font-medium text-white transition hover:border-slate-500 hover:bg-white/[0.04] disabled:opacity-60">
          {oauthLoading === "github" ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitHubIcon />} GitHub
        </button>
      </div>

      <div className="my-6 flex items-center gap-3 text-xs text-slate-500">
        <span className="h-px flex-1 bg-[#1e2a47]" /> or use your email <span className="h-px flex-1 bg-[#1e2a47]" />
      </div>

      <form onSubmit={onSubmit} noValidate className="space-y-4">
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

        <button type="submit" disabled={busy} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 text-sm font-semibold text-white shadow-[0_0_28px_-8px_rgba(37,99,235,0.9)] transition hover:bg-blue-500 disabled:opacity-60">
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