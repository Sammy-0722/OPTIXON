/* Super Admin API client. Talks to /api/superadmin/* on AIManagement.Api. */

export type ModelId = 'face' | 'phone' | 'traffic';

export interface SuperAdminUser {
  id: string;
  email: string;
  fullName: string;
  tenantId: string;
  role: 'SuperAdmin';
}

export interface AuthResponse {
  token: string;
  expiresAt: string;
  user: SuperAdminUser;
}

export interface Overview {
  companiesCount: number;
  camerasTotal: number;
  camerasOnline: number;
  registeredPeople: number;
  recognized24h: number;
  unknown24h: number;
  timestampUtc: string;
}

export interface CompanyInfo {
  name: string;
  industry: string;
  size: string;
  country: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
}

export interface PurchaseInfo {
  models: string[];
  plan: string;
  paid: boolean;
  paidAt: string | null;
  expiresAt: string | null;
  pendingModels: string[];
  modelExpiresAt: Record<string, string>;
  note: string;
}

export interface CompanyItem {
  tenantId: string;
  company: CompanyInfo;
  purchase: PurchaseInfo;
  /** Models that are purchased AND switched on (empty until paid). */
  enabledModels: string[];
  activated: boolean;
  currentStep: number;
  updatedAt: string;
  camerasTotal: number;
  camerasOnline: number;
  registeredPeople: number;
  recognized24h: number;
  unknown24h: number;
}

export interface SetupState {
  tenantId: string;
  currentStep: number;
  activated: boolean;
  activatedAt: string | null;
  company: CompanyInfo;
  purchase: PurchaseInfo;
  enabledModels: string[];
  updatedAt: string;
}

export interface AccessUpdateBody {
  activated?: boolean;
  enabledModels?: string[];
  /** model id -> ISO UTC date, e.g. { face: "2027-01-09T23:59:59.000Z" } */
  modelExpiresAtUtc?: Record<string, string>;
}

export interface DetectionBucket {
  start: string;
  recognized: number;
  unknown: number;
}

export interface DetectionsResponse {
  granularity: 'hour' | 'day';
  companyId: string | null;
  buckets: DetectionBucket[];
}

export type HealthStatus = 'ok' | 'warn' | 'bad' | 'unknown';

export interface ServiceHealth {
  id: string;
  name: string;
  detail: string;
  status: HealthStatus;
  latencyMs: number | null;
  /** false = the backend has no source for this yet; show "no data", never a made-up number. */
  measured: boolean;
}

export interface HealthResponse {
  checkedAtUtc: string;
  services: ServiceHealth[];
}

export interface ChangeCredentialsInput {
  currentPassword: string;
  newName?: string;
  newEmail?: string;
  newPassword?: string;
}

/* ------------------------------------------------------------ basics */
export function apiBase(): string {
  const env = process.env.NEXT_PUBLIC_API_URL;
  if (env && env.trim() !== "") return env.trim().replace(/\/+$/, "");
  if (typeof window !== "undefined" && window.location?.hostname) {
    return `${window.location.protocol}//${window.location.hostname}:5015`;
  }
  return "http://localhost:5015";
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function isAuthError(e: unknown): boolean {
  return e instanceof ApiError && (e.status === 401 || e.status === 403);
}

export function errorMessage(e: unknown, fallback = 'Something went wrong.'): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

/* ----------------------------------------------------------- session */

const SESSION_KEY = 'aim_superadmin_session';

export function getSession(): AuthResponse | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as AuthResponse;
    if (new Date(s.expiresAt).getTime() <= Date.now()) {
      window.sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

function saveSession(s: AuthResponse): void {
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
  } catch {
    /* storage can be blocked; the auth cookie still works */
  }
}

export function clearSession(): void {
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

/* ----------------------------------------------------------- request */

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getSession()?.token;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${apiBase()}${path}`, {
      ...init,
      credentials: 'include',
      headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check that the API is running.');
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: unknown }).error)
        : res.statusText || 'Request failed.';
    throw new ApiError(res.status, msg);
  }
  return data as T;
}

/* --------------------------------------------------------- endpoints */

export async function login(email: string, password: string): Promise<AuthResponse> {
  const r = await request<AuthResponse>('/api/superadmin/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  saveSession(r);
  return r;
}

export async function changeCredentials(input: ChangeCredentialsInput): Promise<AuthResponse> {
  const r = await request<AuthResponse>('/api/superadmin/auth/change-credentials', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  saveSession(r); // fresh token, so the session carries on under the new details
  return r;
}

export async function logout(): Promise<void> {
  clearSession();
  try {
    await request<unknown>('/api/auth/logout', { method: 'POST' }); // clears the auth cookie
  } catch {
    /* best effort */
  }
}

export const getOverview = () => request<Overview>('/api/superadmin/overview');

export const getCompanies = () => request<CompanyItem[]>('/api/superadmin/companies');

export interface RemoveCompanyResponse {
  removed: boolean;
  tenantId: string;
  removedAtUtc: string;
  message: string;
}

export const updateCompanyAccess = (tenantId: string, body: AccessUpdateBody) =>
  request<SetupState>(`/api/superadmin/companies/${encodeURIComponent(tenantId)}/access`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });

export const removeCompany = (tenantId: string) =>
  request<RemoveCompanyResponse>(`/api/superadmin/companies/${encodeURIComponent(tenantId)}`, {
    method: 'DELETE',
  });

export const getDetections = (days: 1 | 7 | 30, companyId?: string) =>
  request<DetectionsResponse>(
    `/api/superadmin/detections?days=${days}${companyId ? `&companyId=${encodeURIComponent(companyId)}` : ''}`,
  );

export const getHealth = () => request<HealthResponse>('/api/superadmin/health');
/* ---------------------------------------------------------- catalog */

export type CatalogModelId = 'face' | 'phone' | 'traffic';

export interface CatalogItem {
  modelId: CatalogModelId;
  priceMonthly: number;
  defaultMonths: number;
  maxCameras: number;
  availableToBuy: boolean;
}

export type CatalogPatch = Partial<Omit<CatalogItem, 'modelId'>>;

export const getCatalog = () =>
  request<CatalogItem[]>('/api/superadmin/catalog', { cache: 'no-store' });

export const updateCatalogItem = (modelId: CatalogModelId, patch: CatalogPatch) =>
  request<CatalogItem>(`/api/superadmin/catalog/${encodeURIComponent(modelId)}`, {
    method: 'PUT',
    body: JSON.stringify(patch),
  });