"use client";

import { useEffect, useRef, useState } from "react";
import { OverlayBox, OverlayImage } from "./DetectionOverlay";
import {
  MODELS,
  ModelId,
  phoneBoxes,
  faceBoxes,
  isInHand,
  isFaceBox,
  faceFromBox,
  matchPhone,
  addEvent,
  toRows,
  Aggregate,
  ResultRow,
  COLORS,
} from "../lib/models";
import { detectPhonesInStream } from "../lib/phoneApi";
import { recognizeStream } from "../lib/faceApi";

// ---- Settings ----
const LIMIT_SECONDS = 20; // phone in hand this long (with a person) -> alert
const GRACE_MS = 5000; // the timer survives a gap this short
const LOST_AFTER_MS = 12000; // a phone not seen this long is forgotten
const HAND_HOLD_MS = 4000;
const IMPROVE_MARGIN = 0.02; // a new frame must beat the old one by this much to replace it

// ---- API base + auth (same fallback as lib/setup/api.ts) ----
// NEXT_PUBLIC_API_URL when set, otherwise the page's own host on port 5015.
const getApiBase = (): string => {
  const env = process.env.NEXT_PUBLIC_API_URL;
  if (env && env.trim() !== "") return env.trim().replace(/\/+$/, "");
  if (typeof window !== "undefined" && window.location?.hostname) {
    return `${window.location.protocol}//${window.location.hostname}:5015`;
  }
  return "http://localhost:5015";
};

// Same token the rest of the app sends (lib/setup/api.ts stores it as "optixon_auth_token").
// The other names are only fallbacks.
const TOKEN_KEYS = [
  "optixon_auth_token",
  "token",
  "accessToken",
  "access_token",
  "authToken",
  "jwt",
];
const getAuthHeaders = (): Record<string, string> => {
  if (typeof window === "undefined") return {};
  try {
    for (const k of TOKEN_KEYS) {
      const raw = window.localStorage.getItem(k);
      if (!raw) continue;
      const token = raw.replace(/^"+|"+$/g, "").replace(/^Bearer\s+/i, "").trim();
      if (token) return { Authorization: `Bearer ${token}` };
    }
  } catch {
    // localStorage can be blocked; the request is then sent without a token
  }
  return {};
};

// ---- Simple phone tracker ----
type Box = { x: number; y: number; width: number; height: number };
type Track = {
  id: number;
  box: Box;
  firstSeen: number;
  lastSeen: number;
  handSince: number | null;
  lastQualified: number;
  alerted: boolean;
  vx: number; // speed in px per ms
  vy: number;
};
type PersonRow = { name: string; first: number; last: number; best: number };

// One snapshot per person (or per untracked phone). Replaced only by a better frame.
type Snap = {
  key: string; // person name, or "phone-<trackId>" when no face is known
  name: string;
  frame: string; // base64 jpeg
  boxes: OverlayBox[];
  score: number;
  at: number; // when this version was captured
  saved: boolean;
};

const iou = (a: Box, b: Box) => {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.width * a.height + b.width * b.height - inter;
  return union <= 0 ? 0 : inter / union;
};

