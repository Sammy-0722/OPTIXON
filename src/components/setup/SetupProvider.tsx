"use client";

import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { errorMessage, getSetup } from "@/lib/setup/api";
import { frontierStep } from "@/lib/setup/progress";
import { EMPTY_STATE } from "@/lib/setup/types";
import type { Camera, SetupState } from "@/lib/setup/types";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5015";

interface Ctx {
  state: SetupState;
  /** Same object as `state`. Some components read it as `setup`. */
  setup: SetupState;
  /** Always an array. */
  cameras: Camera[];
  /** Always an array. Loaded from GET /api/FaceRecognition/people. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  people: any[];
  /** false until the client has mounted AND the first load has settled. */
  hydrated: boolean;
  frontier: number;
  loadError: string;
  /** Refetch setup and people. */
  refresh: () => Promise<SetupState | null>;
  /** Apply a setup payload returned by a mutation, or refetch when the mutation returned none. */
  sync: (next: SetupState | null) => Promise<SetupState | null>;
}

const SetupContext = createContext<Ctx | null>(null);

export function SetupProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SetupState>(EMPTY_STATE);
  const [people, setPeople] = useState<Ctx["people"]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [peopleError, setPeopleError] = useState("");
  const seq = useRef(0);

  const loadPeople = useCallback(async () => {
    try {
      const res = await fetch(`${API}/api/FaceRecognition/people`, { cache: "no-store" });
      if (!res.ok) throw new Error(`Could not load people (${res.status})`);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error("The people response is not a list.");
      setPeople(data);
      setPeopleError("");
    } catch (e) {
      setPeopleError(errorMessage(e));
    }
  }, []);

  const refresh = useCallback(async () => {
    const mine = ++seq.current;
    const peopleDone = loadPeople();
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
    } finally {
      await peopleDone;
    }
  }, [loadPeople]);

  const sync = useCallback(
    async (next: SetupState | null) => {
      if (next) {
        seq.current++; // invalidate any older in-flight refresh
        setState(next);
        setLoadError("");
        await loadPeople();
        return next;
      }
      return refresh();
    },
    [refresh, loadPeople]
  );

  // Hydration happens only after mount, so server HTML and the first client render are identical.
  useEffect(() => {
    let alive = true;
    refresh().finally(() => alive && setHydrated(true));
    return () => {
      alive = false;
    };
  }, [refresh]);

  return (
    <SetupContext.Provider
      value={{
        state,
        setup: state,
        cameras: state.cameras ?? [],
        people,
        hydrated,
        frontier: frontierStep(state),
        loadError: loadError || peopleError,
        refresh,
        sync,
      }}
    >
      {children}
    </SetupContext.Provider>
  );
}

export function useSetup() {
  const ctx = useContext(SetupContext);
  if (!ctx) throw new Error("useSetup must be used inside SetupProvider");
  return ctx;
}