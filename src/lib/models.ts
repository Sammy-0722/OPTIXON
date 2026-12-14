"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import type { OverlayBox, OverlayFrame } from "../components/DetectionOverlay";
import { recognizeStream } from "./faceApi";
import type { Detection, VideoFrame } from "./faceApi";
import { detectPhonesInStream } from "./phoneApi";
import type { PhoneBox } from "./phoneApi";

export type ModelId = "face" | "phone"|"traffic";

export type ModelDefinition = {
  id: ModelId;
  name: string;
  description: string;
  // Runs the model on the latest frame of a live stream and returns boxes to draw
  stream: (url: string) => Promise<OverlayBox[]>;
};

export const COLORS = {
  faceKnown: "#34d399",
  faceUnknown: "#fbbf24",
  phoneUse: "#ef4444",
  phoneIdle: "#fb923c",
};

export const phoneLabel = (status?: string) =>
  status === "InHand" ? "Phone in hand" : status === "InUse" ? "Phone in use" : "Phone";

export const phoneColor = (status?: string) =>
  status === "InHand" || status === "InUse" ? COLORS.phoneUse : COLORS.phoneIdle;

// ---- Results -> boxes for the overlay ----
export const faceBoxes = (detections: Detection[]): OverlayBox[] =>
  detections.map((d) => ({
    x: d.x,
    y: d.y,
    width: d.width,
    height: d.height,
    label: d.similarity !== null ? `${d.name} ${Math.round(d.similarity * 100)}%` : d.name,
    color: d.recognized ? COLORS.faceKnown : COLORS.faceUnknown,
  }));

export const phoneBoxes = (detections: PhoneBox[]): OverlayBox[] =>
  detections.map((p) => ({
    x: p.x,
    y: p.y,
    width: p.width,
    height: p.height,
    label: `${phoneLabel(p.status)} ${Math.round(p.confidence * 100)}%`,
    color: phoneColor(p.status),
  }));

// ---- Video results -> overlay layers ----
export const faceLayer = (frames?: VideoFrame[]): OverlayFrame[] =>
  (frames ?? []).map((f) => ({
    timestamp: f.timestamp,
    boxes: f.detections.map((d) => ({
      x: d.x,
      y: d.y,
      width: d.width,
      height: d.height,
      label: d.similarity !== null ? `${d.name} ${Math.round(d.similarity * 100)}%` : d.name,
      color: d.recognized ? COLORS.faceKnown : COLORS.faceUnknown,
    })),
  }));

export const phoneLayer = (frames?: VideoFrame[]): OverlayFrame[] =>
  (frames ?? []).map((f) => ({
    timestamp: f.timestamp,
    boxes: f.detections.map((d) => ({
      x: d.x,
      y: d.y,
      width: d.width,
      height: d.height,
      label: `${d.name} ${Math.round(d.confidence * 100)}%`,
      color: d.recognized ? COLORS.phoneUse : COLORS.phoneIdle,
    })),
  }));

// ---- The registry ----
export const MODELS: ModelDefinition[] = [
  {
    id: "face",
    name: "Face Recognition",
    description: "Who is in the picture",
    stream: async (url) => faceBoxes((await recognizeStream(url)).detections),
  },
  {
    id: "phone",
    name: "Phone Detection",
    description: "Phones, and whether held in hand",
    stream: async (url) => phoneBoxes((await detectPhonesInStream(url)).detections),
  },
  {
    id: "traffic",
    name: "Traffic Management",
    description: "Lanes, speed tracking, and license plates",
    stream: async () => [],
  },
];

// Which models are switched on. Kept in the browser for now; the Models page
// will call setEnabled, and later this can come from a per-customer setting.
const STORAGE_KEY = "optixon.enabledModels";
const ALL_IDS: ModelId[] = MODELS.map((m) => m.id);

const subscribeStored = () => () => {};

function readStored(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

// There is no localStorage during server rendering
const readServerStored = (): string | null => null;

function parseStored(raw: string | null): ModelId[] {
  if (!raw) return ALL_IDS;
  try {
    const ids = (JSON.parse(raw) as string[]).filter((id): id is ModelId =>
      MODELS.some((m) => m.id === id)
    );
    return ids.length > 0 ? ids : ALL_IDS;
  } catch {
    return ALL_IDS; // ignore a broken saved value
  }
}

export function useEnabledModels() {
  const raw = useSyncExternalStore(subscribeStored, readStored, readServerStored);
  // The choice made in this session. It wins over storage, so it works even when storage is blocked.
  const [chosen, setChosen] = useState<ModelId[] | null>(null);
  const stored = useMemo(() => parseStored(raw), [raw]);
  const enabled = chosen ?? stored;

  const setEnabled = (ids: ModelId[]) => {
    setChosen(ids);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
    } catch {
      // storage can be unavailable; the selection then lasts until refresh
    }
  };

  return { enabled, setEnabled };
}
// ---- Matching phones to people, and the combined result table ----

type Box = { x: number; y: number; width: number; height: number };
export type FaceLike = Box & { name: string; registered: boolean };

export const isInHand = (status?: string) => status === "InHand" || status === "InUse";

export const isFaceBox = (b: OverlayBox) =>
  b.color === COLORS.faceKnown || b.color === COLORS.faceUnknown;

