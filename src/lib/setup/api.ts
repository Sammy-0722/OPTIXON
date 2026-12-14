import { isSetupPayload, normalizeSetup } from "./progress";
import { modelId, stepSlug } from "./types";
import type { BulkRow, Camera, Company, ModelId, Person, Plan, SetupState, StepSlug } from "./types";

function apiBase(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, "");
  }
  if (typeof window !== "undefined") {
    return `${window.location.protocol}//${window.location.hostname}:5015`;
  }
  return "http://localhost:5015";
}

const WITH_CREDENTIALS = process.env.NEXT_PUBLIC_API_CREDENTIALS === "true";

type Obj = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

export class ApiError extends Error {
  missing: StepSlug[];
  constructor(public status: number, message: string, public body: unknown) {
    super(message);
    const m = obj(body).missing;
    this.missing = (Array.isArray(m) ? m : [])
      .map((x: unknown) => stepSlug(typeof x === "object" ? obj(x).key ?? obj(x).step ?? obj(x).name : x))
      .filter((x: StepSlug | null): x is StepSlug => x !== null);
  }
}

export const errorMessage = (e: unknown, fallback = "Something went wrong. Please try again.") =>
  e instanceof Error && e.message ? e.message : fallback;

function messageFrom(data: unknown, status: number): string {
  if (typeof data === "string" && data.trim() && data.length < 300) return data.trim();
  const o = obj(data);

  // ASP.NET validation / model-binding errors: { errors: { Emails: ["..."], "$.phoneAlertSeconds": ["..."] } }
  const lines = Object.entries(obj(o.errors)).flatMap(([key, v]) => {
    const field = key.replace(/^\$\.?/, "").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
    return (Array.isArray(v) ? v : [v]).map(str).filter(Boolean).map((m) => (field ? `${field}: ${m}` : m));
  });
  const direct = [o.message, o.error, o.detail].find((x) => typeof x === "string" && x) as string | undefined;
  if (direct && lines.length) return `${direct} ${lines.join(" ")}`;
  if (direct) return direct;
  if (lines.length) return lines.join(" ");
  if (typeof o.title === "string" && o.title) return o.title;

  if (status === 401) return "Your session has expired. Please sign in again.";
  if (status === 402) return "Payment is required to continue.";
  if (status === 404) return "The requested item was not found.";
  if (status >= 500) return "The server hit an error. Please try again.";
  return `Request failed (${status}).`;
}

/** Single place to adapt auth. Bearer token from localStorage, or cookies via NEXT_PUBLIC_API_CREDENTIALS=true. */
function authToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return (
      window.localStorage.getItem("optixon_auth_token") ??
      window.localStorage.getItem("token") ??
      window.localStorage.getItem("accessToken")
    );
  } catch {
    return null;
  }
}

async function request<T = unknown>(
  path: string,
  opts: { method?: string; json?: unknown; form?: FormData } = {},
  { redirectOn401 = true }: { redirectOn401?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const token = authToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.json);
  }

  let res: Response;
  try {
    res = await fetch(`${apiBase()}${path}`, {
      method: opts.method ?? "GET",
      headers,
      body,
      credentials: WITH_CREDENTIALS ? "include" : "omit",
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.", null);
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = text; }
  }
  if (!res.ok) {
    if (res.status === 401 && redirectOn401 && typeof window !== "undefined") window.location.assign("/login");
    throw new ApiError(res.status, messageFrom(data, res.status), data);
  }
  return data as T;
}

/** Mutations may return the fresh setup payload. If they do we use it, otherwise the provider refetches. */
const maybeSetup = (raw: unknown): SetupState | null => (isSetupPayload(raw) ? normalizeSetup(raw) : null);

// ---------- Setup ----------
export async function getSetup(): Promise<SetupState> {
  return normalizeSetup(await request("/api/setup"));
}

export async function saveCompany(c: Company) {
  return maybeSetup(await request("/api/setup/company", { method: "PUT", json: c }));
}

export async function savePurchase(input: { models: ModelId[]; plan: Plan; note?: string }) {
  return maybeSetup(await request("/api/setup/purchase", { method: "PUT", json: input }));
}

export async function payPurchase() {
  return maybeSetup(await request("/api/setup/purchase/pay", { method: "POST" }));
}

