"use client";
import Link from "next/link";
import AdminPage from "@/components/setup/admin/AdminPage";
import ModelToggles from "@/components/setup/ModelToggles";
import { Card } from "@/components/setup/ui";

export default function ModelSetupPage() {
  return (
    <AdminPage title="Model settings" subtitle="Switch your purchased models on or off.">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ModelToggles alwaysShow />
        </div>

        <Card title="Good to know">
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-400">
            <li>A model that is switched off disappears from the sidebar and can&apos;t be assigned to cameras.</li>
            <li>Switching a model off does not cancel your plan or change its expiry date.</li>
            <li>
              Need another model? Go to{" "}
              <Link href="/purchases" className="text-blue-400 underline-offset-4 hover:underline">Purchases</Link>.
            </li>
          </ul>
        </Card>
      </div>
    </AdminPage>
  );
}