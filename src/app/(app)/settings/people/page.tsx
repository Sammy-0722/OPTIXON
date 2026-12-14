"use client";
import { SetupProvider } from "@/components/setup/SetupProvider";
import PeopleStep from "@/components/setup/steps/PeopleStep";

export default function SettingsPeoplePage() {
  return (
    <div className="mx-auto w-full  space-y-10 px-6 py-10 sm:px-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-white">People</h1>
        <p className="mt-2 text-lg text-slate-400">
          Register the people Face Recognition should know, add more, or remove them.
        </p>
      </header>

      <SetupProvider>
        <PeopleStep mode="settings" />
      </SetupProvider>
    </div>
  );
}