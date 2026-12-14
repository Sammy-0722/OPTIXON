import { EMPTY_STATE } from "./types";
import type { SetupState } from "./types";
import { getSetup } from "./api";

// TODO: scope per user, e.g. `optixon.setup.v2:${userId}`, once real auth exists.
// v2: the SetupState shape changed, so old v1 data is ignored.
const KEY = "optixon.setup.v2";

export { EMPTY_STATE };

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
export const getPostAuthRoute = async (): Promise<"/dashboard" | "/setup"> =>
  (await getSetup()).activated ? "/dashboard" : "/setup";