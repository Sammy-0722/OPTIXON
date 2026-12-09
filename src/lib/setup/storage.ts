import { SetupState } from "./types";

// TODO: scope per user, e.g. `optixon.setup.v1:${userId}`, once real auth exists.
const KEY = "optixon.setup.v1";

export const EMPTY_STATE: SetupState = {
  company: null,
  activeModels: [],
  purchaseNote: "",
  cameras: [],
  people: [],
  alerts: null,
  activated: false,
};

export function loadSetup(): SetupState {
  if (typeof window === "undefined") return EMPTY_STATE;
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...EMPTY_STATE, ...JSON.parse(raw) } : EMPTY_STATE;
  } catch {
    return EMPTY_STATE;
  }
}

export function saveSetup(s: SetupState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage full or blocked: wizard still works in memory */
  }
}

export const resetSetup = () => {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
};

export const isSetupActivated = () => loadSetup().activated;

/** Call after login / signup succeeds. */
export const getPostAuthRoute = (): "/dashboard" | "/setup" =>
  isSetupActivated() ? "/dashboard" : "/setup";