export const faceFromBox = (b: OverlayBox): FaceLike => {
  const registered = b.color === COLORS.faceKnown;
  return {
    x: b.x,
    y: b.y,
    width: b.width,
    height: b.height,
    registered,
    name: registered ? (b.label ?? "").replace(/\s\d+%$/, "") : "Unknown",
  };
};

const faceFromDetection = (d: Box & { name: string; recognized: boolean }): FaceLike => ({
  x: d.x,
  y: d.y,
  width: d.width,
  height: d.height,
  registered: d.recognized,
  name: d.recognized ? d.name : "Unknown",
});

// The face nearest to the phone (within about 3 face-sizes), otherwise "Unknown"
export function matchPhone(phone: Box, faces: FaceLike[]): { name: string; registered: boolean } {
  const px = phone.x + phone.width / 2;
  const py = phone.y + phone.height / 2;

  let best: FaceLike | null = null;
  let bestDistance = Infinity;

  for (const f of faces) {
    const distance = Math.hypot(px - (f.x + f.width / 2), py - (f.y + f.height / 2));
    if (distance <= Math.max(f.width, f.height) * 3 && distance < bestDistance) {
      best = f;
      bestDistance = distance;
    }
  }

  return best
    ? { name: best.name, registered: best.registered }
    : { name: "Unknown", registered: false };
}

export type PhoneEvent = {
  name: string;
  registered: boolean;
  inHand: boolean;
  time: number;
  confidence: number;
};

type Span = { first: number; last: number; best: number; bestConfidence: number };
type Agg = { name: string; registered: boolean; all: Span; hand: Span | null };
export type Aggregate = Map<string, Agg>;

const extend = (s: Span | null, e: PhoneEvent): Span =>
  s
    ? {
        first: Math.min(s.first, e.time),
        last: Math.max(s.last, e.time),
        best: e.confidence > s.bestConfidence ? e.time : s.best,
        bestConfidence: Math.max(s.bestConfidence, e.confidence),
      }
    : { first: e.time, last: e.time, best: e.time, bestConfidence: e.confidence };

export function addEvent(agg: Aggregate, e: PhoneEvent) {
  const current = agg.get(e.name);
  agg.set(e.name, {
    name: e.name,
    registered: e.registered,
    all: extend(current?.all ?? null, e),
    hand: e.inHand ? extend(current?.hand ?? null, e) : current?.hand ?? null,
  });
}

export type ResultRow = {
  name: string;
  registered: boolean;
  inHand: boolean;
  firstSeen: number;
  lastSeen: number;
  timestamp: number;
};

// One row per person. Times come from the "phone in hand" moments when there are any.
export function toRows(agg: Aggregate): ResultRow[] {
  return [...agg.values()]
    .map((a) => {
      const s = a.hand ?? a.all;
      return {
        name: a.name,
        registered: a.registered,
        inHand: a.hand !== null,
        firstSeen: s.first,
        lastSeen: s.last,
        timestamp: s.best,
      };
    })
    .sort((a, b) => Number(b.registered) - Number(a.registered) || a.name.localeCompare(b.name));
}

type FaceDetectionLike = Box & { name: string; recognized: boolean };

export function matchImage(phones: PhoneBox[], faces: FaceDetectionLike[]) {
  const faceLikes = faces.map(faceFromDetection);
  const agg: Aggregate = new Map();

  const boxes: OverlayBox[] = phones.map((p) => {
    const m = matchPhone(p, faceLikes);
    const inHand = isInHand(p.status);
    addEvent(agg, { ...m, inHand, time: 0, confidence: p.confidence });
    return {
      x: p.x,
      y: p.y,
      width: p.width,
      height: p.height,
      label: `${m.name}: ${inHand ? "phone in hand" : "phone"} ${Math.round(p.confidence * 100)}%`,
      color: phoneColor(p.status),
    };
  });

  return { boxes, rows: toRows(agg) };
}

export function matchVideo(phoneFrames?: VideoFrame[], faceFrames?: VideoFrame[]) {
  const agg: Aggregate = new Map();
  const layer: OverlayFrame[] = [];

  for (const pf of phoneFrames ?? []) {
    // The face frame closest in time (within 1.5 s)
    let near: VideoFrame | undefined;
    let nearGap = 1.5;
    for (const ff of faceFrames ?? []) {
      const gap = Math.abs(ff.timestamp - pf.timestamp);
      if (gap <= nearGap) {
        near = ff;
        nearGap = gap;
      }
    }
    const faces = (near?.detections ?? []).map(faceFromDetection);

    const boxes: OverlayBox[] = pf.detections.map((d) => {
      const m = matchPhone(d, faces);
      const inHand = d.recognized; // the backend sets this to "held or used"
      addEvent(agg, { ...m, inHand, time: pf.timestamp, confidence: d.confidence });
      return {
        x: d.x,
        y: d.y,
        width: d.width,
        height: d.height,
        label: `${m.name}: ${inHand ? "phone in hand" : "phone"} ${Math.round(d.confidence * 100)}%`,
        color: inHand ? COLORS.phoneUse : COLORS.phoneIdle,
      };
    });

    layer.push({ timestamp: pf.timestamp, boxes });
  }

  return { layer, rows: toRows(agg) };
}