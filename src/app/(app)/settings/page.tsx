"use client";
import Link from "next/link";
import AdminPage from "@/components/setup/admin/AdminPage";
import CompanyForm from "@/components/setup/admin/CompanyForm";
import ModelToggles from "@/components/setup/ModelToggles";
import { Card } from "@/components/setup/ui";
import { useModelAccess } from "@/components/setup/SetupGate";
import { MODULE_ROUTES } from "@/lib/setup/types";

function Shortcut({ href, title, detail }: { href: string; title: string; detail: string }) {
  return (
    <Link
      href={href}
      className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0b1425] px-4 py-3 transition hover:border-slate-600"
    >
      <span className="min-w-0">
        <span className="block font-medium text-white">{title}</span>
        <span className="block truncate text-sm text-slate-400">{detail}</span>
      </span>
      <span aria-hidden="true" className="text-slate-500">→</span>
    </Link>
  );
}

export default function SettingsPage() {
  const { state, isActive } = useModelAccess();
  const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

  return (
    <AdminPage title="Settings" subtitle="Update your company, models and shortcuts without running the setup wizard again.">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <CompanyForm />
        </div>

        <div className="space-y-6">
          <ModelToggles alwaysShow />

          <Card title="Shortcuts">
            <div className="space-y-3">
              <Shortcut href="/cameras" title="Cameras" detail={`${plural(state.cameraCount, "camera")} · add, edit or remove`} />
              {isActive("face") && (
                <Shortcut href={MODULE_ROUTES.face} title="People" detail={`${plural(state.peopleCount, "person")} registered`} />
              )}
              <Shortcut
                href="/alerts"
                title="Alerts"
                detail={`${plural(state.alerts?.emails.length ?? 0, "recipient")}`}
              />
              <Shortcut href="/purchases" title="Purchases" detail="Plan, expiry dates and extra models" />
            </div>
          </Card>
        </div>
      </div>
    </AdminPage>
  );
}