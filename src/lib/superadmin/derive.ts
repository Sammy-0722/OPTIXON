import type { CompanyItem, DetectionBucket, ModelId, ServiceHealth } from './api';

const DAY = 86_400_000;

/** UI constant: how many days before expiry a model is flagged. Not stored by the backend. */
export const EXPIRY_WARN_DAYS = 14;

export interface ModelDef {
  id: ModelId;
  name: string;
  desc: string;
  caps: string[];
  /** UI default for the "+N mo" starting point. Not stored by the backend. */
  defaultMonths: number;
}

export const MODELS: ModelDef[] = [
  {
    id: 'face',
    name: 'Face Recognition',
    desc: 'Recognises employees and visitors',
    caps: [
      'Live camera, image and video analysis',
      'People roster with 3 to 5 photos each',
      'One best snapshot per person',
      'Unknown faces are flagged',
    ],
    defaultMonths: 12,
  },
  {
    id: 'phone',
    name: 'Phone Detection',
    desc: 'Flags phone use on camera',
    caps: [
      'Detects a phone held in hand',
      'Alarm, alert and snapshot after the set time',
      'Works alone or with Face Recognition',
    ],
    defaultMonths: 6,
  },
  {
    id: 'traffic',
    name: 'Traffic Management',
    desc: 'Lane detection and number plate recognition',
    caps: [
      'Lane detection with plate reading',
      'Speed detection with plate reading',
      'Uses your existing calibration files',
    ],
    defaultMonths: 6,
  },
];

export const modelName = (id: string): string => MODELS.find((m) => m.id === id)?.name ?? id;

export const companyName = (c: CompanyItem): string => c.company.name || c.tenantId;

export const fmtDate = (d: Date): string =>
  d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export const matchesQuery = (c: CompanyItem, q: string): boolean => {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return [c.company.name, c.company.contactEmail, c.company.industry, c.tenantId].some((x) =>
    (x || '').toLowerCase().includes(s),
  );
};

/* ------------------------------------------------------------ models */

export interface ModelView {
  id: ModelId;
  purchased: boolean;
  enabled: boolean;
  expiry: Date | null;
  expired: boolean;
  /** purchased, switched on and not expired */
  live: boolean;
}

export function modelView(c: CompanyItem, id: ModelId, now = Date.now()): ModelView {
  const purchased = c.purchase.models.includes(id);
  const iso = purchased ? (c.purchase.modelExpiresAt?.[id] ?? c.purchase.expiresAt) : null;
  const expiry = iso ? new Date(iso) : null;
  const expired = !!expiry && expiry.getTime() <= now;
  const enabled = purchased && c.enabledModels.includes(id);
  return { id, purchased, enabled, expiry, expired, live: enabled && !expired };
}

/* ------------------------------------------------------------ issues */

export interface Issue {
  company: CompanyItem;
  tone: 'wn' | 'bd';
  text: string;
}

export function companyIssues(c: CompanyItem, now = Date.now()): Issue[] {
  const out: Issue[] = [];

  const offline = c.camerasTotal - c.camerasOnline;
  if (offline > 0) {
    out.push({ company: c, tone: 'wn', text: `${offline} camera${offline > 1 ? 's' : ''} offline` });
  }

  for (const m of MODELS) {
    const v = modelView(c, m.id, now);
    if (!v.purchased || !v.expiry) continue;
    const left = v.expiry.getTime() - now;
    if (left <= 0) {
      out.push({ company: c, tone: 'bd', text: `${m.name} expired on ${fmtDate(v.expiry)}` });
    } else if (left <= EXPIRY_WARN_DAYS * DAY) {
      out.push({ company: c, tone: 'wn', text: `${m.name} expires in ${Math.ceil(left / DAY)} days` });
    }
  }
  return out;
}

export type Tone = '' | 'ok' | 'wn' | 'bd';

export function companyStatus(c: CompanyItem, now = Date.now()): { tone: Tone; label: string } {
  if (c.purchase.models.length === 0) return { tone: '', label: 'No models' };
  if (!c.purchase.paid) return { tone: 'wn', label: 'Awaiting payment' };
  const views = MODELS.map((m) => modelView(c, m.id, now)).filter((v) => v.purchased);
  if (views.some((v) => v.expired)) return { tone: 'bd', label: 'Expired' };
  if (views.some((v) => v.expiry && v.expiry.getTime() - now <= EXPIRY_WARN_DAYS * DAY)) {
    return { tone: 'wn', label: 'Expiring soon' };
  }
  return { tone: 'ok', label: 'Active' };
}

