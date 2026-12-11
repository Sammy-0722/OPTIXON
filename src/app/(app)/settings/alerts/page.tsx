"use client";

import AdminPage from "@/components/setup/admin/AdminPage";
import { SetupProvider } from "@/components/setup/SetupProvider";
import AlertsStep from "@/components/setup/steps/AlertsStep";

export default function SettingsAlertsPage() {
  return (
    <AdminPage title="Alerts" subtitle="Choose who gets alerts and when.">
      <SetupProvider>
        <AlertsStep isWizard={false} />
      </SetupProvider>
    </AdminPage>
  );
}