import { EMPTY_STATE, modelId, STEPS, stepSlug } from "./types";
import type { AlertSettings, Camera, Company, ModelId, PurchaseInfo, SetupState, StepSlug, StepStatus } from "./types";

type Obj = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

function expiryMap(raw: unknown): Partial<Record<ModelId, string>> {
  const out: Partial<Record<ModelId, string>> = {};
  for (const [k, v] of Object.entries(obj(raw))) {
    const id = modelId(k);
    if (id && v) out[id] = str(v);
  }
  return out;
}

/** True when a response body carries a full setup payload (so it can replace local state). */
export const isSetupPayload = (raw: unknown) => Array.isArray(obj(raw).steps);

export function normalizeSetup(raw: unknown): SetupState {
  const r = obj(raw);
  const s = obj(r.state);

  const steps = (Array.isArray(r.steps) ? r.steps : [])
    .map((x: unknown): StepStatus | null => {
      const o = obj(x);
      const slug = stepSlug(o.key ?? o.step ?? o.slug ?? o.name ?? o.id);
      return slug ? { slug, done: Boolean(o.done), required: o.required === undefined ? true : Boolean(o.required) } : null;
    })
    .filter((x: StepStatus | null): x is StepStatus => x !== null);

  const missing = (Array.isArray(r.missing) ? r.missing : [])
    .map((x: unknown) => {
      const o = obj(x);
      return stepSlug(typeof x === "object" ? o.key ?? o.step ?? o.name : x);
    })
    .filter((x: StepSlug | null): x is StepSlug => x !== null);

  const c = obj(s.company ?? r.company);
  const company: Company | null = Object.keys(c).length
    ? {
        name: str(c.name),
        industry: str(c.industry),
        size: str(c.size),
        country: str(c.country),
        contactName: str(c.contactName),
        contactEmail: str(c.contactEmail),
        contactPhone: str(c.contactPhone),
      }
    : null;

  const p = obj(s.purchase ?? r.purchase);
  const purchase: PurchaseInfo | null = Object.keys(p).length
    ? {
        models: (Array.isArray(p.models) ? p.models : []).map(modelId).filter((m: ModelId | null): m is ModelId => m !== null),
        plan: /year|annual/i.test(str(p.plan)) ? "yearly" : "monthly",
        paid: Boolean(p.paid ?? p.isPaid ?? /paid|active/i.test(str(p.status))),
        pendingModels: (Array.isArray(p.pendingModels) ? p.pendingModels : []).map(modelId).filter((m: ModelId | null): m is ModelId => m !== null),
        note: str(p.note),
        paidAt: p.paidAt ? str(p.paidAt) : null,
        expiresAt: p.expiresAt ? str(p.expiresAt) : null,
        modelExpiresAt: expiryMap(p.modelExpiresAt),
      }
    : null;

  const a = obj(s.alerts ?? r.alerts);
  const alerts: AlertSettings | null = Object.keys(a).length
    ? {
        emails: Array.isArray(a.emails) ? a.emails.map(str).filter(Boolean) : str(a.emails).split(/[,;\s]+/).filter(Boolean),
        phoneAlertSeconds: Number(a.phoneAlertSeconds) > 0 ? Number(a.phoneAlertSeconds) : 10,
        notifyOnUnknownFaces: a.notifyOnUnknownFaces === undefined ? true : Boolean(a.notifyOnUnknownFaces),
      }
    : null;

  // Always an array, even when the backend sends null, an object, or nothing
  const rawCameras = r.cameras ?? s.cameras;
  const cameras: Camera[] = Array.isArray(rawCameras)
    ? rawCameras.map((x: unknown): Camera => {
        const o = obj(x);
        return {
          id: o.id == null ? undefined : String(o.id),
          name: str(o.name),
          url: str(o.url ?? o.streamUrl ?? o.rtspUrl ?? o.streamURL),
          location: str(o.location),
          models: (Array.isArray(o.models) ? o.models : []).map(modelId).filter((m: ModelId | null): m is ModelId => m !== null),
        };
      })
    : [];

  const rawEnabled = r.enabledModels ?? s.enabledModels ?? obj(s.purchase ?? r.purchase).enabledModels;
  const enabledModels = Array.isArray(rawEnabled)
    ? rawEnabled.map(modelId).filter((m: ModelId | null): m is ModelId => m !== null)
    : null;

  return {
    activated: Boolean(s.activated ?? r.activated),
    currentStep: (() => {
      const cur = s.currentStep ?? r.currentStep;
      if (typeof cur === "number") return Math.min(Math.max(Math.trunc(cur), 0), STEPS.length - 1) + 1; // backend is 0-based
      return STEPS.find((x) => x.slug === stepSlug(cur))?.n ?? 1;
    })(),
    company,
    purchase,
    alerts,
    enabledModels,
    steps,
    missing,
    cameraCount: Number(r.cameraCount ?? s.cameraCount) || 0,
    peopleCount: Number(r.peopleCount ?? s.peopleCount) || 0,
    cameras,
  };
}

