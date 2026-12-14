"use client";

import { createContext, Fragment, ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { errorMessage, getPeopleRaw, getSetup, startNewSetup } from "@/lib/setup/api";
import { frontierStep } from "@/lib/setup/progress";
import { EMPTY_STATE } from "@/lib/setup/types";
import type { Camera, SetupState } from "@/lib/setup/types";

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
  /** Ask the server for a brand-new, empty company and switch every step to it. Resolves false on failure. */
  startNewCompany: () => Promise<boolean>;
}

const SetupContext = createContext<Ctx | null>(null);

export function SetupProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SetupState>(EMPTY_STATE);
  const [people, setPeople] = useState<Ctx["people"]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [peopleError, setPeopleError] = useState("");
  const [epoch, setEpoch] = useState(0); // bumped when a new company starts: re-mounts every step
  const seq = useRef(0);
  const peopleSeq = useRef(0);

  const loadPeople = useCallback(async () => {
    const mine = ++peopleSeq.current;
    try {
      const list = await getPeopleRaw(); // same auth/credentials as every other API call
      if (mine !== peopleSeq.current) return; // a newer load (or a company switch) superseded this one
      setPeople(list);
      setPeopleError("");
    } catch (e) {
      if (mine === peopleSeq.current) setPeopleError(errorMessage(e));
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

  const startNewCompany = useCallback(async () => {
    try {
      // Server first: only drop what is on screen once the new company really exists.
      const fresh = await startNewSetup();
      seq.current++;
      peopleSeq.current++; // anything still loading belongs to the previous company
      setState(fresh ?? EMPTY_STATE);
      setPeople([]);
      setLoadError("");
      setPeopleError("");
      setEpoch((n) => n + 1);
      if (fresh) await loadPeople();
      else await refresh();
      return true;
    } catch (e) {
      setLoadError(errorMessage(e, "Could not start a new company."));
      return false;
    }
  }, [loadPeople, refresh]);

  // Hydration happens only after mount, so server HTML and the first client render are identical.
  // The first load starts in a promise callback, so no state is set in the effect body.
  useEffect(() => {
    let alive = true;
    void Promise.resolve()
      .then(refresh)
      .finally(() => {
        if (alive) setHydrated(true);
      });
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
        startNewCompany,
      }}
    >
      {/* PurchaseStep, AlertsStep, CompanyStep and CamerasStep copy data into local state on mount; re-mounting drops it. */}
      <Fragment key={epoch}>{children}</Fragment>
    </SetupContext.Provider>
  );
}

export function useSetup() {
  const ctx = useContext(SetupContext);
  if (!ctx) throw new Error("useSetup must be used inside SetupProvider");
  return ctx;
}