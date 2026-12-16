"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  AlertTriangle,
  Bell,
  Building2,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings as SettingsIcon,
  Shield,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  clearSession,
  errorMessage,
  getCompanies,
  getHealth,
  getOverview,
  getSession,
  isAuthError,
  login,
  logout,
  type CompanyItem,
  type HealthResponse,
  type Overview,
  type SuperAdminUser,
} from "@/lib/superadmin/api";
import { companyName, fmtTime, scopeStats } from "@/lib/superadmin/derive";
import { Badge, btnPrimary, inputCls } from "@/components/ui/kit";
import Dashboard from "./Dashboard";
import Companies from "./Companies";
import Catalog from "./Catalog";
import Settings from "./Settings";

type NavKey = "dash" | "co" | "cat" | "set";
export type Notify = (tone: "ok" | "bd" | "wa", msg: string) => void;

const NAV: { section: string; items: { key: NavKey; icon: LucideIcon; label: string }[] }[] = [
  {
    section: "OVERVIEW",
    items: [
      { key: "dash", icon: LayoutDashboard, label: "Dashboard" },
      { key: "co", icon: Building2, label: "Companies" },
    ],
  },
  {
    section: "MODULES",
    items: [{ key: "cat", icon: Layers, label: "Model catalog" }],
  },
  {
    section: "CONFIGURATION",
    items: [{ key: "set", icon: SettingsIcon, label: "Settings" }],
  },
];

const subscribeNoop = () => () => {};