// Matches this poll's detections to existing tracks. Returns the track id of each detection.
// Strong tracker: predicts motion, widens its search while a phone is missing,
// and compares size, so a phone keeps its id through flicker, movement and gaps.
function updateTracks(
  tracks: Track[],
  dets: Box[],
  now: number,
  nextId: { current: number },
): { tracks: Track[]; ids: number[] } {
  const cx = (b: Box) => b.x + b.width / 2;
  const cy = (b: Box) => b.y + b.height / 2;
  const area = (b: Box) => Math.max(1, b.width * b.height);

  const pairs: { d: number; t: number; score: number }[] = [];

  dets.forEach((d, di) =>
    tracks.forEach((t, ti) => {
      // 1. Predict where this track's phone should be now
      const dt = Math.max(1, now - t.lastSeen);
      const lead = Math.min(dt, 1500);
      const px = cx(t.box) + t.vx * lead;
      const py = cy(t.box) + t.vy * lead;
      const predicted: Box = {
        x: px - t.box.width / 2,
        y: py - t.box.height / 2,
        width: t.box.width,
        height: t.box.height,
      };

      // 2. Gate: the search radius grows the longer the track has been missing
      const size = Math.max(t.box.width, t.box.height, d.width, d.height);
      const gate = Math.max(40, size * (1.5 + (dt / 1000) * 1.5));
      const dist = Math.hypot(cx(d) - px, cy(d) - py);
      if (dist > gate) return;

      // 3. Size must be similar (a phone does not suddenly change size)
      const sizeSim =
        Math.min(area(d), area(t.box)) / Math.max(area(d), area(t.box));
      if (sizeSim < 0.2) return;

      // 4. Combined score: closeness + overlap + size
      const closeness = 1 - dist / gate;
      const overlap = Math.max(iou(d, predicted), iou(d, t.box));
      pairs.push({
        d: di,
        t: ti,
        score: 0.4 * closeness + 0.35 * overlap + 0.25 * sizeSim,
      });
    }),
  );

  pairs.sort((a, b) => b.score - a.score);

  const ids: number[] = new Array(dets.length).fill(-1);
  const usedTrack = new Set<number>();

  // 5. Best pairs first; each detection and each track is used once
  for (const p of pairs) {
    if (ids[p.d] !== -1 || usedTrack.has(p.t)) continue;

    const t = tracks[p.t];
    const d = dets[p.d];
    const dt = Math.max(1, now - t.lastSeen);

    // Update speed (smoothed). After a long gap the old speed is not trusted.
    if (dt < 1500) {
      t.vx = 0.5 * t.vx + 0.5 * ((cx(d) - cx(t.box)) / dt);
      t.vy = 0.5 * t.vy + 0.5 * ((cy(d) - cy(t.box)) / dt);
    } else {
      t.vx = 0;
      t.vy = 0;
    }

    // Smooth the box so one noisy detection does not throw the track off
    t.box = {
      x: 0.45 * d.x + 0.55 * t.box.x,
      y: 0.45 * d.y + 0.55 * t.box.y,
      width: 0.45 * d.width + 0.55 * t.box.width,
      height: 0.45 * d.height + 0.55 * t.box.height,
    };
    t.lastSeen = now;

    ids[p.d] = t.id;
    usedTrack.add(p.t);
  }

  // 6. Anything still unmatched is a genuinely new phone
  dets.forEach((d, di) => {
    if (ids[di] !== -1) return;
    const id = nextId.current++;
    tracks.push({
      id,
      box: d,
      firstSeen: now,
      lastSeen: now,
      handSince: null,
      lastQualified: 0,
      alerted: false,
      vx: 0,
      vy: 0,
    });
    ids[di] = id;
  });
  for (let i = tracks.length - 1; i >= 0; i--) {
    for (let j = 0; j < i; j++) {
      if (iou(tracks[i].box, tracks[j].box) > 0.5) {
        tracks.splice(i, 1);
        break;
      }
    }
  }

  // 7. Forget tracks that stayed unseen too long
  return {
    tracks: tracks.filter((t) => now - t.lastSeen <= LOST_AFTER_MS),
    ids,
  };
}

