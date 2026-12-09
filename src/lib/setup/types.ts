export type ModelId = "face" | "phone" | "traffic";
export type Plan = "monthly" | "yearly";
export type StepSlug = "company" | "purchase" | "cameras" | "people" | "alerts" | "activate";

export const STEPS: ReadonlyArray<{ n: number; slug: StepSlug; label: string }> = [
  { n: 1, slug: "company", label: "Company" },
  { n: 2, slug: "purchase", label: "Purchase" },
  { n: 3, slug: "cameras", label: "Cameras" },
  { n: 4, slug: "people", label: "People" },
  { n: 5, slug: "alerts", label: "Alerts" },
  { n: 6, slug: "activate", label: "Activate" },
];

export interface ModelDef {
  id: ModelId;
  name: string;
  description: string;
  /** Display price only. The backend is the source of truth when it charges. */
  priceMonthly: number;
}

export const MODELS: ModelDef[] = [
  { id: "face", name: "Face Recognition", description: "Identify registered employees and flag unknown faces.", priceMonthly: 4999 },
  { id: "phone", name: "Phone Detection", description: "Detect phone use in restricted or sensitive areas.", priceMonthly: 2999 },
  { id: "traffic", name: "Traffic Management", description: "Count and track vehicles and flow at entry points.", priceMonthly: 3999 },
];

export const PLANS: { id: Plan; label: string }[] = [
  { id: "monthly", label: "Monthly" },
  { id: "yearly", label: "Yearly" },
];

/** Display assumption: yearly = 10 x monthly (two months free). */
export const planPrice = (m: ModelDef, plan: Plan) => (plan === "yearly" ? m.priceMonthly * 10 : m.priceMonthly);
export const planSuffix = (plan: Plan) => (plan === "yearly" ? "/yr" : "/mo");

export const modelName = (id: string) => MODELS.find((m) => m.id === id)?.name ?? id;

export function modelId(raw: unknown): ModelId | null {
  const k = String(raw ?? "").toLowerCase().replace(/[^a-z]/g, "");
  if (k.startsWith("face")) return "face";
  if (k.startsWith("phone")) return "phone";
  if (k.startsWith("traffic")) return "traffic";
  return null;
}

export function stepSlug(raw: unknown): StepSlug | null {
  if (typeof raw === "number") return STEPS.find((s) => s.n === raw)?.slug ?? null;
  if (typeof raw !== "string") return null;
  const k = raw.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (/^[1-6]$/.test(k)) return STEPS.find((s) => s.n === Number(k))?.slug ?? null;
  const map: Record<string, StepSlug> = {
    company: "company", companyprofile: "company", profile: "company",
    purchase: "purchase", models: "purchase", plan: "purchase", payment: "purchase",
    cameras: "cameras", camera: "cameras",
    people: "people", faces: "people", facerecognition: "people",
    alerts: "alerts", alert: "alerts",
    activate: "activate", activation: "activate",
  };
  return map[k] ?? null;
}

export const formatINR = (n: number) => "₹" + new Intl.NumberFormat("en-IN").format(n);
export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

export interface Company {
  name: string;
  industry: string;
  size: string;
  country: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
}
export interface PurchaseInfo { models: ModelId[]; plan: Plan; paid: boolean }
export interface AlertSettings { emails: string[]; phoneAlertSeconds: number; notifyOnUnknownFaces: boolean }
export interface StepStatus { slug: StepSlug; done: boolean; required: boolean }

/** Normalised result of GET /api/setup. */
export interface SetupState {
  activated: boolean;
  currentStep: number;
  company: Company | null;
  purchase: PurchaseInfo | null;
  alerts: AlertSettings | null;
  steps: StepStatus[];
  missing: StepSlug[];
  cameraCount: number;
  peopleCount: number;
}

export const EMPTY_STATE: SetupState = {
  activated: false,
  currentStep: 1,
  company: null,
  purchase: null,
  alerts: null,
  steps: [],
  missing: [],
  cameraCount: 0,
  peopleCount: 0,
};

export interface Camera {
  id?: string;
  name: string;
  url: string;
  location: string;
  models: ModelId[];
}
export interface Person { employeeId: string; name: string; photoCount?: number }
export interface BulkRow {
  employeeId: string;
  name: string;
  status: string;
  tone: "ok" | "warn" | "err";
  warnings: string[];
  message?: string;
}