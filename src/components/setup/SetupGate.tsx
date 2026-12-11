"use client";
import { createContext, ReactNode, Suspense, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { errorMessage, getSetup, saveEnabledModels } from "@/lib/setup/api";
import { activeModels } from "@/lib/setup/progress";
import { EMPTY_STATE, modelForPath } from "@/lib/setup/types";
import type { ModelId, SetupState } from "@/lib/setup/types";

interface ModelAccess {
  state: SetupState;
  /** Paid for. */
  purchased: ModelId[];
  /** Paid for AND switched on. Use this for every gate. */
  active: ModelId[];
  isActive: (id: ModelId) => boolean;
  /** True when 2+ models are purchased, i.e. toggling makes sense. */
  canToggle: boolean;
  setEnabled: (ids: ModelId[]) => Promise<void>;
  refresh: () => Promise<void>;
  /** Apply the setup view a save returned, or refetch GET /api/setup when it returned none. */
  sync: (next: SetupState | null) => Promise<SetupState>;
}
const Ctx = createContext<ModelAccess | null>(null);

export function useModelAccess() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useModelAccess must be used inside SetupGate (dashboard layout)");
  return ctx;
}

function Inner({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<SetupState>(EMPTY_STATE);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    const next = await getSetup();
    setState(next);
  }, []);

  useEffect(() => {
    let alive = true;
    getSetup()
      .then((s) => {
        if (!alive) return;
        if (!s.activated) return router.replace("/setup");
        setState(s);
        setReady(true);
      })
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [router]);

  const sync = useCallback(async (next: SetupState | null) => {
    const fresh = next ?? (await getSetup());
    setState(fresh);
    return fresh;
  }, []);

  const purchased = state.purchase?.paid ? state.purchase.models : [];
  const active = useMemo(() => activeModels(state), [state]);

  const setEnabled = useCallback(
    async (ids: ModelId[]) => {
      const next = await saveEnabledModels(ids);
      if (next) setState(next);
      else await refresh();
    },
    [refresh]
  );

  // Route guard: a module page can only be opened when its model is paid for and enabled.
  const owner = modelForPath(pathname);
  const blocked = ready && owner !== null && !active.includes(owner);
  useEffect(() => {
    if (blocked) router.replace("/dashboard");
  }, [blocked, router]);

  const value = useMemo<ModelAccess>(
    () => ({
      state,
      purchased,
      active,
      isActive: (id) => active.includes(id),
      canToggle: purchased.length >= 2,
      setEnabled,
      refresh,
      sync,
    }),
    [state, purchased, active, setEnabled, refresh, sync]
  );

  if (error) return <div className="p-8 text-slate-400">{error}</div>;
  if (!ready || blocked) return null;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Wrap the dashboard layout's children. Redirects to the wizard until setup is activated,
 *  exposes the purchased/enabled models via useModelAccess(), and blocks modules the user hasn't bought or enabled. */
export default function SetupGate({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#070c1a]" />}>
      <Inner>{children}</Inner>
    </Suspense>
  );
}