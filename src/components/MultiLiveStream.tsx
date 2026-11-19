"use client";

import { useEffect, useRef, useState } from "react";
import { OverlayBox, OverlayImage } from "./DetectionOverlay";
import {
  MODELS,
  ModelId,
  phoneBoxes,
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

// ---- Settings ----
const SNAP_COOLDOWN_MS = 10000;
const LIMIT_SECONDS = 20;   // phone in hand this long (with a person) -> alert
const GRACE_MS = 5000;      // the timer survives a gap this short
const LOST_AFTER_MS = 12000; // a phone not seen this long is forgotten
const HAND_HOLD_MS = 4000;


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
  snapped: boolean;
  vx: number; // speed in px per ms
  vy: number;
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
  nextId: { current: number }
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
      const sizeSim = Math.min(area(d), area(t.box)) / Math.max(area(d), area(t.box));
      if (sizeSim < 0.2) return;

      // 4. Combined score: closeness + overlap + size
      const closeness = 1 - dist / gate;
      const overlap = Math.max(iou(d, predicted), iou(d, t.box));
      pairs.push({ d: di, t: ti, score: 0.4 * closeness + 0.35 * overlap + 0.25 * sizeSim });
    })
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
      id, box: d, firstSeen: now, lastSeen: now,
      handSince: null, lastQualified: 0,
      alerted: false, snapped: false,
      vx: 0, vy: 0,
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
  return { tracks: tracks.filter((t) => now - t.lastSeen <= LOST_AFTER_MS), ids };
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
            <th className="p-3">Name</th>
            <th className="p-3">Phone in hand</th>
            <th className="p-3">First seen</th>
            <th className="p-3">Last seen</th>
            <th className="p-3">Timestamp</th>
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
                  <span className={r.registered ? "text-emerald-400" : "text-amber-400"}>
                    {r.name}
                  </span>
                </td>
                <td className="p-3">
                  <span className={r.inHand ? "text-red-400" : "text-slate-400"}>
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

