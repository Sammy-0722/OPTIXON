"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSetup } from "@/components/setup/SetupProvider";
import { STEPS } from "@/lib/setup/types";

/** /setup -> opens Company first if already activated, otherwise the current frontier step. */
export default function SetupIndexPage() {
  const router = useRouter();
  const { hydrated, frontier, state } = useSetup();

  useEffect(() => {
    if (!hydrated) return;
    const targetSlug = state.activated ? "company" : STEPS[frontier - 1]?.slug ?? "company";
    router.replace(`/setup/${targetSlug}`);
  }, [hydrated, frontier, state.activated, router]);

  return null;
}