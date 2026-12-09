"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSetup } from "@/components/setup/SetupProvider";
import { STEPS } from "@/lib/setup/types";

/** /setup -> the furthest step the user is allowed to open. */
export default function SetupIndexPage() {
  const router = useRouter();
  const { hydrated, frontier, state } = useSetup();
  useEffect(() => {
    if (hydrated && !state.activated) router.replace(`/setup/${STEPS[frontier - 1].slug}`);
  }, [hydrated, frontier, state.activated, router]);
  return null;
}