"use client";

import type { ReactNode } from "react";
import type { Session } from "../lib/superadmin/session";
import { ghostBtn } from "./ui";

export type View = "overview" | "companies" | "credentials";

const NAV: { id: View; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "companies", label: "Companies" },
  { id: "credentials", label: "Credentials" },
];

export default function Shell({
  session,
  view,
  onView,
  onSignOut,
  children,
}: {
  session: Session;
  view: View;
  onView: (v: View) => void;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const who = session.user.fullName || session.user.email || "Super admin";

  return (
    <div className="min-h-screen bg-[#0b1220] text-slate-200 md:flex">
      <aside className="border-b border-slate-800 bg-[#101b2e] md:min-h-screen md:w-60 md:shrink-0 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between gap-3 p-4 md:block">
          <div>
            <p className="text-base font-semibold text-white">Super Admin</p>
            <p className="truncate text-xs text-slate-500">{who}</p>
          </div>
          <button onClick={onSignOut} className={`${ghostBtn} md:mt-4 md:w-full`}>
            Sign out
          </button>
        </div>

        <nav
          aria-label="Super admin sections"
          className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:pb-0"
        >
          {NAV.map((item) => (
            <button
              key={item.id}
              onClick={() => onView(item.id)}
              aria-current={view === item.id ? "page" : undefined}
              className={`whitespace-nowrap rounded-md px-3 py-2 text-left text-sm transition ${
                view === item.id
                  ? "bg-blue-500/15 font-semibold text-blue-400"
                  : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </aside>

      <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
    </div>
  );
}