/** Matches SetupController.SaveAlerts: { emails: string[], phoneAlertSeconds?: number, notifyOnUnknownFaces?: boolean } */
export async function saveAlerts(input: { emails: string[]; phoneAlertSeconds?: number; notifyOnUnknownFaces?: boolean }) {
  const payload: { emails: string[]; phoneAlertSeconds?: number; notifyOnUnknownFaces?: boolean } = {
    emails: Array.from(new Set(input.emails.map((e) => String(e).trim()).filter(Boolean))),
  };
  if (typeof input.phoneAlertSeconds === "number" && Number.isFinite(input.phoneAlertSeconds)) {
    payload.phoneAlertSeconds = Math.round(input.phoneAlertSeconds);
  }
  if (typeof input.notifyOnUnknownFaces === "boolean") payload.notifyOnUnknownFaces = input.notifyOnUnknownFaces;
  return maybeSetup(await request("/api/setup/alerts", { method: "PUT", json: payload }));
}

/** PUT /api/setup/models. Enable/disable purchased models. Returns the updated setup view. */
export async function saveEnabledModels(enabledModels: ModelId[]) {
  return maybeSetup(await request("/api/setup/models", { method: "PUT", json: { enabledModels } }));
}

/** Throws ApiError; on 400 `error.missing` lists the incomplete required steps. */
export async function activateSetup() {
  return maybeSetup(await request("/api/setup/activate", { method: "POST" }));
}

// ---------- Cameras ----------

export type CameraRecord = Camera & {
  /** Raw module ids as stored by the backend. May contain ids `modelId()` does not know (e.g. "traffic"). */
  modules?: string[];
  traffic?: unknown;
  username?: string;
  password?: string;
  [extra: string]: unknown;
};

export type SyncResult = {
  setup: SetupState | null;
  /** Human readable reasons for every camera the server refused. Empty when everything was accepted. */
  rejected: string[];
};