/** The steps that exist for this setup, in wizard order. People only exists while Face Recognition is active. */
export function visibleSteps(state: SetupState) {
  return STEPS.filter((s) => s.slug !== "people" || hasFace(state));
}

/** The visible step after `slug` in wizard order ("activate" if there is none). */
export function nextStep(state: SetupState, slug: StepSlug): StepSlug {
  const from = STEPS.findIndex((s) => s.slug === slug);
  const visible = visibleSteps(state);
  return visible.find((s) => STEPS.indexOf(s) > from)?.slug ?? "activate";
}

/** The visible step before `slug` in wizard order ("company" if there is none). */
export function prevStep(state: SetupState, slug: StepSlug): StepSlug {
  const from = STEPS.findIndex((s) => s.slug === slug);
  const before = visibleSteps(state).filter((s) => STEPS.indexOf(s) < from);
  return before[before.length - 1]?.slug ?? "company";
}

/** Highest step the user may open: the first required step that is not done.
 *  Returns the step's `n` from STEPS (not its position among the visible steps). */
export function frontierStep(state: SetupState): number {
  const last = STEPS.length;
  if (state.activated) return last;
  if (state.steps.length === 0) {
    const n = Math.min(Math.max(state.currentStep, 1), last);
    return STEPS[n - 1].slug === "people" && !hasFace(state) ? n + 1 : n;
  }
  const blocking = new Set<StepSlug>(missingSlugs(state));
  const ns = STEPS.filter((s) => blocking.has(s.slug)).map((s) => s.n);
  return ns.length ? Math.min(...ns) : last;
}

export function isStepDone(state: SetupState, slug: StepSlug): boolean {
  if (slug === "activate") return state.activated;
  return state.steps.find((s) => s.slug === slug)?.done ?? false;
}

/** Can the user move on from this step? True when it is done, or when the backend says it isn't required
 *  (for example People when Face Recognition isn't active). Accepts a slug or the step's `n`. */
export function canProceed(state: SetupState, step: StepSlug | number): boolean {
  const slug = typeof step === "number" ? STEPS.find((s) => s.n === step)?.slug : step;
  if (!slug) return false;
  if (slug === "activate") return state.activated;
  const st = state.steps.find((x) => x.slug === slug);
  return st ? st.done || !st.required : false;
}

export function checklist(state: SetupState) {
  return visibleSteps(state).filter((s) => s.slug !== "activate").map((s) => {
    const st = state.steps.find((x) => x.slug === s.slug);
    return { slug: s.slug, label: s.label, done: st?.done ?? false, required: st?.required ?? true };
  });
}

/** Models that are paid for AND switched on. This is what gates modules, routes and camera assignment. */
export function activeModels(state: SetupState): ModelId[] {
  if (!state.purchase?.paid) return [];
  const bought = state.purchase.models;
  return state.enabledModels === null ? bought : bought.filter((m) => state.enabledModels!.includes(m));
}

export const hasFace = (state: SetupState) => activeModels(state).includes("face");

export { EMPTY_STATE };

/** When this model's plan ends. Old data without per-model dates falls back to the shared expiry. */
export const expiryFor = (p: PurchaseInfo, id: ModelId): string | null => p.modelExpiresAt[id] ?? p.expiresAt ?? null;

/** "a@x.com, b@y.com" (commas, semicolons, spaces or new lines) -> trimmed, de-duplicated list. */
export function parseEmails(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,;\s]+/)) {
    const e = part.trim();
    if (e && !seen.has(e.toLowerCase())) {
      seen.add(e.toLowerCase());
      out.push(e);
    }
  }
  return out;
}

/** Label, number and status of one step, for lists, badges and links. */
export function stepInfo(state: SetupState, slug: StepSlug) {
  const def = STEPS.find((s) => s.slug === slug);
  const st = state.steps.find((x) => x.slug === slug);
  return {
    slug,
    n: def?.n ?? 0,
    label: def?.label ?? slug,
    done: slug === "activate" ? state.activated : st?.done ?? false,
    required: st?.required ?? true,
  };
}

/** Required steps that are not finished yet (from steps[] and missing[]), in wizard order. Never includes "activate". */
export function missingSlugs(state: SetupState, extra: StepSlug[] = []): StepSlug[] {
  const out = new Set<StepSlug>([...state.missing, ...extra]);
  for (const s of state.steps) if (s.required && !s.done) out.add(s.slug);
  out.delete("activate");
  return visibleSteps(state).filter((s) => out.has(s.slug)).map((s) => s.slug);
}

/** Models that have been paid for, whether or not they are switched on. Empty until payment. */
export const paidModels = (state: SetupState): ModelId[] => (state.purchase?.paid ? state.purchase.models : []);