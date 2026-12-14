'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import '../../app/superadmin/superadmin.css';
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
} from '@/lib/superadmin/api';
import { companyName, fmtTime, scopeStats } from '@/lib/superadmin/derive';
import Dashboard from './Dashboard';
import Companies from './Companies';
import Catalog from './Catalog';
import Settings from './Settings';

type NavKey = 'dash' | 'co' | 'cat' | 'set';
export type Notify = (tone: 'ok' | 'bd' | 'wa', msg: string) => void;

const NAV: { section: string; items: [NavKey, string, string][] }[] = [
  { section: 'OVERVIEW', items: [['dash', '▦', 'Dashboard'], ['co', '▣', 'Companies']] },
  { section: 'MODULES', items: [['cat', '◎', 'Model catalog']] },
  { section: 'CONFIGURATION', items: [['set', '⚙', 'Settings']] },
];

function Brand() {
  return (
    <div className="lg">
      <i aria-hidden="true">o</i>
      <span>
        <b>OPTIXON</b>
        <small>VIDEO ANALYTICS</small>
      </span>
    </div>
  );
}

/* --------------------------------------------------------------- login */

function LoginScreen({ onAuthed }: { onAuthed: (u: SuperAdminUser) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const res = await login(email.trim(), password);
      if (res.user.role !== 'SuperAdmin') {
        clearSession();
        setErr('This account is not a Super Admin.');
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
    <div className="sa gate">
      <form className="lo" onSubmit={(e) => void submit(e)}>
        <Brand />
        <h2>Super admin sign in</h2>
        <p className="sub">Control models, companies and platform health.</p>

        <label>
          Email
          <input
            type="email"
            autoComplete="username"
            placeholder="admin@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>

        <label>
          Password
          <input
            type="password"
            autoComplete="current-password"
            placeholder="••••••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>

        <p className="err">{err}</p>
        <button type="submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}

/* ---------------------------------------------------------------- shell */

export default function SuperAdminApp() {
  const [mounted, setMounted] = useState(false);
  const [user, setUser] = useState<SuperAdminUser | null>(null);

  const [view, setView] = useState<NavKey>('dash');
  const [q, setQ] = useState('');
  const [scope, setScope] = useState('all');
  const [overview, setOverview] = useState<Overview | null>(null);
  const [companies, setCompanies] = useState<CompanyItem[] | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);

  const [toast, setToast] = useState<{ tone: 'ok' | 'bd' | 'wa'; msg: string } | null>(null);
  const [bellOpen, setBellOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
    const s = getSession();
    if (s?.user.role === 'SuperAdmin') setUser(s.user);
  }, []);

  const notify: Notify = useCallback((tone, msg) => {
    setToast({ tone, msg });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const fail = useCallback(
    (e: unknown) => {
      if (isAuthError(e)) {
        clearSession();
        setUser(null);
        notify('wa', 'Session expired — sign in again.');
        return;
      }
      notify('bd', errorMessage(e));
    },
    [notify],
  );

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
    void refreshAll();
    const id = setInterval(() => void refreshAll(), 10000);
    return () => clearInterval(id);
  }, [user, refreshAll]);

  if (!mounted) return <div className="sa gate" />;

  const toastEl = toast && (
    <div className="toasts">
      <div className={`toast ${toast.tone}`} role="status">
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
        <div className="sa sa-float">{toastEl}</div>
      </>
    );
  }

  const alerts: { id: string; title: string; detail: string; to: NavKey }[] = [];
  for (const h of health?.services ?? []) {
    if (h.status === 'bad' || h.status === 'warn') {
      alerts.push({ id: `svc-${h.id}`, title: `${h.name} needs attention`, detail: h.detail, to: 'dash' });
    }
  }
  scopeStats(companies ?? []).issues.forEach((issue, n) => {
    alerts.push({ id: `co-${n}`, title: companyName(issue.company), detail: issue.text, to: 'co' });
  });

  const go = (to: NavKey) => {
    setView(to);
    setBellOpen(false);
  };

  return (
    <div className="sa">
      <div className="app">
        <aside>
          <Brand />
          {NAV.map((group) => (
            <nav key={group.section} aria-label={group.section}>
              <h6>{group.section}</h6>
              {group.items.map(([key, icon, label]) => (
                <button type="button" key={key} className={view === key ? 'on' : ''} onClick={() => go(key)}>
                  <em aria-hidden="true">{icon}</em>
                  {label}
                </button>
              ))}
            </nav>
          ))}
          <div className="ft">
            <button
              type="button"
              onClick={() => {
                void logout();
                setUser(null);
              }}
            >
              <em aria-hidden="true">⎋</em>
              Sign out
            </button>
          </div>
        </aside>

        <div className="wrap">
          <header>
            <input
              type="search"
              className="srch"
              placeholder="Search companies, models…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search"
            />
            <span className="pill">Super Admin</span>
            <button type="button" className="hb" aria-label="Notifications" onClick={() => setBellOpen((o) => !o)}>
              🔔{alerts.length > 0 && <span className="bg">{alerts.length}</span>}
            </button>
            <button type="button" className="hb av" title={user.email} aria-label="Profile" onClick={() => go('set')}>
              {(user.fullName || user.email || 'S').charAt(0).toUpperCase()}
            </button>
          </header>

          {bellOpen && (
            <div className="dd">
              <div className="ddh">
                <b>Alerts ({alerts.length})</b>
              </div>
              {alerts.length === 0 && <div className="nr mu">All clear.</div>}
              {alerts.map((a) => (
                <button type="button" key={a.id} className="nbtn" onClick={() => go(a.to)}>
                  {a.title}
                  <div className="mu">{a.detail}</div>
                </button>
              ))}
            </div>
          )}

          <main>
            {view === 'dash' && (
              <Dashboard
                companies={companies}
                scope={scope}
                setScope={setScope}
                q={q}
                email={user.email}
                onProfile={() => go('set')}
                onError={fail}
                onRefresh={refreshAll}
              />
            )}
            {view === 'co' && (
              <Companies companies={companies} q={q} onChanged={refreshAll} onError={fail} notify={notify} />
            )}
            {view === 'cat' && <Catalog companies={companies} q={q} notify={notify} />}
            {view === 'set' && (
              <Settings user={user} onUpdated={(u) => setUser(u)} onError={fail} notify={notify} />
            )}
            {overview?.timestampUtc && <p className="mu">Last synced: {fmtTime(overview.timestampUtc)}</p>}
          </main>
        </div>
      </div>
      {toastEl}
    </div>
  );
}