const newId = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `cam-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Keeps every field the server sent. Only the fields the UI relies on are normalised. */
function toCamera(x: unknown): CameraRecord {
  const o = obj(x);
  const rawModules: unknown[] = Array.isArray(o.modules) ? o.modules : Array.isArray(o.models) ? o.models : [];
  return {
    ...o,
    id: o.id == null || o.id === "" ? undefined : String(o.id),
    name: str(o.name),
    url: str(o.url ?? o.streamUrl ?? o.rtspUrl ?? o.streamURL),
    location: str(o.location),
    models: rawModules.map(modelId).filter((m: ModelId | null): m is ModelId => m !== null),
    modules: rawModules.map(str).filter(Boolean),
  };
}

/** GET /api/Cameras. `getCameras` is the name other pages import; `listCameras` is kept for the setup steps. */
export async function getCameras(): Promise<CameraRecord[]> {
  return listCameras();
}

export async function listCameras(): Promise<CameraRecord[]> {
  const raw = await request<unknown>("/api/Cameras");
  const list = Array.isArray(raw) ? raw : Array.isArray(obj(raw).cameras) ? obj(raw).cameras : Array.isArray(obj(raw).items) ? obj(raw).items : [];
  return list.map(toCamera);
}

export async function testCameraConnection(url: string): Promise<{ ok: boolean; message: string }> {
  if (!url.trim()) return { ok: false, message: "Enter a stream URL." };
  try {
    const o = obj(await request("/api/Cameras/test", { method: "POST", json: { url: url.trim(), force: true } }));
    const ok = Boolean(o.ok ?? o.success ?? o.connected ?? o.reachable ?? true);
    return { ok, message: str(o.message) || (ok ? "Connection successful." : "Could not connect to this stream.") };
  } catch (e) {
    return { ok: false, message: errorMessage(e) };
  }
}

function describeRejected(raw: unknown): string[] {
  const list: unknown[] = Array.isArray(obj(raw).rejected) ? obj(raw).rejected : [];
  return list
    .map((r) => {
      if (typeof r === "string") return r.trim();
      const e = obj(r);
      const who = str(e.name ?? e.camera ?? e.id);
      const why = str(e.reason ?? e.message ?? e.error);
      return [who, why].filter(Boolean).join(": ");
    })
    .filter(Boolean);
}

export async function syncCamerasWithResult(cameras: CameraRecord[]): Promise<SyncResult> {
  const payload = cameras.map((c) => {
    const models: string[] = (c.models ?? []).map(String);
    const unknownModules = (c.modules ?? []).filter((m) => modelId(m) === null);
    const modules = Array.from(new Set([...models, ...unknownModules]));
    return { ...c, id: c.id || newId(), models: modules, modules };
  });
  const raw = await request<unknown>("/api/CameraMonitor/sync", { method: "POST", json: payload });
  return { setup: maybeSetup(raw), rejected: describeRejected(raw) };
}

/** Backwards compatible wrapper used by the setup steps (CamerasStep). Prefer `syncCamerasWithResult`. */
export async function syncCameras(cameras: CameraRecord[]) {
  return (await syncCamerasWithResult(cameras)).setup;
}

// ---------- People ----------
/** Keeps every field the server sent and normalises the ones the UI relies on. */
function toPerson(x: unknown) {
  const o = obj(x);
  const count =
    o.photoCount ?? o.imageCount ?? o.embeddingCount ?? o.embeddingsCount ?? o.facesCount ??
    (Array.isArray(o.images) ? o.images.length : 0);
  return {
    ...o,
    employeeId: str(o.employeeId ?? o.id),
    name: str(o.name ?? o.fullName),
    photoCount: Number(count) || 0,
  };
}

/** GET /api/FaceRecognition/people. Alias of listPeople. */
export async function getPeople(): Promise<Person[]> {
  return listPeople();
}

export async function listPeople(): Promise<Person[]> {
  const raw = await request<unknown>("/api/FaceRecognition/people");
  const list = Array.isArray(raw) ? raw : Array.isArray(obj(raw).people) ? obj(raw).people : Array.isArray(obj(raw).items) ? obj(raw).items : [];
  return list.map(toPerson);
}

export async function removePerson(employeeId: string) {
  await request(`/api/FaceRecognition/people/${encodeURIComponent(employeeId)}`, { method: "DELETE" });
}

export async function registerPerson(input: { employeeId: string; name: string; files: File[] }) {
  const form = new FormData();
  form.append("employeeId", input.employeeId);
  form.append("name", input.name);
  input.files.slice(0, 5).forEach((f) => form.append("images", f, f.name));
  await request("/api/FaceRecognition/register", { method: "POST", form });
}

function rowTone(status: string): BulkRow["tone"] {
  const s = status.toLowerCase();
  if (/fail|error|invalid|reject/.test(s)) return "err";
  if (/skip|warn|partial|duplicate|exist/.test(s)) return "warn";
  return "ok";
}

export async function bulkUploadPeople(file: Blob, fileName = "people.zip"): Promise<BulkRow[]> {
  const form = new FormData();
  form.append("file", file, fileName);
  const raw = obj(await request("/api/setup/people/bulk", { method: "POST", form }));
  return (Array.isArray(raw.results) ? raw.results : []).map((x: unknown): BulkRow => {
    const o = obj(x);
    const status = str(o.status) || (o.success === false ? "failed" : "ok");
    return {
      employeeId: str(o.employeeId),
      name: str(o.name ?? o.fullName),
      status,
      tone: rowTone(status),
      warnings: (Array.isArray(o.warnings) ? o.warnings : []).map(str).filter(Boolean),
      message: str(o.message ?? o.error) || undefined,
    };
  });
}

/** POST /api/setup/new */
export async function startNewSetup() {
  return maybeSetup(await request("/api/setup/new", { method: "POST" }, { redirectOn401: false }));
}

/** GET /api/FaceRecognition/people for SetupProvider: every server field plus the normalised ones. */
export async function getPeopleRaw(): Promise<any[]> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const raw = await request<unknown>("/api/FaceRecognition/people");
  if (Array.isArray(raw)) return raw.map(toPerson);
  const o = obj(raw);
  if (Array.isArray(o.people)) return o.people.map(toPerson);
  if (Array.isArray(o.items)) return o.items.map(toPerson);
  throw new Error("The people response is not a list.");
}

// Types that pages commonly need together with these calls
export type { BulkRow, Camera, Person, SetupState } from "./types";
export const uploadPeopleBulk = bulkUploadPeople;
export const testCamera = testCameraConnection;