export function ObjectTable({ rows, fmt }: { rows: ObjectRow[]; fmt: (n: number) => string }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-800">
      <table className="w-full min-w-[400px] text-left text-xs">
        <thead className="bg-[#172338] text-slate-400">
          <tr>
            <th className="p-3">Object detected</th>
            <th className="p-3">First seen</th>
            <th className="p-3">Last seen</th>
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

type BestSnapshot = { frame: string; boxes: OverlayBox[]; score: number };

const clock = (ms: number) => new Date(ms).toLocaleTimeString();
// Plays a short alarm (three beeps) using the browser's audio, no sound file needed
// Plays a loud alarm (about 4 seconds) using the browser's audio, no sound file needed
function playAlarm() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();

    const BEEPS = 6;        // number of beeps
    const BEEP_LENGTH = 0.5; // seconds each beep sounds
    const GAP = 0.65;       // seconds from the start of one beep to the next
    const VOLUME = 1;       // 0 to 1 (1 is the maximum)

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
}: {
  modelIds: ModelId[];
  url: string;
  onUrlChange: (value: string) => void;
}) {
  const [streamSrc, setStreamSrc] = useState("");
  const [layers, setLayers] = useState<Record<string, OverlayBox[]>>({});
  const [error, setError] = useState("");
  const [best, setBest] = useState<BestSnapshot | null>(null);
  const [personRows, setPersonRows] = useState<ResultRow[]>([]);
  const [objectRows, setObjectRows] = useState<ObjectRow[]>([]);
  const [timer, setTimer] = useState<{ name: string; seconds: number } | null>(null);
  const [alertText, setAlertText] = useState("");
  const [savedFile, setSavedFile] = useState("");
  const [saveError, setSaveError] = useState("");
  const [noFrame, setNoFrame] = useState(false);

  const sessionRef = useRef(0);
  const layersRef = useRef<Record<string, OverlayBox[]>>({});
  const aggRef = useRef<Aggregate>(new Map());
  const objectsRef = useRef<Map<number, { first: number; last: number }>>(new Map());
  const tracksRef = useRef<Track[]>([]);
  const nextIdRef = useRef(1);
  
  const bestRef = useRef<(BestSnapshot & { saved: boolean }) | null>(null);
  const running = streamSrc !== "";

  const faceOn = modelIds.includes("face");
  const phoneOnly = modelIds.includes("phone") && !faceOn;
const lastSnapRef = useRef(0);
const lastFrameRef = useRef(0);
const lastBestRef = useRef(0);

  useEffect(
    () => () => {
      sessionRef.current++;
    },
    []
  );

  const setLayer = (id: string, boxes: OverlayBox[]) => {
    layersRef.current = { ...layersRef.current, [id]: boxes };
    setLayers(layersRef.current);
  };

  // Saves the single snapshot (plain image) once
  const saveBest = async () => {
    const snap = bestRef.current;
    if (!snap || snap.saved) return;
    snap.saved = true;

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/api/PhoneDetection/save-snapshot`,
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
        }
      );

      if (response.ok) {
        setSavedFile((await response.json()).fileName);
        setSaveError("");
      } else {
        setSaveError(`Save failed (${response.status}): ${await response.text()}`);
      }
    } catch (e) {
      setSaveError(`Save failed: ${e instanceof Error ? e.message : "network error"}`);
    }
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

          const faceBoxesNow = faceOn ? (layersRef.current["face"] ?? []).filter(isFaceBox) : [];
          const faces = faceBoxesNow.map(faceFromBox);
          const personMode = faceOn && faces.length > 0;

          // Tracker: the same phone keeps the same id between polls
          const tracked = updateTracks(tracksRef.current, dets, now, nextIdRef);
          tracksRef.current = tracked.tracks;

          const qualified = new Set<number>();
          const heldDets: typeof dets = [];
          const phones: OverlayBox[] = [];
          let registeredCount = 0;
          let alertName = "";
          let alertTrack = null as Track | null;
          let longest = { name: "", seconds: 0 };

          phoneBoxes(dets).forEach((p, i) => {
            const d = dets[i];
            const track = tracked.tracks.find((t) => t.id === tracked.ids[i])!;

            // In hand now, or in hand a moment ago and the tracker still follows the phone
            const held =
              isInHand(d.status) ||
              (track.handSince !== null && now - track.lastQualified <= HAND_HOLD_MS);

            if (!held) return; // phones that are not in a hand are ignored

            heldDets.push(d);
            qualified.add(track.id);
            track.handSince ??= now;
            track.lastQualified = now;

            const seconds = (now - track.handSince) / 1000;
            const box = { ...p, color: COLORS.phoneUse };

            if (!personMode) {
              objectsRef.current.set(track.id, {
                first: objectsRef.current.get(track.id)?.first ?? track.firstSeen,
                last: now,
              });

              // Phone-only mode: detect and snapshot, no timer, no alarm
              if (phoneOnly) {
                phones.push({ ...box, label: "Phone in hand" });
                return;
              }

              if (seconds > longest.seconds) longest = { name: "Phone", seconds };
              if (seconds >= LIMIT_SECONDS && !track.alerted && !alertName) {
                alertName = "Phone";
                alertTrack = track;
              }
              phones.push({ ...box, label: `Phone in hand ${Math.floor(seconds)}s` });
              return;
            }

            const m = matchPhone(d, faces);
            addEvent(aggRef.current, { ...m, inHand: true, time: now, confidence: d.confidence });
            if (m.registered) registeredCount++;

            if (seconds > longest.seconds) longest = { name: m.name, seconds };
            if (seconds >= LIMIT_SECONDS && !track.alerted && !alertName) {
              alertName = m.name;
              alertTrack = track;
            }
            phones.push({ ...box, label: `${m.name}: phone in hand ${Math.floor(seconds)}s` });
          });

          const inHandCount = phones.length;

          // Timer resets if the phone was out of hand (or not visible) longer than the grace time
          for (const t of tracksRef.current) {
            if (!qualified.has(t.id) && t.handSince !== null && now - t.lastQualified > GRACE_MS) {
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
        .filter((t) => t.handSince !== null && !seenIds.has(t.id) && now - t.lastSeen <= 1500)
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
          setTimer(longest.seconds > 0 ? { name: longest.name, seconds: longest.seconds } : null);

          if (personMode && phones.length > 0) setPersonRows(toRows(aggRef.current));
          if (!personMode && phones.length > 0) {
            setObjectRows(
              [...objectsRef.current.entries()].map(([trackId, v]) => ({
                object: `Phone in hand #${trackId}`,
                first: v.first,
                last: v.last,
              }))
            );
          }

          // Snapshot logic
          const frame = result.frameBase64;

          if (askFrame && phones.length > 0 && !frame) setNoFrame(true);

          if (frame && phones.length > 0) {
            setNoFrame(false);
            const all = [...faceBoxesNow, ...phones];
            const top = Math.max(...heldDets.map((d) => d.confidence));
            const score = registeredCount * 100 + inHandCount * 50 + all.length * 10 + top;

            if (alertName && alertTrack) {
              alertTrack.alerted = true;
              bestRef.current = { frame, boxes: all, score: Infinity, saved: false };
              setBest({ frame, boxes: all, score });
              setAlertText(
                alertName === "Phone"
                  ? `ALERT: a phone has been in hand for ${LIMIT_SECONDS} seconds.`
                  : `ALERT: ${alertName} has had a phone in hand for ${LIMIT_SECONDS} seconds.`
              );
              setTimeout(() => setAlertText(""), 8000);
              playAlarm();
              void saveBest();
            } else if (phoneOnly) {
              const fresh = tracked.tracks.filter((t) => qualified.has(t.id) && !t.snapped);
              if (fresh.length > 0 && now - lastSnapRef.current > SNAP_COOLDOWN_MS) {
                fresh.forEach((t) => (t.snapped = true));
                lastSnapRef.current = now;
                bestRef.current = { frame, boxes: all, score, saved: false };
                setBest({ frame, boxes: all, score });
                void saveBest();
              }
            } else if (
              !bestRef.current ||
              (score > bestRef.current.score + 5 && now - lastBestRef.current > 2000)
            ) {
              lastBestRef.current = now;
              bestRef.current = { frame, boxes: all, score, saved: false };
              setBest({ frame, boxes: all, score });
            }
          }
        } else {
          const boxes = await model.stream(link);
          if (sessionRef.current !== session) break;
          setLayer(id, boxes);
        }
      } catch (e) {
        if (sessionRef.current === session) {
          setError(`${model.name}: ${e instanceof Error ? e.message : "failed"}`);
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
    bestRef.current = null;
    setBest(null);
    setPersonRows([]);
    setObjectRows([]);
    setTimer(null);
    setAlertText("");
    setSavedFile("");
    setSaveError("");
    setNoFrame(false);
    lastSnapRef.current = 0;
    lastFrameRef.current = 0;
lastBestRef.current = 0;

    const session = ++sessionRef.current;
    setStreamSrc(
      `${process.env.NEXT_PUBLIC_API_URL}/api/FaceRecognition/stream/mjpeg?url=${encodeURIComponent(link)}`
    );

    modelIds.forEach((id) => void runLoop(id, link, session));
  };

  const boxes = Object.values(layers).flat();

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
            className="rounded-md bg-red-600 px-5 py-3 text-xs font-semibold hover:bg-red-500"
          >
            Stop
          </button>
        ) : (
          <button
            onClick={start}
            className="rounded-md bg-blue-600 px-5 py-3 text-xs font-semibold hover:bg-blue-500"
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
          <p className="text-xs text-slate-500">Paste a link and press Start.</p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-400">
        <span className={running ? "text-emerald-400" : "text-slate-500"}>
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
            <h3 className="mb-2 text-xs font-semibold text-slate-300">
              Snapshot
              {savedFile && <span className="ml-2 text-emerald-400">saved: {savedFile}</span>}
            </h3>

            {noFrame && (
              <p className="mb-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-400">
                A phone was detected but the server sent no frame. The backend is still the old
                version: restart it with the latest controller.
              </p>
            )}

            {saveError && (
              <p className="mb-2 rounded-md border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-400">
                {saveError}
              </p>
            )}

            {best ? (
              <OverlayImage src={`data:image/jpeg;base64,${best.frame}`} boxes={best.boxes} />
            ) : (
              <p className="text-xs text-slate-500">
                No snapshot yet. It appears here once a phone is detected.
              </p>
            )}
          </div>

          <div>
            {faceOn && (
              <>
                <h3 className="mb-2 text-xs font-semibold text-slate-300">
                  Phone in hand (with a person)
                </h3>
                <ResultTable rows={personRows} fmt={clock} />
              </>
            )}

            <h3 className="mb-2 mt-4 text-xs font-semibold text-slate-300">
              {faceOn ? "Phone detected (no person in frame)" : "Objects detected"}
            </h3>
            <ObjectTable rows={objectRows} fmt={clock} />
          </div>
        </div>
      )}
    </div>
  );
}