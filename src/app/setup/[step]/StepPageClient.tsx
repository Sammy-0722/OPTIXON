"use client";
import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useSetup } from "@/components/setup/SetupProvider";
import { Banner } from "@/components/setup/ui";
import { panel, primaryBtn } from "@/components/setup/stepStyles";
import { STEPS } from "@/lib/setup/types";
import CompanyStep from "@/components/setup/steps/CompanyStep";
import PurchaseStep from "@/components/setup/steps/PurchaseStep";
import CamerasStep from "@/components/setup/steps/CamerasStep";
import PeopleStep from "@/components/setup/steps/PeopleStep";
import AlertsStep from "@/components/setup/steps/AlertsStep";
import ActivateStep from "@/components/setup/steps/ActivateStep";

export default function StepPageClient() {
  const { step } = useParams<{ step: string }>();
  const router = useRouter();
  const { hydrated, frontier, loadError, reload } = useSetup();
  const def = STEPS.find((s) => s.slug === step);
  const blocked = !def || def.n > frontier;

  useEffect(() => {
    if (hydrated && !loadError && blocked) router.replace(`/setup/${STEPS[frontier - 1].slug}`);
  }, [hydrated, loadError, blocked, frontier, router]);

  if (!hydrated) return null;

  if (loadError) {
    return (
      <section className={panel}>
        <Banner tone="err">{loadError}</Banner>
        <div className="mt-6">
          <button type="button" className={primaryBtn} onClick={reload}>Try again</button>
        </div>
      </section>
    );
  }

  if (blocked || !def) return null;

  // Width comes from the shell's 65vw container for every step.
  return (
    <div className="mx-auto w-full max-w-none">
      <p className="text-sm font-semibold uppercase tracking-[0.22em] text-[#2563eb]">
        Step {def.n} of {STEPS.length}
      </p>
      <h1 className="mb-8 mt-2.5 text-3xl font-bold tracking-tight text-white lg:text-4xl">{def.label}</h1>
      {def.slug === "company" && <CompanyStep />}
      {def.slug === "purchase" && <PurchaseStep />}
      {def.slug === "cameras" && <CamerasStep />}
      {def.slug === "people" && <PeopleStep />}
      {def.slug === "alerts" && <AlertsStep />}
      {def.slug === "activate" && <ActivateStep />}
    </div>
  );
}