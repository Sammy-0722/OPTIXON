"use client";
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { errorMessage, getSetup } from "@/lib/setup/api";
import { frontierStep } from "@/lib/setup/progress";
import { EMPTY_STATE } from "@/lib/setup/types";
import type { SetupState } from "@/lib/setup/types";

interface Ctx {
  state: SetupState;
  /** false until the client has mounted AND the first GET /api/setup has settled. */
  hydrated: boolean;
  frontier: number;
  loadError: string;
  /** Refetch GET /api/setup. */
  refresh: () => Promise<SetupState | null>;
  /** Apply a setup payload returned by a mutation, or refetch when the mutation returned none. */
  sync: (next: SetupState | null) => Promise<SetupState | null>;
}
const SetupContext = createContext<Ctx | null>(null);

export function SetupProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<SetupState>(EMPTY_STATE);
  const [hydrated, setHydrated] = useState(false);
  const [loadError, setLoadError] = useState("");
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const next = await getSetup();
      if (mine === seq.current) {
        setState(next);
        setLoadError("");
      }
      return next;
    } catch (e) {
      if (mine === seq.current) setLoadError(errorMessage(e));
      return null;
    }
  }, []);

  const sync = useCallback(
    async (next: SetupState | null) => {
      if (next) {
        seq.current++; // invalidate any older in-flight refresh
        setState(next);
        setLoadError("");
        return next;
      }
      return refresh();
    },
    [refresh]
  );

  // Hydration happens only after mount, so server HTML and the first client render are identical.
  useEffect(() => {
    let alive = true;
    refresh().finally(() => alive && setHydrated(true));
    return () => {
      alive = false;
    };
  }, [refresh]);

  useEffect(() => {
    if (hydrated && state.activated) router.replace("/dashboard");
  }, [hydrated, state.activated, router]);

  return (
    <SetupContext.Provider value={{ state, hydrated, loadError, refresh, sync, frontier: frontierStep(state) }}>
      {children}
    </SetupContext.Provider>
  );
}

export function useSetup() {
  const ctx = useContext(SetupContext);
  if (!ctx) throw new Error("useSetup must be used inside SetupProvider");
  return ctx;
}