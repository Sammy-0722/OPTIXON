import type { DashboardSummary } from "./faceApi";
import { apiBase, apiFetch } from "./faceApi";

// Image address for a phone snapshot, built from the same base as the API calls
export function phoneSnapshotUrl(fileName: string): string {
  return `${apiBase()}/api/dashboard/phone-snapshots/${encodeURIComponent(fileName)}`;
}

// Latest annotated traffic frame. The version number stops the browser caching it.
export function trafficSnapshotUrl(version: number): string {
  return `${apiBase()}/api/dashboard/traffic-snapshot?v=${version}`;
}

export type PhoneHourly = { hour: string; count: number };

export type PhoneSnapshot = {
  fileName: string;
  url: string;
  capturedAt: string;
};

export type PhoneSummary = {
  detections24h: number;
  latestAt: string | null;
  hourly: PhoneHourly[];
  recent: PhoneSnapshot[];
};

export type TrafficEvent = {
  id: string;
  kind: string; // "speed" | "lane"
  trackId: number;
  ts: number;
  detail: string;
};

export type TrafficHourly = { hour: string; vehicles: number; violations: number };

// Traffic numbers are per analysis session (kept in memory by the backend)
export type TrafficSummary = {
  state: string; // idle | starting | running | reconnecting | stopping | error | unavailable
  message: string | null;
  source: string | null;
  startedAt: string | null;
  framesProcessed: number;
  processingFps: number;
  vehiclesLogged: number;
  vehiclesNow: number;
  violations: number;
  speedEvents: number;
  laneEvents: number;
  plates: number;
  avgSpeed: number | null;
  hasSnapshot: boolean;
  recentEvents: TrafficEvent[];
  evidenceCount: number;
  hourly: TrafficHourly[]; // last 24 hours, oldest first
};

export type ModelKey = "face" | "phone" | "traffic";

export type ModelPlan = {
  key: ModelKey;
  name: string;
  status: "running" | "needs_setup" | "stopped";
  activeUntil: string; // yyyy-MM-dd
};

export type CameraInfo = {
  name: string;
  online: boolean;
  models: string[];
  trafficPipeline?: string | null;
  trafficCalibration?: string | null;
};

export type DashboardOverview = {
  face: DashboardSummary | null;
  faceError: string | null; // backend reason when the face summary could not be built
  phone: PhoneSummary;
  traffic: TrafficSummary;
  alertEmail: string;
  nextExpiryDays: number;
  models: ModelPlan[];
  cameras: CameraInfo[];
};

export type { DashboardSummary };

export async function getDashboardOverview(): Promise<DashboardOverview> {
  const path = "/api/dashboard/overview";
  const url = `${apiBase()}${path}`;

  let res: Response;
  try {
    res = await apiFetch(path, { cache: "no-store" });
  } catch {
    throw new Error(`Could not reach ${url}`);
  }

  if (!res.ok) {
    throw new Error(`${url} returned ${res.status}`);
  }

  return res.json();
}