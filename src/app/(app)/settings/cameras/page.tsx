"use client";

import AdminPage from "@/components/setup/admin/AdminPage";
import { SetupProvider } from "@/components/setup/SetupProvider";
import CameraStep from "@/components/setup/steps/CamerasStep";

export default function SettingsCamerasPage() {
  return (
    <AdminPage title="Setup Wizard: Cameras" subtitle="Add cameras, or edit a camera to add newly bought models.">
      <SetupProvider>
        <CameraStep isWizard={false} />
      </SetupProvider>
    </AdminPage>
  );
}