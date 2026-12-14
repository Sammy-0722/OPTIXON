"use client";

import { useEffect, useState } from "react";
import {
  errorMessage,
  getCompanies,
  getOverview,
  isAuthError,
  isModelId,
  MODEL_LABELS,
} from "../lib/superadmin/api";
import type { Overview, SuperAdminCompany } from "../lib/superadmin/api";
import {
  Badge,
  Card,
  ErrorBanner,
  formatDateTime,
  ghostBtn,
  Spinner,
  StatCard,
} from "./ui";

const REFRESH_MS = 15000;
const num = (n: number) => n.toLocaleString();

export default function OverviewView({
  token,
  onAuthError,
}: {
  token: string;
  onAuthError: () => void;
}) {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [companies, setCompanies] = useState<SuperAdminCompany[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const [o, c] = await Promise.all([getOverview(token), getCompanies(token)]);
        if (cancelled) return;
        setOverview(o);
        setCompanies(c);
        setError("");
      } catch (e) {
        if (cancelled) return;
        if (isAuthError(e)) {
          onAuthError();
          return;
        }
        setError(errorMessage(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token, tick, onAuthError]);

  // live refresh
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), REFRESH_MS);
    return () => clearInterval(id);
  }, []);

  const refresh = () => {
    setLoading(true);
    setTick((t) => t + 1);
  };

  const sorted = [...companies].sort((a, b) =>
    (a.company.name || a.tenantId).localeCompare(b.company.name || b.tenantId),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Overview</h1>
          <p className="text-xs text-slate-500">
            {overview
              ? `Updated ${formatDateTime(overview.timestampUtc)} · refreshes every ${REFRESH_MS / 1000}s`
              : "Live platform numbers"}
          </p>
        </div>
        <button onClick={refresh} disabled={loading} className={ghostBtn}>
          {loading && overview ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={refresh} />}

      {loading && !overview ? (
        <Spinner label="Loading overview..." />
      ) : overview ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
            <StatCard label="Companies" value={num(overview.companiesCount)} />
            <StatCard
              label="Cameras online"
              value={`${num(overview.camerasOnline)} / ${num(overview.camerasTotal)}`}
              hint={
                overview.camerasTotal > 0
                  ? `${Math.round((overview.camerasOnline / overview.camerasTotal) * 100)}% online`
                  : "No cameras yet"
              }
            />
            <StatCard label="Registered people" value={num(overview.registeredPeople)} />
            <StatCard label="Recognized (24h)" value={num(overview.recognized24h)} />
            <StatCard label="Unknown (24h)" value={num(overview.unknown24h)} />
          </div>

          <Card title="Company monitoring">
            <div className="overflow-x-auto rounded-lg border border-slate-800">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-[#101b2e] text-xs text-slate-400">
                  <tr>
                    <th className="p-3">Company</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Models</th>
                    <th className="p-3">Cameras</th>
                    <th className="p-3">People</th>
                    <th className="p-3">Recognized 24h</th>
                    <th className="p-3">Unknown 24h</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-slate-500">
                        No companies yet.
                      </td>
                    </tr>
                  ) : (
                    sorted.map((c) => {
                      const allOnline =
                        c.camerasTotal > 0 && c.camerasOnline === c.camerasTotal;
                      return (
                        <tr key={c.tenantId} className="border-t border-slate-800">
                          <td className="p-3">
                            <p className="text-slate-200">
                              {c.company.name || "Unnamed company"}
                            </p>
                            <p className="text-xs text-slate-500">{c.tenantId}</p>
                          </td>
                          <td className="p-3">
                            {c.activated ? (
                              <Badge tone="green">Active</Badge>
                            ) : (
                              <Badge tone="amber">Setup step {c.currentStep}</Badge>
                            )}
                          </td>
                          <td className="p-3">
                            <div className="flex flex-wrap gap-1">
                              {c.enabledModels.length === 0 ? (
                                <span className="text-slate-500">-</span>
                              ) : (
                                c.enabledModels.map((m) => (
                                  <Badge key={m} tone="blue">
                                    {isModelId(m) ? MODEL_LABELS[m] : m}
                                  </Badge>
                                ))
                              )}
                            </div>
                          </td>
                          <td
                            className={`p-3 ${
                              c.camerasTotal === 0
                                ? "text-slate-500"
                                : allOnline
                                  ? "text-emerald-400"
                                  : "text-amber-400"
                            }`}
                          >
                            {num(c.camerasOnline)} / {num(c.camerasTotal)}
                          </td>
                          <td className="p-3 text-slate-300">{num(c.registeredPeople)}</td>
                          <td className="p-3 text-slate-300">{num(c.recognized24h)}</td>
                          <td className="p-3 text-slate-300">{num(c.unknown24h)}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : null}
    </div>
  );
}