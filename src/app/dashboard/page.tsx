"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  DashboardSummary,
  getDashboardSummary,
  sightingImageUrl,
} from "../../lib/faceApi";

// Must match the real folder name under src/app
const BASE_PATH = "/facerecognition";
const REFRESH_MS = 30_000;

const fmt = (n: number) => n.toLocaleString();
const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const hourOf = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric" });

export default function DashboardPage() {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const summary = await getDashboardSummary();
        if (!cancelled) {
          setData(summary);
          setError("");
        }
      } catch (e) {
        if (!cancelled)
          setError(e instanceof Error ? e.message : "Could not load the dashboard.");
      }
    };

    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const recognized = data?.recognized24h ?? 0;
  const unknown = data?.unknown24h ?? 0;
  const total = recognized + unknown;
  const matchRate = total > 0 ? (recognized / total) * 100 : null;

  const stats = [
    {
      title: "Registered People",
      value: data ? fmt(data.registeredPeople) : "--",
      note: data ? `+${data.newPeopleThisWeek} this week` : "Loading...",
      icon: "◎",
      color: "text-blue-400",
      bg: "bg-blue-500/10",
    },
    {
      title: "Faces Recognized (24h)",
      value: data ? fmt(recognized) : "--",
      note: data ? `${data.uniquePeople24h} different people` : "Loading...",
      icon: "◉",
      color: "text-cyan-400",
      bg: "bg-cyan-500/10",
    },
    {
      title: "Unknown Faces (24h)",
      value: data ? fmt(unknown) : "--",
      note: "Snapshots kept for 24 hours",
      icon: "?",
      color: "text-amber-400",
      bg: "bg-amber-500/10",
    },
    {
      title: "Match Rate (24h)",
      value: matchRate !== null ? `${matchRate.toFixed(1)}%` : "--",
      note: data && recognized > 0
        ? `Average similarity ${(data.averageSimilarity * 100).toFixed(0)}%`
        : "No recognized faces yet",
      icon: "✓",
      color: "text-emerald-400",
      bg: "bg-emerald-500/10",
    },
  ];

  const hourly = data?.hourly ?? [];
  const maxCount = Math.max(1, ...hourly.map((h) => h.recognized + h.unknown));

  const donutBackground =
    matchRate !== null
      ? `conic-gradient(#3b82f6 0 ${matchRate}%, #fbbf24 ${matchRate}% 100%)`
      : "#1e293b";

  return (
    <div className="min-h-screen bg-[#0b1425] p-6 lg:p-8">
      {/* Heading */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1  className="text-[40px] font-bold text-white">
            Face Recognition Overview
          </h1>
          <p className="text-[19px] mt-1 text-sm text-slate-400">
            Monitor facial recognition activity and registered identities.
          </p>
        </div>
        
      </div>

      {error && (
        <p className="mb-5 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </p>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <div
            key={stat.title}
            className="rounded-xl border border-slate-800 bg-[#111c30] p-5"
          >
            <div className="flex items-center justify-between">
              <p className=" text-[20px] text-sm text-slate-400">{stat.title}</p>
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-lg text-lg ${stat.bg} ${stat.color}`}
              >
                {stat.icon}
              </div>
            </div>
            <h2 className="text-[23px]mt-4 text-2xl font-bold text-white">{stat.value}</h2>
            <p className=" text-[19px]mt-2 text-sm text-slate-500">{stat.note}</p>
          </div>
        ))}
      </div>

      {/* Chart + match rate */}
      <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-[#111c30] p-6 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className=" text-[20px] font-semibold text-white">Recognition Activity</h2>
              <p className="mt-1 text-sm text-slate-400">
                Snapshots saved per hour
              </p>
            </div>
            <span className="rounded-lg border border-slate-700 bg-[#0b1425] px-3 py-2 text-sm text-slate-300">
              Last 24 hours
            </span>
          </div>

          <div className=" text-[27px]mt-8 flex h-48 items-end justify-between gap-1 border-b border-slate-800 px-2">
            {hourly.map((h) => {
              const sum = h.recognized + h.unknown;
              const height = sum > 0 ? Math.max(4, (sum / maxCount) * 100) : 0;
              return (
                <div
                  key={h.hour}
                  title={`${hourOf(h.hour)}: ${h.recognized} recognized, ${h.unknown} unknown`}
                  className="flex h-full flex-1 items-end"
                >
                  <div
                    style={{ height: `${height}%` }}
                    className="flex w-full flex-col overflow-hidden rounded-t-md"
                  >
                    <div style={{ flex: h.unknown }} className="bg-amber-400/80  text-[45px]" />
                    <div style={{ flex: h.recognized }} className="bg-blue-500/80" />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-2 flex justify-between gap-1 px-2">
            {hourly.map((h, i) => (
              <span
                key={h.hour}
                className="flex-1 text-center text-[10px] text-slate-500"
              >
                {i % 4 === 0 ? hourOf(h.hour) : ""}
              </span>
            ))}
          </div>

          <div className="mt-4 flex gap-4 text-xs text-slate-400">
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-blue-500" /> Recognized
            </span>
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-400" /> Unknown
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111c30] p-6">
          <h2 className="font-semibold text-white">Match Rate</h2>
          <p className="mt-1 text-xs text-slate-500">Recognized vs unknown faces</p>

          <div className="mt-6 flex justify-center">
            <div
              style={{ background: donutBackground }}
              className="flex h-36 w-36 items-center justify-center rounded-full"
            >
              <div className="flex h-28 w-28 items-center justify-center rounded-full bg-[#111c30]">
                <div className="text-center">
                  <p className="text-2xl font-bold text-white">
                    {matchRate !== null ? `${matchRate.toFixed(1)}%` : "--"}
                  </p>
                  <p className="text-[10px] text-slate-500">Match rate</p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            {[
              { label: "Recognized", value: recognized, color: "bg-blue-500" },
              { label: "Unknown", value: unknown, color: "bg-amber-400" },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${item.color}`} />
                  <span className="text-xs text-slate-400">{item.label}</span>
                </div>
                <span className="text-xs font-semibold text-white">
                  {data ? fmt(item.value) : "--"}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent activity */}
      <div className="mt-6 overflow-hidden rounded-xl border border-slate-800 bg-[#111c30]">
        <div className="flex items-center justify-between border-b border-slate-800 p-5">
          <div>
            <h2 className="text-[34px]font-semibold text-white">
              Recent Recognition Activity
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Latest saved face snapshots
            </p>
          </div>
          <Link
            href={`${BASE_PATH}/history`}
            className="text-xs text-blue-400 hover:text-blue-300"
          >
            View All →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#0b1425] text-xs text-slate-500">
              <tr>
                <th className=" text-[16px] px-5 py-4 font-medium">Person</th>
                <th className="text-[16px] px-5 py-4 font-medium">Time</th>
                <th className="text-[16px] px-5 py-4 font-medium">Source</th>
                <th className="text-[16px] px-5 py-4 font-medium">Similarity</th>
                <th className="text-[16px] px-5 py-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {!data || data.recent.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-500">
                    {data
                      ? "No activity in the last 24 hours."
                      : "Loading..."}
                  </td>
                </tr>
              ) : (
                data.recent.map((a) => {
                  const isUnknown = a.employeeId === "UNKNOWN";
                  return (
                    <tr key={a.id} className="transition hover:bg-slate-800/40">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={sightingImageUrl(a.id)}
                            alt={a.name}
                            className="h-9 w-9 rounded-full bg-[#0b1425] object-cover"
                          />
                          <div>
                            <p className=" text-[20px] font-medium text-white">
                              {isUnknown ? "Unknown Person" : a.name}
                            </p>
                            {!isUnknown && (
                              <p className="font-mono text-[16px] text-slate-500">
                                {a.employeeId}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className=" text-[18px] px-5 py-4 text-slate-400">{timeOf(a.seenAt)}</td>
                      <td className=" text-[18px] px-5 py-4 text-slate-400">{a.source}</td>
                      <td className=" text-[18px] px-5 py-4 text-slate-400">
                        {(a.similarity * 100).toFixed(1)}%
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs ${
                            isUnknown
                              ? "bg-amber-500/10 text-amber-400"
                              : "bg-emerald-500/10 text-emerald-400"
                          }`}
                        >
                          {isUnknown ? "Unknown" : "Recognized"}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}