"use client";
import { ReactNode, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { errorMessage, getSetup } from "@/lib/setup/api";

/** Wrap the dashboard layout's children. Redirects to the wizard until the backend says setup is activated. */
export default function SetupGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [ok, setOk] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    getSetup()
      .then((s) => {
        if (!alive) return;
        if (s.activated) setOk(true);
        else router.replace("/setup");
      })
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [router]);

  if (error) return <div className="p-8 text-slate-400">{error}</div>;
  return ok ? <>{children}</> : null;
}