// ---- Tables ----
export function ResultTable({
  rows,
  fmt,
  fmtRange,
}: {
  rows: ResultRow[];
  fmt: (n: number) => string;
  fmtRange?: (n: number) => string;
}) {
  const range = fmtRange ?? fmt;

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-800">
      <table className="w-full min-w-[560px] text-left text-xs">
        <thead className="bg-[#172338] text-slate-400">
          <tr>
            <th className="p-3 text-xs">Name</th>
            <th className="p-3 text-xs">Phone in hand</th>
            <th className="p-3 text-xs">First seen</th>
            <th className="p-3 text-xs">Last seen</th>
            <th className="p-3 text-xs">Timestamp</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={5} className="p-6 text-center text-slate-500">
                No phones were detected.
              </td>
            </tr>
          ) : (
            rows.map((r) => (
              <tr key={r.name} className="border-t border-slate-800">
                <td className="p-3">
                  <span
                    className={
                      r.registered ? "text-emerald-400" : "text-amber-400"
                    }
                  >
                    {r.name}
                  </span>
                </td>
                <td className="p-3">
                  <span
                    className={r.inHand ? "text-red-400" : "text-slate-400"}
                  >
                    {r.inHand ? "Yes" : "No"}
                  </span>
                </td>
                <td className="p-3 text-slate-300">{range(r.firstSeen)}</td>
                <td className="p-3 text-slate-300">{range(r.lastSeen)}</td>
                <td className="p-3 text-slate-300">{fmt(r.timestamp)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

type ObjectRow = { object: string; first: number; last: number };

export function ObjectTable({
  rows,
  fmt,
}: {
  rows: ObjectRow[];
  fmt: (n: number) => string;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-800">
      <table className="w-full min-w-[400px] text-left text-xs">
        <thead className="bg-[#172338] text-slate-400">
          <tr>
            <th className="p-3 text-xs">Object detected</th>
            <th className="p-3 text-xs">First seen</th>
            <th className="p-3 text-xs">Last seen</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={3} className="p-6 text-center text-slate-500">
                No objects detected.
              </td>
            </tr>
          ) : (
            rows.map((r) => (
              <tr key={r.object} className="border-t border-slate-800">
                <td className="p-3 text-orange-400">{r.object}</td>
                <td className="p-3 text-slate-300">{fmt(r.first)}</td>
                <td className="p-3 text-slate-300">{fmt(r.last)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

type ServerState = {
  status: string;
  error?: string | null;
  phonesInHand: number;
  heldSeconds: number;
  bestVersion: number;
  // Best snapshots from the server, one per person (each has a "key" used by /best?key=)
  shots?: Record<string, unknown>[];
  alerts: { at: string; snapshotUrl?: string | null }[];
  people: {
    employeeId: string;
    name: string;
    similarity: number;
    firstSeen: string;
    lastSeen: string;
    present: boolean;
  }[];
};

const clock = (ms: number) => new Date(ms).toLocaleTimeString();

// ---- Snapshot playlist (one entry per person, like a YouTube playlist) ----
function SnapshotPlaylist({
  snaps,
  selectedKey,
  onSelect,
  emptyText,
}: {
  snaps: Snap[];
  selectedKey: string | null;
  onSelect: (k: string) => void;
  emptyText: string;
}) {
  if (snaps.length === 0) {
    return (
      <p className="flex min-h-[260px] items-center justify-center rounded-xl border border-dashed border-slate-700 bg-[#101b2e] p-6 text-center text-sm text-slate-500">
        {emptyText}
      </p>
    );
  }

  // Pinned snapshot if the user clicked one, otherwise the newest person
  const current =
    snaps.find((s) => s.key === selectedKey) ?? snaps[snaps.length - 1];

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#101b2e] p-1.5 [&>*]:!w-full [&_img]:!h-auto [&_img]:!w-full [&_img]:!max-h-none [&_img]:!max-w-none">
        <OverlayImage
          src={`data:image/jpeg;base64,${current.frame}`}
          boxes={current.boxes}
        />
      </div>
      <p className="text-sm font-semibold text-slate-200">{current.name}</p>

      <ul className="max-h-[360px] space-y-2 overflow-y-auto pr-1">
        {snaps.map((s) => (
          <li key={s.key}>
            <button
              onClick={() => onSelect(s.key)}
              className={`flex w-full items-center gap-3 rounded-lg border p-2 text-left transition ${
                s.key === current.key
                  ? "border-blue-500 bg-blue-500/10"
                  : "border-slate-800 bg-[#101b2e] hover:border-slate-600"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`data:image/jpeg;base64,${s.frame}`}
                alt={s.name}
                className="h-14 w-24 shrink-0 rounded object-cover"
              />
              <div className="min-w-0">
                <p className="truncate text-sm text-slate-200">{s.name}</p>
                <p className="text-xs text-slate-500">
                  {clock(s.at)} · {Math.round(Math.min(s.score, 1) * 100)}%
                </p>
              </div>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Plays a loud alarm (about 4 seconds) using the browser's audio, no sound file needed
function playAlarm() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const ctx = new AudioCtx();

    const BEEPS = 6; // number of beeps
    const BEEP_LENGTH = 0.5; // seconds each beep sounds
    const GAP = 0.65; // seconds from the start of one beep to the next
    const VOLUME = 1; // 0 to 1 (1 is the maximum)

    // Compressor keeps the sound loud without distorting it
    const compressor = ctx.createDynamicsCompressor();
    compressor.connect(ctx.destination);

    for (let i = 0; i < BEEPS; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime + i * GAP;

      osc.type = "sawtooth";
      // Alternate two pitches so it sounds like an alarm
      osc.frequency.value = i % 2 === 0 ? 880 : 660;

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(VOLUME, t + 0.03);
      gain.gain.setValueAtTime(VOLUME, t + BEEP_LENGTH - 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + BEEP_LENGTH);

      osc.connect(gain);
      gain.connect(compressor);
      osc.start(t);
      osc.stop(t + BEEP_LENGTH + 0.02);
    }

    setTimeout(() => void ctx.close(), (BEEPS * GAP + 1) * 1000);
  } catch {
    // sound is optional; ignore if the browser blocks it
  }
}

export default function MultiLiveStream({
  modelIds,
  url,
  onUrlChange,
  cameraName,
  autoStart,
  popup,
  viewOnly,
  cameraId,
}: {
  modelIds: ModelId[];
  url: string;
  onUrlChange: (value: string) => void;
  cameraName?: string;
  autoStart?: boolean;
  popup?: boolean;
  viewOnly?: boolean;
  cameraId?: string;
}) {
  const [streamSrc, setStreamSrc] = useState("");
  const [layers, setLayers] = useState<Record<string, OverlayBox[]>>({});
  const [error, setError] = useState("");
  const [personRows, setPersonRows] = useState<ResultRow[]>([]);
  const [objectRows, setObjectRows] = useState<ObjectRow[]>([]);
  const [timer, setTimer] = useState<{ name: string; seconds: number } | null>(
    null,
  );
  const [alertText, setAlertText] = useState("");
  const [savedFile, setSavedFile] = useState("");
  const [saveError, setSaveError] = useState("");
  const [noFrame, setNoFrame] = useState(false);

  const sessionRef = useRef(0);
  const layersRef = useRef<Record<string, OverlayBox[]>>({});
  const aggRef = useRef<Aggregate>(new Map());
  const objectsRef = useRef<Map<number, { first: number; last: number }>>(
    new Map(),
  );
  const tracksRef = useRef<Track[]>([]);
  const nextIdRef = useRef(1);

  // One snapshot per person: key -> Snap
  const snapsRef = useRef<Map<string, Snap>>(new Map());
  const [snaps, setSnaps] = useState<Snap[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const running = streamSrc !== "";

  const faceOn = modelIds.includes("face");
  const phoneOnly = modelIds.includes("phone") && !faceOn;
  const lastFrameRef = useRef(0);
  const [peopleRows, setPeopleRows] = useState<PersonRow[]>([]);
  const peopleRef = useRef<Map<string, PersonRow>>(new Map());
  const [viewCounts, setViewCounts] = useState<Record<string, number>>({});

  const setLayer = (id: string, boxes: OverlayBox[]) => {
    layersRef.current = { ...layersRef.current, [id]: boxes };
    setLayers(layersRef.current);
  };

  // Adds a person's snapshot, or replaces it ONLY if the new one is better.
  // Other people's snapshots are never touched.
  const offerSnap = (
    key: string,
    name: string,
    frame: string,
    boxes: OverlayBox[],
    score: number,
    opts?: { force?: boolean; saved?: boolean },
  ) => {
    const prev = snapsRef.current.get(key);
    if (prev && !opts?.force && score <= prev.score + IMPROVE_MARGIN)
      return false;

    snapsRef.current.set(key, {
      key,
      name,
      frame,
      boxes,
      score,
      at: Date.now(),
      saved: opts?.saved ?? false,
    });
    // Map keeps insertion order, so the list order stays stable (first come, first listed)
    setSnaps([...snapsRef.current.values()]);
    return true;
  };

  // Saves one snapshot (plain image) once
  const saveSnap = async (snap: Snap) => {
    if (snap.saved) return;
    snap.saved = true;

    try {
      const response = await fetch(
        `${getApiBase()}/api/PhoneDetection/save-snapshot`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64: snap.frame,
            boxes: snap.boxes.map((b) => ({
              x: Math.round(b.x),
              y: Math.round(b.y),
              width: Math.round(b.width),
              height: Math.round(b.height),
              label: b.label ?? "",
              color: b.color ?? "",
            })),
          }),
        },
      );

      if (response.ok) {
        setSavedFile((await response.json()).fileName);
        setSaveError("");
      } else {
        setSaveError(
          `Save failed (${response.status}): ${await response.text()}`,
        );
      }
    } catch (e) {
      setSaveError(
        `Save failed: ${e instanceof Error ? e.message : "network error"}`,
      );
    }
  };

  // Saves every snapshot that is not saved yet
  const saveBest = async () => {
    for (const s of snapsRef.current.values()) await saveSnap(s);
  };

  const stop = () => {
    sessionRef.current++;
    setStreamSrc("");
    layersRef.current = {};
    setLayers({});
    setTimer(null);
    void saveBest();
  };

  const runLoop = async (id: ModelId, link: string, session: number) => {
    const model = MODELS.find((m) => m.id === id);
    if (!model) return;

    while (sessionRef.current === session) {
      try {
        if (id === "phone") {
          const askFrame = Date.now() - lastFrameRef.current > 1500;
          const result = await detectPhonesInStream(link, askFrame);
          if (sessionRef.current !== session) break;
          if (result.frameBase64) lastFrameRef.current = Date.now();

          const now = Date.now();
          const dets = result.detections;

          const faceBoxesNow = faceOn
            ? (layersRef.current["face"] ?? []).filter(isFaceBox)
            : [];
          const faces = faceBoxesNow.map(faceFromBox);
          const personMode = faceOn && faces.length > 0;

          // Tracker: the same phone keeps the same id between polls
          const tracked = updateTracks(tracksRef.current, dets, now, nextIdRef);
          tracksRef.current = tracked.tracks;

          const qualified = new Set<number>();
          const phones: OverlayBox[] = [];
          let alertName = "";
          let alertKey = "";
          let alertTrack = null as Track | null;
          let longest = { name: "", seconds: 0 };

          // Who is holding a phone in this poll, with the best phone confidence
          const heldPeople = new Map<string, number>(); // name -> confidence
          const heldTracks = new Map<number, number>(); // trackId -> confidence (no face case)

          phoneBoxes(dets).forEach((p, i) => {
            const d = dets[i];
            const track = tracked.tracks.find((t) => t.id === tracked.ids[i])!;

            // In hand now, or in hand a moment ago and the tracker still follows the phone
            const held =
              isInHand(d.status) ||
              (track.handSince !== null &&
                now - track.lastQualified <= HAND_HOLD_MS);

            if (!held) return; // phones that are not in a hand are ignored

            qualified.add(track.id);
            track.handSince ??= now;
            track.lastQualified = now;

            const seconds = (now - track.handSince) / 1000;
            const box = { ...p, color: COLORS.phoneUse };

            if (!personMode) {
              objectsRef.current.set(track.id, {
                first:
                  objectsRef.current.get(track.id)?.first ?? track.firstSeen,
                last: now,
              });

              heldTracks.set(track.id, d.confidence);

              // Phone-only mode: detect and snapshot, no timer, no alarm
              if (phoneOnly) {
                phones.push({ ...box, label: "Phone in hand" });
                return;
              }

              if (seconds > longest.seconds)
                longest = { name: "Phone", seconds };
              if (seconds >= LIMIT_SECONDS && !track.alerted && !alertName) {
                alertName = "Phone";
                alertKey = `phone-${track.id}`;
                alertTrack = track;
              }
              phones.push({
                ...box,
                label: `Phone in hand ${Math.floor(seconds)}s`,
              });
              return;
            }

            const m = matchPhone(d, faces);
            addEvent(aggRef.current, {
              ...m,
              inHand: true,
              time: now,
              confidence: d.confidence,
            });
            if (m.registered)
              heldPeople.set(
                m.name,
                Math.max(heldPeople.get(m.name) ?? 0, d.confidence),
              );

            if (seconds > longest.seconds) longest = { name: m.name, seconds };
            if (seconds >= LIMIT_SECONDS && !track.alerted && !alertName) {
              alertName = m.name;
              alertKey = m.name;
              alertTrack = track;
            }
            phones.push({
              ...box,
              label: `${m.name}: phone in hand ${Math.floor(seconds)}s`,
            });
          });

          // Timer resets if the phone was out of hand (or not visible) longer than the grace time
          for (const t of tracksRef.current) {
            if (
              !qualified.has(t.id) &&
              t.handSince !== null &&
              now - t.lastQualified > GRACE_MS
            ) {
              t.handSince = null;
              t.alerted = false;
            }
          }

          // Keep the box on screen for 1.5 s after a held phone stops being detected
          const seenIds = new Set(tracked.ids);
          const ghosts =
            phones.length > 0
              ? []
              : tracksRef.current
                  .filter(
                    (t) =>
                      t.handSince !== null &&
                      !seenIds.has(t.id) &&
                      now - t.lastSeen <= 1500,
                  )
                  .sort((a, b) => b.lastSeen - a.lastSeen)
                  .slice(0, 1)
                  .map((t) => ({
                    x: t.box.x,
                    y: t.box.y,
                    width: t.box.width,
                    height: t.box.height,
                    label: "Phone in hand (tracking)",
                    color: COLORS.phoneUse,
                  }));

          setLayer("phone", [...phones, ...ghosts]);
          setTimer(
            longest.seconds > 0
              ? { name: longest.name, seconds: longest.seconds }
              : null,
          );

          if (personMode && phones.length > 0)
            setPersonRows(toRows(aggRef.current));
          if (!personMode && phones.length > 0) {
            setObjectRows(
              [...objectsRef.current.entries()].map(([trackId, v]) => ({
                object: `Phone in hand #${trackId}`,
                first: v.first,
                last: v.last,
              })),
            );
          }

          // ---- Snapshot logic: one entry per person ----
          const frame = result.frameBase64;

          if (askFrame && phones.length > 0 && !frame) setNoFrame(true);

          if (frame && phones.length > 0) {
            setNoFrame(false);
            const all = [...faceBoxesNow, ...phones];

            // 1) Alert frame: always becomes that person's snapshot, saved right away
            if (alertName && alertTrack) {
              alertTrack.alerted = true;
              offerSnap(alertKey, alertName, frame, all, 10, { force: true });
              const s = snapsRef.current.get(alertKey);
              if (s) void saveSnap(s);

              setAlertText(
                alertName === "Phone"
                  ? `ALERT: a phone has been in hand for ${LIMIT_SECONDS} seconds.`
                  : `ALERT: ${alertName} has had a phone in hand for ${LIMIT_SECONDS} seconds.`,
              );
              setTimeout(() => setAlertText(""), 8000);
              playAlarm();
            }

            // 2) Normal frames: replaced only when this person's frame is better
            if (personMode) {
              heldPeople.forEach((conf, name) =>
                offerSnap(name, name, frame, all, conf),
              );
            } else {
              heldTracks.forEach((conf, trackId) =>
                offerSnap(`phone-${trackId}`, `Phone #${trackId}`, frame, all, conf),
              );
            }
          }
        } else if (id === "face" && !modelIds.includes("phone")) {
          // Face-only camera: keep one best snapshot per person and a people table
          const data = await recognizeStream(link);
          if (sessionRef.current !== session) break;

          const faceLayerBoxes = faceBoxes(data.detections);
          setLayer("face", faceLayerBoxes);

          const now = Date.now();
          const known = data.detections.filter((d) => d.recognized);

          for (const d of known) {
            const prev = peopleRef.current.get(d.name);
            peopleRef.current.set(d.name, {
              name: d.name,
              first: prev?.first ?? now,
              last: now,
              best: Math.max(prev?.best ?? 0, d.similarity ?? 0),
            });
          }

          if (known.length > 0) {
            setPeopleRows([...peopleRef.current.values()]);

            if (data.imageBase64) {
              for (const d of known) {
                // saved: true, because the face module already stores its own snapshots
                offerSnap(
                  d.name,
                  d.name,
                  data.imageBase64,
                  faceLayerBoxes,
                  d.similarity ?? 0,
                  { saved: true },
                );
              }
            }
          }
        } else {
          const boxes = await model.stream(link);
          if (sessionRef.current !== session) break;
          setLayer(id, boxes);
        }
      } catch (e) {
        if (sessionRef.current === session) {
          setError(
            `${model.name}: ${e instanceof Error ? e.message : "failed"}`,
          );
          stop();
        }
        break;
      }

      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  };

  const start = () => {
    const link = url.trim();
    if (!link) {
      setError("Paste a stream link first.");
      return;
    }

    setError("");
    layersRef.current = {};
    setLayers({});
    aggRef.current = new Map();
    objectsRef.current = new Map();
    tracksRef.current = [];
    nextIdRef.current = 1;
    snapsRef.current = new Map();
    setSnaps([]);
    setSelectedKey(null);
    setPersonRows([]);
    peopleRef.current = new Map();
    setPeopleRows([]);
    setObjectRows([]);
    setTimer(null);
    setAlertText("");
    setSavedFile("");
    setSaveError("");
    setNoFrame(false);
    lastFrameRef.current = 0;

    const session = ++sessionRef.current;

    if (viewOnly && cameraId) {
      // No detection here: the video comes from the server with boxes already drawn.
      // An <img> cannot send an Authorization header, so first ask (with the token) for a
      // short-lived, camera-bound ticket and put that in the video URL instead of the token.
      // If the ticket cannot be had (older backend, no login), the plain URL is used as before.
      void (async () => {
        const base = `${getApiBase()}/api/CameraMonitor/${cameraId}`;
        let src = `${base}/video`;
        try {
          const t = await fetch(`${base}/video-ticket`, {
            method: "POST",
            headers: getAuthHeaders(),
          });
          if (t.ok) {
            const body = (await t.json()) as { ticket?: string };
            if (body.ticket)
              src += `?ticket=${encodeURIComponent(body.ticket)}`;
          }
        } catch {
          // fall back to the plain URL
        }
        if (sessionRef.current !== session) return; // closed while waiting
        setStreamSrc(src);
        void watch(session);
      })();
      return;
    }

    setStreamSrc(
      `${getApiBase()}/api/FaceRecognition/stream/mjpeg?url=${encodeURIComponent(link)}`,
    );

    modelIds.forEach((id) => void runLoop(id, link, session));
  };

  // View-only: the server already runs the models; this only shows its results
  const watch = async (session: number) => {
    const api = `${getApiBase()}/api/CameraMonitor/${cameraId}`;
    let lastAlert = "";
    let first = true;
    const seen = new Map<string, string>(); // shot key -> fingerprint of the last version fetched
    let delay = 1000; // normal speed; grows after each failure, resets on success

    while (sessionRef.current === session) {
      try {
        // read on every poll, so a token that appears or changes after login is picked up
        const r = await fetch(`${api}/state`, { headers: getAuthHeaders() });
        if (sessionRef.current !== session) break;

        if (!r.ok) {
          setError(
            r.status === 401 || r.status === 403
              ? "Not authorised to view this camera. Sign in again."
              : "The server is not processing this camera yet. Close and reopen in a few seconds.",
          );
          delay = Math.min(delay * 2, 30000);
        } else {
          delay = 1000;
          const s: ServerState = await r.json();
          setError(
            s.status === "offline" || s.status === "error"
              ? `Camera ${s.status}: ${s.error ?? ""}`
              : "",
          );

          const people = s.people.filter((p) => p.employeeId !== "UNKNOWN");
          setPeopleRows(
            people.map((p) => ({
              name: p.name,
              first: Date.parse(p.firstSeen),
              last: Date.parse(p.lastSeen),
              best: p.similarity,
            })),
          );
          setObjectRows(
            s.alerts.map((a, i) => ({
              object: `Phone in hand alert #${s.alerts.length - i}`,
              first: Date.parse(a.at),
              last: Date.parse(a.at),
            })),
          );
          setViewCounts({
            face: people.filter((p) => p.present).length,
            phone: s.phonesInHand,
          });
          setTimer(
            s.heldSeconds > 0
              ? { name: "Phone", seconds: s.heldSeconds }
              : null,
          );

          // A new alert: show the banner and play the sound (not for old alerts when the window opens)
          const latest = s.alerts[0]?.at ?? "";
          if (latest !== lastAlert) {
            if (!first && latest) {
              setAlertText(
                `ALERT: a phone has been in hand for ${LIMIT_SECONDS} seconds.`,
              );
              setTimeout(() => setAlertText(""), 8000);
              playAlarm();
            }
            lastAlert = latest;
          }
          first = false;

          // Snapshots: the server keeps one best shot per person (s.shots)
          // and draws the boxes on the image already.
          const toBase64 = (blob: Blob) =>
            new Promise<string>((resolve) => {
              const fr = new FileReader();
              fr.onload = () => resolve(String(fr.result).split(",")[1]);
              fr.readAsDataURL(blob);
            });
          const str = (v: unknown) =>
            typeof v === "string" && v.trim() !== "" ? v : "";

          for (const sh of s.shots ?? []) {
            const key = str(sh.key) || str(sh.Key);
            if (!key) continue;

            // If anything in the shot changed (score, time, version...), fetch the new image
            const fingerprint = JSON.stringify(sh);
            if (seen.get(key) === fingerprint) continue;

            const img = await fetch(
              `${api}/best?key=${encodeURIComponent(key)}&t=${Date.now()}`,
              { headers: getAuthHeaders() },
            );
            if (!img.ok || sessionRef.current !== session) continue;
            seen.set(key, fingerprint);

            const name =
              str(sh.name) || str(sh.label) || str(sh.title) || key;
            const score = Number(sh.similarity ?? sh.score ?? sh.confidence ?? 1);

            offerSnap(key, name, await toBase64(await img.blob()), [], score, {
              force: true,
              saved: true,
            });
          }
        }
      } catch {
        if (sessionRef.current === session) {
          setError("Cannot reach the server. Retrying...");
          delay = Math.min(delay * 2, 30000); // 2s, 4s, 8s ... up to 30s
        }
      }

      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  };

  // Start by itself when the card opens
  useEffect(() => {
    if (!autoStart || !url.trim()) return;

    // Run after the effect finishes, not inside it
    const timer = setTimeout(() => start(), 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // When the component is removed (for example the live view is closed),
  // stop the loops and save the snapshots
  useEffect(
    () => () => {
      sessionRef.current++;
      void saveBest();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const boxes = Object.values(layers).flat();

  if (popup) {
    const phoneOn = modelIds.includes("phone");
    const boxes = viewOnly ? [] : Object.values(layers).flat();

    // Makes the video and snapshot fill their space, and the tables easier to read
    const fill =
      "[&>*]:!w-full [&_img]:!h-auto [&_img]:!w-full [&_img]:!max-h-none [&_img]:!max-w-none";
    const bigTable = "[&_table]:!text-sm [&_th]:!p-3 [&_td]:!p-3";

    return (
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* Left: stream, status, results */}
        <div className="min-w-0">
          {error && (
            <p className="mb-3 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
              {error}
            </p>
          )}
          {alertText && (
            <p className="mb-3 rounded-md border border-red-500/50 bg-red-500/15 p-4 text-base font-semibold text-red-300">
              ⚠ {alertText}
            </p>
          )}

          <div
            className={`flex min-h-[420px] items-center justify-center overflow-hidden rounded-xl border border-slate-800 bg-black p-1 ${fill}`}
          >
            {running ? (
              <OverlayImage src={streamSrc} boxes={boxes} />
            ) : (
              <p className="text-sm text-slate-500">
                {error ? "The stream stopped." : "Connecting to the camera…"}
              </p>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-5 text-sm text-slate-300">
            <span className={running ? "text-emerald-400" : "text-slate-500"}>
              {running ? "● Live" : "○ Stopped"}
            </span>
            {modelIds.map((id) => (
              <span key={id}>
                {MODELS.find((m) => m.id === id)?.name}:{" "}
                {viewOnly
                  ? (viewCounts[id] ?? 0)
                  : running
                    ? (layers[id]?.length ?? 0)
                    : "--"}
              </span>
            ))}
            {running && timer && (
              <span className="text-amber-400">
                Timer: {timer.name} {Math.floor(timer.seconds)}s /{" "}
                {LIMIT_SECONDS}s
              </span>
            )}
          </div>

          <div className={`mt-6 space-y-6 ${bigTable}`}>
            {phoneOn && faceOn && (
              <div>
                <h3 className="mb-3 text-base font-semibold text-slate-200">
                  Phone in hand (with a person)
                </h3>
                <ResultTable rows={personRows} fmt={clock} />
              </div>
            )}

            {phoneOn && (
              <div>
                <h3 className="mb-3 text-base font-semibold text-slate-200">
                  {faceOn
                    ? "Phone detected (no person in frame)"
                    : "Objects detected"}
                </h3>
                <ObjectTable rows={objectRows} fmt={clock} />
              </div>
            )}

            {!phoneOn && faceOn && (
              <div>
                <h3 className="mb-3 text-base font-semibold text-slate-200">
                  People recognized
                </h3>
                <div className="overflow-x-auto rounded-lg border border-slate-800">
                  <table className="w-full min-w-[480px] text-left text-sm">
                    <thead className="bg-[#172338] text-slate-400">
                      <tr>
                        <th className="p-4">Name</th>
                        <th className="p-4">First seen</th>
                        <th className="p-4">Last seen</th>
                        <th className="p-4">Best match</th>
                      </tr>
                    </thead>
                    <tbody>
                      {peopleRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="p-6 text-center text-slate-500"
                          >
                            No registered person recognized yet.
                          </td>
                        </tr>
                      ) : (
                        peopleRows.map((r) => (
                          <tr
                            key={r.name}
                            className="border-t border-slate-800"
                          >
                            <td className="p-4 text-emerald-400">{r.name}</td>
                            <td className="p-4 text-slate-300">
                              {clock(r.first)}
                            </td>
                            <td className="p-4 text-slate-300">
                              {clock(r.last)}
                            </td>
                            <td className="p-4 text-slate-300">
                              {Math.round(r.best * 100)}%
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: snapshot playlist (one snapshot per person) */}
        <aside className="xl:sticky xl:top-0 xl:self-start">
          <h3 className="mb-3 text-base font-semibold text-slate-200">
            Best snapshots
            {savedFile && (
              <span className="ml-2 text-sm text-emerald-400">saved</span>
            )}
          </h3>

          {noFrame && (
            <p className="mb-3 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-400">
              A phone was detected but the server sent no frame. Restart the
              backend with the latest controller.
            </p>
          )}
          {saveError && (
            <p className="mb-3 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
              {saveError}
            </p>
          )}

          <SnapshotPlaylist
            snaps={snaps}
            selectedKey={selectedKey}
            onSelect={setSelectedKey}
            emptyText={
              modelIds.includes("phone")
                ? "Snapshots appear here when a phone is detected."
                : "Snapshots appear here when a registered person is recognized."
            }
          />

          <p className="mt-3 text-sm text-slate-500">
            Each person has one snapshot. It is replaced only when a better
            frame of that same person appears, and snapshots are saved when you
            close this window.
          </p>
        </aside>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-800 bg-[#172338] p-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          value={url}
          onChange={(e) => onUrlChange(e.target.value)}
          disabled={running}
          placeholder="http://192.168.1.15:8080/video  or  rtsp://user:pass@ip:554/stream"
          className="flex-1 rounded-md border border-slate-700 bg-[#18253a] px-4 py-3 text-sm text-white outline-none focus:border-blue-500 disabled:opacity-60"
        />
        {running ? (
          <button
            onClick={stop}
            className="rounded-md bg-red-600 px-3.5 py-2 text-xs font-semibold hover:bg-red-500"
          >
            Stop
          </button>
        ) : (
          <button
            onClick={start}
            className="rounded-md bg-blue-600 px-3.5 py-2 text-base font-semibold hover:bg-blue-500"
          >
            Start
          </button>
        )}
      </div>

      {error && (
        <p className="mt-3 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400">
          {error}
        </p>
      )}

      {alertText && (
        <p className="mt-3 rounded-md border border-red-500/50 bg-red-500/15 p-3 text-sm font-semibold text-red-300">
          ⚠ {alertText}
        </p>
      )}

      <div className="mt-4 flex min-h-[260px] items-center justify-center rounded-lg border border-slate-800 bg-[#101b2e] p-2">
        {running ? (
          <OverlayImage src={streamSrc} boxes={boxes} />
        ) : (
          <p className="text-sm text-slate-500">
            Paste a link and press Start.
          </p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-4 text-sm text-slate-400">
        <span
          className={
            running ? "text-emerald-400" : "text-slate-500 font-semibold"
          }
        >
          {running ? "● Live" : "○ Stopped"}
        </span>
        {modelIds.map((id) => {
          const model = MODELS.find((m) => m.id === id);
          return (
            <span key={id}>
              {model?.name}: {running ? (layers[id]?.length ?? 0) : "--"}
            </span>
          );
        })}
        {running && timer && (
          <span className="text-amber-400">
            Timer: {timer.name} {Math.floor(timer.seconds)}s / {LIMIT_SECONDS}s
          </span>
        )}
      </div>

      {modelIds.includes("phone") && (
        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div>
            <h3 className="mb-2 text-base font-semibold text-slate-300">
              Snapshots
              {savedFile && (
                <span className="ml-2 text-emerald-400">
                  saved: {savedFile}
                </span>
              )}
            </h3>

            {noFrame && (
              <p className="mb-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-400">
                A phone was detected but the server sent no frame. The backend
                is still the old version: restart it with the latest controller.
              </p>
            )}

            {saveError && (
              <p className="mb-2 rounded-md border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-400">
                {saveError}
              </p>
            )}

            <SnapshotPlaylist
              snaps={snaps}
              selectedKey={selectedKey}
              onSelect={setSelectedKey}
              emptyText="No snapshot yet. It appears here once a phone is detected."
            />
          </div>

          <div>
            {faceOn && (
              <>
                <h3 className="mb-2 text-sm font-semibold text-slate-300">
                  Phone in hand (with a person)
                </h3>
                <ResultTable rows={personRows} fmt={clock} />
              </>
            )}

            <h3 className="mb-2 mt-4 text-base font-bold text-slate-300">
              {faceOn
                ? "Phone detected (no person in frame)"
                : "Objects detected"}
            </h3>
            <ObjectTable rows={objectRows} fmt={clock} />
          </div>
        </div>
      )}
    </div>
  );
}