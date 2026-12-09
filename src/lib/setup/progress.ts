import { EMPTY_STATE, modelId, STEPS, stepSlug } from "./types";
import type { AlertSettings, Company, ModelId, PurchaseInfo, SetupState, StepSlug, StepStatus } from "./types";

type Obj = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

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

  return {
    activated: Boolean(s.activated ?? r.activated),
    currentStep: STEPS.find((x) => x.slug === stepSlug(s.currentStep ?? r.currentStep))?.n ?? 1,
    company,
    purchase,
    alerts,
    steps,
    missing,
    cameraCount: Number(r.cameraCount ?? s.cameraCount) || 0,
    peopleCount: Number(r.peopleCount ?? s.peopleCount) || 0,
  };
}

/** Highest step (1-based) the user may open: the first required step that is not done. */
export function frontierStep(state: SetupState): number {
  const last = STEPS.length;
  if (state.activated) return last;
  if (state.steps.length === 0) return Math.min(Math.max(state.currentStep, 1), last);
  const blocking = new Set<StepSlug>(state.missing);
  for (const s of state.steps) if (s.required && !s.done) blocking.add(s.slug);
  blocking.delete("activate");
  const ns = STEPS.filter((s) => blocking.has(s.slug)).map((s) => s.n);
  return ns.length ? Math.min(...ns) : last;
}

export function isStepDone(state: SetupState, slug: StepSlug): boolean {
  if (slug === "activate") return state.activated;
  return state.steps.find((s) => s.slug === slug)?.done ?? false;
}

export function checklist(state: SetupState) {
  return STEPS.filter((s) => s.slug !== "activate").map((s) => {
    const st = state.steps.find((x) => x.slug === s.slug);
    return { slug: s.slug, label: s.label, done: st?.done ?? false, required: st?.required ?? true };
  });
}

export const hasFace = (state: SetupState) => state.purchase?.models.includes("face") ?? false;

export { EMPTY_STATE };