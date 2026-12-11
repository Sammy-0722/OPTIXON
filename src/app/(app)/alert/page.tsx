"use client";
import Link from "next/link";
import AdminPage from "@/components/setup/admin/AdminPage";
import AlertsForm from "@/components/setup/admin/AlertsForm";
import { Card, mutedCls } from "@/components/setup/ui";
import { useModelAccess } from "@/components/setup/SetupGate";

export default function AlertsPage() {
  const { state } = useModelAccess();
  const emails = state.alerts?.emails ?? [];

  return (
    <AdminPage title="Alerts" subtitle="Choose who is told when a model raises an alert.">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <AlertsForm />
        </div>

        <div className="space-y-6">
          <Card title="Current recipients">
            {emails.length === 0 ? (
              <p className={mutedCls}>No alert email saved yet.</p>
            ) : (
              <ul className="space-y-2">
                {emails.map((e) => (
                  <li key={e} className="truncate rounded-lg border border-slate-800 bg-[#0b1425] px-3 py-2 text-sm text-slate-200">{e}</li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="How alerts work">
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-400">
              <li>Every address listed here receives alert emails. At least one is required.</li>
              <li>Phone alert delay and unknown-face alerts only appear for models you have switched on.</li>
              <li>
                To change which models are on, go to{" "}
                <Link href="/settings" className="text-blue-400 underline-offset-4 hover:underline">Settings</Link>.
              </li>
            </ul>
          </Card>
        </div>
      </div>
    </AdminPage>
  );
}