function Brand() {
  return (
    <div className="flex items-center gap-2.5 leading-none">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-cyan-400/35 bg-cyan-400/12 text-xs font-extrabold text-cyan-300 shadow-[0_0_20px_-6px_rgba(34,211,238,0.7)]">
        OX
      </span>
      <div className="min-w-0">
        <span className="block truncate text-sm font-bold tracking-[0.14em] text-white">OPTIXON</span>
        <span className="mt-0.5 block truncate text-[9px] font-semibold tracking-[0.26em] text-cyan-400">
          SUPER ADMIN
        </span>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- login */

function LoginScreen({ onAuthed }: { onAuthed: (u: SuperAdminUser) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const res = await login(email.trim(), password);
      if (res.user.role !== "SuperAdmin") {
        clearSession();
        setErr("This account is not a Super Admin.");
        return;
      }
      onAuthed(res.user);
    } catch (ex) {
      setErr(errorMessage(ex));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#07080d] p-4 text-slate-100">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(50%_55%_at_50%_0%,rgba(99,102,241,0.22),rgba(34,211,238,0.08)_55%,transparent)]" />
      <form
        className="relative w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#11141f] p-7 shadow-2xl"
        onSubmit={(e) => void submit(e)}
      >
        <Brand />
        <h1 className="mt-6 text-xl font-bold tracking-tight text-white">Super admin sign in</h1>
        <p className="mt-1 text-sm text-slate-400">
          Control AI models, tenant subscriptions, and platform health.
        </p>

        <div className="mt-6 space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-300">Email</span>
            <input
              type="email"
              autoComplete="username"
              placeholder="admin@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputCls}
              required
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-300">Password</span>
            <input
              type="password"
              autoComplete="current-password"
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputCls}
              required
            />
          </label>
        </div>

        {err && (
          <p role="alert" className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
            {err}
          </p>
        )}

        <button type="submit" disabled={busy} className={`${btnPrimary} mt-5 w-full py-2.5`}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}

/* ---------------------------------------------------------------- shell */

export default function SuperAdminApp() {
  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );
  const [user, setUser] = useState<SuperAdminUser | null>(() => {
    if (typeof window === "undefined") return null;
    const s = getSession();
    return s?.user.role === "SuperAdmin" ? s.user : null;
  });

  const [view, setView] = useState<NavKey>("dash");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [q, setQ] = useState("");
  const [scope, setScope] = useState("all");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [companies, setCompanies] = useState<CompanyItem[] | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);

  const [toast, setToast] = useState<{ tone: "ok" | "bd" | "wa"; msg: string } | null>(null);
  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);

  const notify: Notify = useCallback((tone, msg) => {
    setToast({ tone, msg });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) setBellOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, []);

  const fail = useCallback(
    (e: unknown) => {
      if (isAuthError(e)) {
        clearSession();
        setUser(null);
        notify("wa", "Session expired — sign in again.");
        return;
      }
      notify("bd", errorMessage(e));
    },
    [notify]
  );

  const handleCompanyRemoved = useCallback((tenantId: string) => {
    setCompanies((prev) => (prev ? prev.filter((c) => c.tenantId !== tenantId) : prev));
    setScope((prev) => (prev === tenantId ? "all" : prev));
  }, []);

  const refreshAll = useCallback(async () => {
    if (!user) return;
    try {
      const [ov, cos, hl] = await Promise.all([getOverview(), getCompanies(), getHealth()]);
      setOverview(ov);
      setCompanies(cos);
      setHealth(hl);
    } catch (e) {
      fail(e);
    }
  }, [user, fail]);

  useEffect(() => {
    if (!user) return;
    void Promise.resolve().then(refreshAll);
    const id = setInterval(() => void refreshAll(), 10000);
    return () => clearInterval(id);
  }, [user, refreshAll]);

  if (!mounted) return <div className="min-h-screen bg-[#07080d]" />;

  const toastEl = toast && (
    <div className="fixed right-6 top-16 z-50 flex flex-col gap-2 print:hidden">
      <div
        role="status"
        className={`w-80 max-w-[calc(100vw-3rem)] rounded-xl border bg-[#171c2b] px-4 py-3 text-xs font-medium shadow-2xl ${
          toast.tone === "ok"
            ? "border-emerald-500/40 text-emerald-300"
            : toast.tone === "wa"
              ? "border-amber-500/40 text-amber-300"
              : "border-rose-500/40 text-rose-300"
        }`}
      >
        {toast.msg}
      </div>
    </div>
  );

  if (!user) {
    return (
      <>
        <LoginScreen
          onAuthed={(u) => {
            setOverview(null);
            setCompanies(null);
            setHealth(null);
            setUser(u);
          }}
        />
        {toastEl}
      </>
    );
  }

  const alerts: { id: string; title: string; detail: string; to: NavKey }[] = [];
  for (const h of health?.services ?? []) {
    if (h.status === "bad" || h.status === "warn") {
      alerts.push({ id: `svc-${h.id}`, title: `${h.name} needs attention`, detail: h.detail, to: "dash" });
    }
  }
  scopeStats(companies ?? []).issues.forEach((issue, n) => {
    alerts.push({ id: `co-${n}`, title: companyName(issue.company), detail: issue.text, to: "co" });
  });

  const go = (to: NavKey) => {
    setView(to);
    setBellOpen(false);
    setMobileOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-[#07080d] text-slate-100">
      <style>{`
        @media print {
          .sa-noprint { display: none !important; }
          body { background: #fff !important; color: #000 !important; }
        }
      `}</style>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`sa-noprint fixed inset-y-0 left-0 z-50 flex h-dvh w-[252px] shrink-0 flex-col border-r border-white/[0.07] bg-[#0b0d14] transition-transform duration-200 lg:sticky lg:top-0 lg:z-30 lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="pointer-events-none absolute -left-20 -top-20 h-52 w-52 rounded-full bg-cyan-500/12 blur-[85px]" />

        <div className="relative flex h-14 items-center justify-between border-b border-white/[0.07] px-4">
          <Brand />
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
            className="grid h-8 w-8 place-items-center rounded-lg border border-white/[0.08] text-slate-400 hover:text-white lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="relative min-h-0 flex-1 space-y-5 overflow-y-auto px-2.5 py-4" aria-label="Super Admin">
          {NAV.map((group) => (
            <div key={group.section}>
              <p className="mb-2 px-3 text-[10px] font-semibold tracking-[0.14em] text-slate-500">
                {group.section}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = view === item.key;
                  return (
                    <button
                      type="button"
                      key={item.key}
                      onClick={() => go(item.key)}
                      className={`group relative flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13px] font-medium transition ${
                        active
                          ? "bg-indigo-500/12 text-white shadow-[inset_0_0_0_1px_rgba(99,102,241,0.35)]"
                          : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100"
                      }`}
                    >
                      {active && (
                        <span className="absolute -left-2.5 top-2 h-5 w-[3px] rounded-r-full bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.8)]" />
                      )}
                      <Icon className={`h-4 w-4 shrink-0 ${active ? "text-cyan-400" : "text-slate-500 group-hover:text-slate-200"}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="relative border-t border-white/[0.07] p-3">
          <button
            type="button"
            onClick={() => {
              void logout();
              setUser(null);
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-rose-300 transition hover:bg-rose-500/10"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        <div className="sa-noprint pointer-events-none fixed inset-x-0 top-0 h-[340px] bg-[radial-gradient(55%_60%_at_55%_0%,rgba(99,102,241,0.1),rgba(34,211,238,0.05)_55%,transparent)]" />

        <header className="sa-noprint sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-white/[0.07] bg-[#0b0d14]/85 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/[0.1] bg-white/[0.03] text-slate-300 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="relative w-full max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                type="search"
                placeholder="Search companies, models…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label="Search"
                className="h-9 w-full rounded-xl border border-white/[0.1] bg-[#090b11] pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500/70"
              />
            </div>
          </div>

          <div ref={bellRef} className="relative flex shrink-0 items-center gap-3">
            <Badge tone="cyan">
              <Shield className="h-3 w-3" /> Super Admin
            </Badge>

            <button
              type="button"
              aria-label="Notifications"
              onClick={() => setBellOpen((o) => !o)}
              className="relative grid h-8 w-8 place-items-center rounded-lg border border-white/[0.1] bg-white/[0.03] text-slate-300 transition hover:border-white/25 hover:text-white"
            >
              <Bell className="h-4 w-4" />
              {alerts.length > 0 && (
                <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 font-mono text-[10px] font-bold text-white">
                  {alerts.length}
                </span>
              )}
            </button>

            <button
              type="button"
              title={user.email}
              aria-label="Profile"
              onClick={() => go("set")}
              className="grid h-8 w-8 place-items-center rounded-full bg-indigo-500 text-xs font-bold text-white shadow-[0_0_16px_-3px_rgba(99,102,241,0.85)]"
            >
              {(user.fullName || user.email || "S").charAt(0).toUpperCase()}
            </button>

            {bellOpen && (
              <div className="absolute right-0 top-11 z-40 max-h-[70vh] w-80 overflow-auto rounded-2xl border border-white/[0.1] bg-[#11141f] shadow-2xl">
                <div className="border-b border-white/[0.07] px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Alerts ({alerts.length})
                </div>
                {alerts.length === 0 && (
                  <div className="px-4 py-6 text-center text-xs text-slate-500">All clear.</div>
                )}
                <div className="divide-y divide-white/[0.06]">
                  {alerts.map((a) => (
                    <button
                      type="button"
                      key={a.id}
                      onClick={() => go(a.to)}
                      className="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-white/[0.04]"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white">{a.title}</p>
                        <p className="mt-0.5 text-xs text-slate-400">{a.detail}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="relative mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {view === "dash" && (
            <Dashboard
              companies={companies}
              scope={scope}
              setScope={setScope}
              q={q}
              email={user.email}
              onProfile={() => go("set")}
              onError={fail}
              onRefresh={refreshAll}
            />
          )}
          {view === "co" && (
            <Companies
              companies={companies}
              q={q}
              onChanged={refreshAll}
              onRemoved={handleCompanyRemoved}
              onError={fail}
              notify={notify}
            />
          )}
          {view === "cat" && <Catalog companies={companies} q={q} notify={notify} />}
          {view === "set" && (
            <Settings user={user} onUpdated={(u) => setUser(u)} onError={fail} notify={notify} />
          )}
          {overview?.timestampUtc && (
            <p className="mt-6 font-mono text-[11px] text-slate-500">
              Last synced: {fmtTime(overview.timestampUtc)}
            </p>
          )}
        </main>
      </div>

      {toastEl}
    </div>
  );
}