export const stageLabel = (c: CompanyItem): string =>
  c.activated ? 'Live' : c.currentStep > 0 ? `Setup, step ${c.currentStep} of 5` : 'Not started';

export function rowHealth(issues: Issue[]): { tone: Tone; label: string } {
  if (issues.some((i) => i.tone === 'bd')) return { tone: 'bd', label: 'Critical' };
  if (issues.length > 0) return { tone: 'wn', label: 'Attention' };
  return { tone: 'ok', label: 'OK' };
}

/* ------------------------------------------------------------- stats */

export interface ScopeStats {
  companies: number;
  live: number;
  subscriptions: number;
  camerasTotal: number;
  camerasOnline: number;
  people: number;
  detections24h: number;
  issues: Issue[];
}

export function scopeStats(list: CompanyItem[], now = Date.now()): ScopeStats {
  return {
    companies: list.length,
    live: list.filter((c) => c.activated).length,
    subscriptions: list.reduce(
      (n, c) => n + MODELS.filter((m) => modelView(c, m.id, now).live).length,
      0,
    ),
    camerasTotal: list.reduce((n, c) => n + c.camerasTotal, 0),
    camerasOnline: list.reduce((n, c) => n + c.camerasOnline, 0),
    people: list.reduce((n, c) => n + c.registeredPeople, 0),
    detections24h: list.reduce((n, c) => n + c.recognized24h + c.unknown24h, 0),
    issues: list.flatMap((c) => companyIssues(c, now)),
  };
}

/* ------------------------------------------------------------- dates */

export const toDateInput = (d: Date): string => d.toISOString().slice(0, 10);

export function addMonthsToDate(dateStr: string, n: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}

/** An expiry date picked as YYYY-MM-DD lasts until the end of that day (UTC). */
export const endOfDayUtcIso = (dateStr: string): string => `${dateStr}T23:59:59.000Z`;

/* --------------------------------------------------------------- CSV */

export function buildCsv(o: {
  scopeName: string;
  periodLabel: string;
  granularity: string;
  companies: CompanyItem[];
  buckets: DetectionBucket[];
  health: ServiceHealth[];
}): string {
  const cell = (x: unknown): string => {
    let s = String(x ?? '');
    if (/^[=+\-@]/.test(s)) s = `'${s}`; // stops spreadsheet formula injection
    return `"${s.replace(/"/g, '""')}"`;
  };

  const rows: unknown[][] = [
    ['OPTIXON monitoring report', o.scopeName, o.periodLabel, new Date().toISOString()],
    [],
    ['Company', 'Tenant', 'Stage', 'Live models', 'Cameras online', 'Cameras total', 'People', 'Recognised 24h', 'Unknown 24h', 'Issues'],
    ...o.companies.map((c) => [
      companyName(c),
      c.tenantId,
      stageLabel(c),
      MODELS.filter((m) => modelView(c, m.id).live).map((m) => m.name).join('; '),
      c.camerasOnline,
      c.camerasTotal,
      c.registeredPeople,
      c.recognized24h,
      c.unknown24h,
      companyIssues(c).map((i) => i.text).join('; '),
    ]),
    [],
    [`Detections per ${o.granularity}`, 'Recognised', 'Unknown'],
    ...o.buckets.map((b) => [b.start, b.recognized, b.unknown]),
    [],
    ['Service', 'Status', 'Latency (ms)', 'Detail'],
    ...o.health.map((h) => [h.name, h.status, h.latencyMs ?? 'not measured', h.detail]),
  ];

  return rows.map((r) => r.map(cell).join(',')).join('\n');
}

export function downloadText(filename: string, text: string, mime = 'text/csv'): void {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
/* ------------------------------------------------------------ alerts */

export const fmtTime = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
};

export function hasExpiredModels(c: CompanyItem, now = Date.now()): boolean {
  return MODELS.some((m) => modelView(c, m.id, now).expired);
}
export function isCompanyAttention(c: CompanyItem, now = Date.now()): boolean {
  if (hasExpiredModels(c, now)) return true;
  if (!c.purchase.paid) return true;
  const st = companyStatus(c, now);
  return st.tone === 'wn' || st.tone === 'bd';
}