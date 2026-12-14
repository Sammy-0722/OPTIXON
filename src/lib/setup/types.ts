export type ModelId = "face" | "phone" | "traffic";
export type Plan = "monthly" | "yearly";
export type StepSlug = "company" | "purchase" | "cameras" | "people" | "alerts" | "activate";

/** Wizard order. "people" is only shown when Face Recognition is active (see visibleSteps in progress.ts). */
export const STEPS: ReadonlyArray<{ n: number; slug: StepSlug; label: string }> = [
  { n: 1, slug: "company", label: "Company" },
  { n: 2, slug: "purchase", label: "Purchase" },
  { n: 3, slug: "people", label: "People" },
  { n: 4, slug: "cameras", label: "Cameras" },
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

/** UUID v4 that also works on plain http:// LAN addresses, where crypto.randomUUID does not exist. */
export function newId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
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
export interface PurchaseInfo {
  models: ModelId[];            // paid-for models (before payment: the current selection)
  plan: Plan;
  paid: boolean;
  pendingModels: ModelId[];     // add-ons chosen after payment, waiting to be paid
  note: string;                 // optional message for the super admin
  paidAt: string | null;
  expiresAt: string | null;     // earliest expiry
  modelExpiresAt: Partial<Record<ModelId, string>>;
}
export interface AlertSettings { emails: string[]; phoneAlertSeconds: number; notifyOnUnknownFaces: boolean }
export interface StepStatus { slug: StepSlug; done: boolean; required: boolean }

/** Normalised result of GET /api/setup. */
export interface SetupState {
  activated: boolean;
  currentStep: number;
  company: Company | null;
  purchase: PurchaseInfo | null;
  alerts: AlertSettings | null;
  /** Models the user switched on. null = backend did not send it, which means "all purchased models". */
  enabledModels: ModelId[] | null;
  steps: StepStatus[];
  missing: StepSlug[];
  cameraCount: number;
  peopleCount: number;
  /** Cameras if the backend includes them in /api/setup, otherwise []. The camera list itself comes from GET /api/Cameras. */
  cameras: Camera[];
}

export const EMPTY_STATE: SetupState = {
  activated: false,
  currentStep: 1,
  company: null,
  purchase: null,
  alerts: null,
  enabledModels: null,
  steps: [],
  missing: [],
  cameraCount: 0,
  peopleCount: 0,
  cameras: [],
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

/**
 * Dashboard route for each model module. These match the sidebar MODULES hrefs.
 * The sidebar filter, the route guard, the dashboard links and the cameras selector all read this one map.
 */
export const MODULE_ROUTES: Record<ModelId, string> = {
  face: "/facerecognition",
  phone: "/phone-detection",
  traffic: "/Traffic-Management",
};

/** Which model owns this path (e.g. "/traffic-management/live" -> "traffic"), or null for non-module pages. Case-insensitive. */
export function modelForPath(path: string): ModelId | null {
  const p = path.toLowerCase();
  for (const [id, route] of Object.entries(MODULE_ROUTES) as [ModelId, string][]) {
    const r = route.toLowerCase();
    if (p === r || p.startsWith(r + "/")) return id;
  }
  return null;
}

export const INDUSTRIES = ["Manufacturing", "Retail", "Healthcare", "Education", "Logistics", "Hospitality", "Banking & Finance", "Real Estate", "Other"];
export const COMPANY_SIZES = ["1-10", "11-50", "51-200", "201-500", "501-1000", "1000+"];