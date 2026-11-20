"use client";

import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL;

type Person = { employeeId: string; name: string; similarity: number; firstSeen: string; lastSeen: string; present: boolean };
type Alert = { at: string; snapshotUrl?: string | null };
type State = {
  status: string; error?: string | null; phonesInHand: number; alertActive: boolean;
  bestVersion: number; people: Person[]; alerts: Alert[];
};

const time = (s: string) => new Date(s).toLocaleTimeString();
const th = "px-4 py-3 text-left font-medium text-slate-400";
const td = "px-4 py-3";

export default function CameraViewer({ cameraId, modules }: { cameraId: string; modules: string[] }) {
  const [state, setState] = useState<State | null>(null);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const r = await fetch(`${API}/api/CameraMonitor/${cameraId}/state`);
        if (alive) setState(r.ok ? await r.json() : null);
      } catch {
        if (alive) setState(null);
      }
    };
    const first = setTimeout(tick, 0); // avoids "setState synchronously within an effect"
    const timer = setInterval(tick, 1000);
    return () => { alive = false; clearTimeout(first); clearInterval(timer); };
  }, [cameraId]);

  const base = `${API}/api/CameraMonitor/${cameraId}`;
  const face = modules.includes("face");
  const phone = modules.includes("phone");

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_460px]">
      <div className="space-y-6">
        <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-black">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${base}/video`} alt="Live" className="max-h-[78vh] min-h-[560px] w-full object-contain" />
          <span className="absolute left-4 top-4 rounded-full border border-slate-600 bg-black/60 px-4 py-1.5 text-sm">
            ● {state ? state.status : "waiting for the server…"}
          </span>
        </div>

        {!state && (
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-400">
            The server is not processing this camera yet. It picks up new cameras within a few seconds.
          </p>
        )}
        {state?.error && <p className="text-sm text-red-400">{state.error}</p>}

        {face && (
          <section className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0f1a2f]">
            <h3 className="px-4 pt-4 text-lg font-semibold">People recognized</h3>
            <table className="mt-2 w-full text-base">
              <thead><tr><th className={th}>Name</th><th className={th}>Best match</th><th className={th}>First seen</th><th className={th}>Last seen</th><th className={th}>Now</th></tr></thead>
              <tbody>
                {(state?.people ?? []).map((p) => (
                  <tr key={p.employeeId} className="border-t border-slate-800">
                    <td className={td}>{p.name}</td>
                    <td className={td}>{p.name === "Unknown" ? "-" : `${Math.round(p.similarity * 100)}%`}</td>
                    <td className={td}>{time(p.firstSeen)}</td>
                    <td className={td}>{time(p.lastSeen)}</td>
                    <td className={td}>{p.present ? "● in frame" : "left"}</td>
                  </tr>
                ))}
                {!state?.people.length && <tr><td className={`${td} text-slate-500`} colSpan={5}>No one yet</td></tr>}
              </tbody>
            </table>
          </section>
        )}

        {phone && (
          <section className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0f1a2f]">
            <div className="flex items-center justify-between px-4 pt-4">
              <h3 className="text-lg font-semibold">Phone alerts</h3>
              <span className={`rounded-full px-3 py-1 text-sm ${state?.phonesInHand ? "bg-orange-500/20 text-orange-300" : "bg-slate-700/40 text-slate-400"}`}>
                📱 {state?.phonesInHand ?? 0} in hand{state?.alertActive ? " · ALERT" : ""}
              </span>
            </div>
            <table className="mt-2 w-full text-base">
              <thead><tr><th className={th}>Time</th><th className={th}>Snapshot</th></tr></thead>
              <tbody>
                {(state?.alerts ?? []).map((a) => (
                  <tr key={a.at} className="border-t border-slate-800">
                    <td className={td}>{time(a.at)}</td>
                    <td className={td}>{a.snapshotUrl ? <a href={a.snapshotUrl} target="_blank" className="text-blue-300 underline">open</a> : "-"}</td>
                  </tr>
                ))}
                {!state?.alerts.length && <tr><td className={`${td} text-slate-500`} colSpan={2}>No alerts yet</td></tr>}
              </tbody>
            </table>
          </section>
        )}
      </div>

      <aside className="rounded-xl border border-slate-800 bg-[#0f1a2f] p-4">
        <h3 className="mb-3 text-lg font-semibold">Best snapshot</h3>
        {state && state.bestVersion > 0 ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`${base}/best?v=${state.bestVersion}`} alt="Best snapshot" className="w-full rounded-lg" />
        ) : (
          <p className="text-sm text-slate-500">Nothing detected yet.</p>
        )}
      </aside>
    </div>
  );
}