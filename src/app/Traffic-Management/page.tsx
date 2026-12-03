"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import * as signalR from "@microsoft/signalr"; // npm i @microsoft/signalr

/**
 * Traffic Management: src/app/Traffic-Management/page.tsx
 *
 * REST   POST /api/traffic-detection/start | stop | upload | import-url | calibrations
 *        GET  status | recordings | calibrations,   DELETE recordings/{file}
 * SignalR  hub "/hubs/traffic":  TrafficFrame | TrafficEvent | TrafficStatus
 *
 * .env.local:
 *   NEXT_PUBLIC_API_URL=http://localhost:5015
 *   NEXT_PUBLIC_HUB_URL=http://localhost:5015/hubs/traffic   (optional, this is the default)
 */

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5015";
const HUB_URL = process.env.NEXT_PUBLIC_HUB_URL ?? `${API}/hubs/traffic`;
const BASE = `${API}/api/traffic-detection`;
const MAX_SEEN = 300; // vehicles remembered for the table; older ones are dropped

type Tab = "live" | "video" | "url" | "recordings";
type Mode = "lane" | "speed" | "full";
type State = "idle" | "starting" | "running" | "reconnecting" | "stopping" | "error";

type EngineStats = {
  vehicles_now: number;
  unique: number;
  lane_events: number;
  speed_events: number;
  plates: number;
  avg_speed: number | null;
  fps: number;
  progress: number | null;
};
type LiveVehicle = {
  id: number;
  speedKmh: number | null;
  overspeed: boolean;
  laneName: string | null;
  plate: string | null;
  plateStatus: string;
  swerving: boolean;
  inside: boolean;
};
type LiveEvent = {
  id: string;
  kind: string;
  trackId: number;
  ts: number;
  detail: string;
  thumbBase64: string | null;
  isUpdate: boolean;
};
type FramePayload = {
  sessionId: string;
  timestampMs: number;
  image: string;
  vehicles: LiveVehicle[];
  stats: EngineStats;
};
type Recording = {
  fileName: string;
  sizeBytes: number;
  createdAt: string;
  status: string;
  url: string | null;
  canRerender: boolean;
};
type Switches = { lanes: boolean; zone: boolean; outside: boolean; plates: boolean };
type Playing = { label: string; src: string };
const DEFAULT_SW: Switches = { lanes: false, zone: false, outside: true, plates: false };
type Seen = { id: string; plate?: string; lane?: string; speed?: number; first: number; last: number };
type Calibs = { lanes: string[]; speed: string[]; folder?: string };

const EMPTY: EngineStats = {
  vehicles_now: 0, unique: 0, lane_events: 0, speed_events: 0, plates: 0, avg_speed: null, fps: 0, progress: null,
};

const TABS: [Tab, string][] = [
  ["live", "Live Camera"],
  ["video", "Upload Video"],
  ["url", "From URL"],
  ["recordings", "Recordings"],
];
const MODES: [Mode, string][] = [
  ["lane", "Lane Detection + Plates"],
  ["speed", "Speed Detection + Plates"],
  ["full", "Full: Lane + Speed + Plates"],
];
const STATE_TEXT: Record<State, string> = {
  idle: "Stopped",
  starting: "Starting…",
  running: "Running",
  reconnecting: "Reconnecting to stream…",
  stopping: "Stopping…",
  error: "Error",
};

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500";
const field = `h-11 w-full rounded-md border border-[#1d2c47] bg-[#0a1324] px-3 text-[13px] text-slate-100 placeholder:text-slate-500 ${focus}`;
const bigInput = `h-[58px] flex-1 rounded-md border border-[#1d2c47] bg-[#0a1324] px-4 text-[13px] text-slate-100 placeholder:text-slate-400 disabled:opacity-60 ${focus}`;
const time = (ms: number) => new Date(ms).toLocaleTimeString();

/** Pre-select the file whose name contains `word`, or the only file if there is just one. Never guesses otherwise. */
const pickCalib = (files: string[], word: string) =>
  files.find((f) => f.toLowerCase().includes(word)) ?? (files.length === 1 ? files[0] : "");

/** Upload with XHR so the button can show progress. */
function uploadVideo(file: File, onProgress: (pct: number) => void) {
  return new Promise<{ uploadId: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${BASE}/upload`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let d: { error?: string; uploadId?: string } = {};
      try {
        d = JSON.parse(xhr.responseText);
      } catch {
        /* not JSON */
      }
      if (xhr.status >= 200 && xhr.status < 300 && d.uploadId) resolve({ uploadId: d.uploadId });
      else reject(new Error(d.error ?? (xhr.status === 413 ? "That file is too large." : "Upload failed.")));
    };
    xhr.onerror = () => reject(new Error("Could not reach the traffic service."));
    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
}

export default function TrafficManagementPage() {
  const [tab, setTab] = useState<Tab>("live");
  const [mode, setMode] = useState<Mode>("full");
  const doLane = mode !== "speed";
  const doSpeed = mode !== "lane";

  // source inputs
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [videoLink, setVideoLink] = useState("");
  const [inputKey, setInputKey] = useState(0);
  const [busy, setBusy] = useState<"" | "uploading" | "downloading">("");
  const [uploadPct, setUploadPct] = useState(0);

  // settings
  const [lanesFile, setLanesFile] = useState("");
  const [speedFile, setSpeedFile] = useState("");
  const [ocr, setOcr] = useState("");
  const [limit, setLimit] = useState("60");
  const [conf, setConf] = useState("0.30");
  const [platesOnlyOnViolation, setPOV] = useState(true);
  const [saveVideo, setSaveVideo] = useState(false);
  const [showSettings, setShowSettings] = useState(true);
  const [hideLaneColors, setHideLaneColors] = useState(false);
  const [hideSpeedZone, setHideSpeedZone] = useState(false);
  const [hideOutside, setHideOutside] = useState(true);
  const [hidePlates, setHidePlates] = useState(false);

  // live data
  const [state, setState] = useState<State>("idle");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [stats, setStats] = useState<EngineStats>(EMPTY);
  const [seen, setSeen] = useState<Seen[]>([]);
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [recs, setRecs] = useState<Recording[]>([]);
  const [playing, setPlaying] = useState<Playing | null>(null);
  const [switches, setSwitches] = useState<Record<string, Switches>>({});
  const [renderBusy, setRenderBusy] = useState("");
  const [recError, setRecError] = useState("");
  const [playError, setPlayError] = useState(false);
  const [hubOk, setHubOk] = useState(false);
  const [calibs, setCalibs] = useState<Calibs>({ lanes: [], speed: [] });

  const seenRef = useRef<Map<string, Seen>>(new Map());
  const sessionRef = useRef<string | null>(null);
  const previewRef = useRef<string | null>(null);

  const active = state === "starting" || state === "running" || state === "reconnecting" || state === "stopping";
  const locked = active || !!busy;

  const clearLive = () => {
    setImage(null);
    setStats(EMPTY);
    setSeen([]);
    setEvents([]);
    setError("");
    seenRef.current = new Map();
  };

  // The preview URL is created in the change handler (not in an effect) and freed on change/unmount.
  const pickFile = (f: File | null) => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = f ? URL.createObjectURL(f) : null;
    setFile(f);
    setPreview(previewRef.current);
  };
  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    []
  );

  const clearAll = () => {
    clearLive();
    pickFile(null);
    setVideoLink("");
    setMessage("");
    setInputKey((k) => k + 1); // resets the file input so the same file can be chosen again
  };

  /* ---------- data loading ---------- */
  const loadRecs = useCallback(() => {
    fetch(`${BASE}/recordings`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((list: Recording[]) => setRecs(Array.isArray(list) ? list : []))
      .catch(() => {});
  }, []);

  /** Calibration files in the API's configs folder (also used by "Rescan files"). */
  const loadCalibs = useCallback(() => {
    fetch(`${BASE}/calibrations`)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json() as Promise<Calibs>;
      })
      .then((c) => {
        setCalibs(c);
        setLanesFile((cur) => (c.lanes.includes(cur) ? cur : pickCalib(c.lanes, "lane")));
        setSpeedFile((cur) => (c.speed.includes(cur) ? cur : pickCalib(c.speed, "speed")));
      })
      .catch(() =>
        setError("Could not load the calibration files. Check that the API is running and has the /calibrations endpoint.")
      );
  }, []);
  useEffect(() => {
    loadCalibs();
  }, [loadCalibs]);

  const uploadCalib = async (kind: "lanes" | "speed", f: File) => {
    setError("");
    const form = new FormData();
    form.append("file", f);
    try {
      const r = await fetch(`${BASE}/calibrations`, { method: "POST", body: form });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return setError(d.error ?? "Could not upload the calibration file.");
      loadCalibs();
      (kind === "lanes" ? setLanesFile : setSpeedFile)(d.fileName);
    } catch {
      setError("Could not reach the traffic service.");
    }
  };

  // keep the recordings list fresh while a video is still being saved or converted
  const converting = recs.some((r) => r.status === "recording" || r.status === "processing");
  useEffect(() => {
    if (tab !== "recordings") return;
    loadRecs();
    if (!converting) return;
    const t = setInterval(loadRecs, 3000);
    return () => clearInterval(t);
  }, [tab, converting, loadRecs]);

  /* ---------- SignalR ---------- */
  useEffect(() => {
    let disposed = false;

    const conn = new signalR.HubConnectionBuilder()
      .withUrl(HUB_URL)
      .withAutomaticReconnect({
        nextRetryDelayInMilliseconds: (ctx) => Math.min(15000, 1000 * (ctx.previousRetryCount + 1)),
      })
      .configureLogging(signalR.LogLevel.None)
      .build();

    conn.on("TrafficFrame", (p: FramePayload) => {
      if (sessionRef.current && p.sessionId !== sessionRef.current) return;
      setImage(`data:image/jpeg;base64,${p.image}`);
      setStats(p.stats);

      const map = seenRef.current;
      for (const v of p.vehicles ?? []) {
        const id = String(v.id);
        const prev = map.get(id);
        map.set(id, {
          id,
          plate: v.plate ?? prev?.plate,
          lane: v.laneName ?? undefined,
          speed: v.speedKmh ?? undefined,
          first: prev?.first ?? p.timestampMs,
          last: p.timestampMs,
        });
      }
      if (map.size > MAX_SEEN) {
        Array.from(map.values())
          .sort((a, b) => a.last - b.last)
          .slice(0, map.size - MAX_SEEN)
          .forEach((o) => map.delete(o.id));
      }
      setSeen(Array.from(map.values()).sort((a, b) => b.last - a.last).slice(0, 50));
    });

    conn.on("TrafficEvent", (p: { sessionId: string; event: LiveEvent }) => {
      if (sessionRef.current && p.sessionId !== sessionRef.current) return;
      const ev = p.event;
      setEvents((list) => {
        const i = ev.isUpdate ? list.findIndex((e) => e.id === ev.id) : -1;
        if (i >= 0) {
          // a higher peak speed for the same violation: keep the first thumbnail
          const next = [...list];
          next[i] = { ...next[i], ...ev, thumbBase64: next[i].thumbBase64 ?? ev.thumbBase64 };
          return next;
        }
        return [ev, ...list].slice(0, 50);
      });
    });

    conn.on("TrafficStatus", (p: { state: State; message?: string; sessionId?: string }) => {
      if (p.sessionId) sessionRef.current = p.sessionId;
      setState(p.state);
      setMessage(p.message ?? "");
      if (p.state === "idle" || p.state === "error") loadRecs();
    });

    conn.onreconnected(() => setHubOk(true));
    conn.onclose(() => setHubOk(false));

    const connect = async () => {
      if (disposed) return;
      try {
        await conn.start();
        if (!disposed) setHubOk(true);
      } catch {
        if (!disposed) {
          setHubOk(false);
          setTimeout(connect, 3000);
        }
      }
    };
    connect();

    // pick up an analysis that is already running (page reload)
    fetch(`${BASE}/status`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((s) => {
        setState(s.state);
        setMessage(s.message ?? "");
        sessionRef.current = s.sessionId ?? null;
      })
      .catch(() => {});

    return () => {
      disposed = true;
      conn.stop();
    };
  }, [loadRecs]);

  /* ---------- actions ---------- */
  const begin = async () => {
    setError("");
    if (doLane && !lanesFile) return setError("Choose a lane calibration file in Settings.");
    if (doSpeed && !speedFile) return setError("Choose a speed calibration file in Settings.");

    let source: { streamUrl?: string; uploadId?: string };
    try {
      if (tab === "live") {
        if (!url.trim()) return setError("Paste an RTSP link or camera number first.");
        source = { streamUrl: url.trim() };
      } else if (tab === "video") {
        if (!file) return setError("Choose a video file first.");
        setBusy("uploading");
        setUploadPct(0);
        source = { uploadId: (await uploadVideo(file, setUploadPct)).uploadId };
      } else {
        if (!/^https?:\/\//i.test(videoLink.trim()))
          return setError("Paste a full http:// or https:// link to a video file.");
        setBusy("downloading");
        const r = await fetch(`${BASE}/import-url`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: videoLink.trim() }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error ?? "Could not download the video.");
        source = { uploadId: d.uploadId };
      }
    } catch (e) {
      setBusy("");
      return setError(e instanceof Error ? e.message : "Could not reach the traffic service.");
    }
    setBusy("");
    clearLive();

    const body = {
      ...source,
      detectLanes: doLane,
      detectSpeed: doSpeed,
      readPlates: true,
      lanesFile: doLane ? lanesFile : null,
      speedFile: doSpeed ? speedFile : null,
      ocrProfile: ocr.trim() || null,
      platesOnlyOnViolation,
      saveVideo,
      hideLaneColors,
      hideSpeedZone,
      hideVehiclesOutsideLanes: hideOutside,
      hidePlates,
      speedLimitKmh: Number(limit),
      confidence: Number(conf),
    };
    try {
      const res = await fetch(`${BASE}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await res.json().catch(() => ({}));
      if (res.status === 202) {
        sessionRef.current = d.sessionId ?? null;
        setState(d.state ?? "starting");
        return;
      }
      if (res.status === 409) return setError(d.error ?? "An analysis is already running. Stop it first.");
      setError(d.error ?? d.title ?? "Could not start the analysis.");
    } catch {
      setError("Could not reach the traffic service. Check that the API is running.");
    }
  };

  const stop = async () => {
    setState("stopping");
    try {
      await fetch(`${BASE}/stop`, { method: "POST" });
    } catch {
      setError("Could not stop the analysis.");
    }
  };

  const switchesFor = (name: string) => switches[name] ?? DEFAULT_SW;
  const setSwitch = (name: string, key: keyof Switches, value: boolean) =>
    setSwitches((all) => ({ ...all, [name]: { ...(all[name] ?? DEFAULT_SW), [key]: value } }));

  /** Play or download a recording with the chosen display switches (renders that version the first time). */
  const openVariant = async (r: Recording, action: "play" | "download") => {
    const plain = `${BASE}/recordings/${encodeURIComponent(r.fileName)}`;
    const show = (label: string, src: string) => {
      if (action === "play") {
        setPlayError(false);
        setPlaying({ label, src });
      } else {
        window.location.assign(`${src}${src.includes("?") ? "&" : "?"}download=true`);
      }
    };
    if (!r.canRerender) return show(r.fileName, plain); // saved before this feature: only the original video exists

    const sw = switchesFor(r.fileName);
    const flags = `L${Number(sw.lanes)}Z${Number(sw.zone)}O${Number(sw.outside)}P${Number(sw.plates)}`;
    setRecError("");
    setRenderBusy(r.fileName);
    try {
      for (let i = 0; i < 150; i++) {
        const res = await fetch(`${plain}/render`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hideLaneColors: sw.lanes,
            hideSpeedZone: sw.zone,
            hideVehiclesOutsideLanes: sw.outside,
            hidePlates: sw.plates,
          }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok || d.status === "failed" || d.status === "unavailable")
          throw new Error(d.error ?? "Could not prepare this version of the video.");
        if (d.status === "ready") {
  const hidden = [sw.lanes && "lane colors", sw.zone && "speed zone", sw.outside && "vehicles outside lanes", sw.plates && "plates"].filter(Boolean);
  const label = `${r.fileName} · ${hidden.length ? `hiding ${hidden.join(", ")}` : "everything shown"}`;
  return show(label, `${plain}/variant?flags=${flags}`);
}
        await new Promise((ok) => setTimeout(ok, 2000)); // still rendering: ask again in 2 s
      }
      throw new Error("Preparing this version is taking too long. Try again in a moment.");
    } catch (e) {
      setRecError(e instanceof Error ? e.message : "Could not reach the traffic service.");
    } finally {
      setRenderBusy("");
    }
  };

  const removeRec = async (name: string) => {
    if (!window.confirm(`Delete ${name}?`)) return;
    await fetch(`${BASE}/recordings/${encodeURIComponent(name)}`, { method: "DELETE" });
    if (playing?.src.includes(encodeURIComponent(name))) setPlaying(null);
    loadRecs();
  };

  /* ---------- view ---------- */
  const dot =
    state === "running"
      ? "border-emerald-400 bg-emerald-400"
      : state === "error"
        ? "border-red-400 bg-red-400"
        : active
          ? "border-amber-400 bg-amber-400"
          : "border-slate-500";
  const idleText =
    tab === "live"
      ? "Paste a link and press Start."
      : tab === "video"
        ? "Choose a video and press Analyse."
        : "Paste a video link and press Analyse.";

  return (
    <div className="px-8 py-7 text-slate-100">
      <header className="border-b border-[#1a2740] pb-5">
        <h1 className="text-[32px] font-bold leading-tight">Traffic Management</h1>
        <p className="mt-1.5 text-sm text-slate-400">
          Track vehicles, speed, lane changes and plates on live camera streams and video files.
        </p>
      </header>

      <section className="mt-5 rounded-xl border border-[#1a2740] bg-[#0c1424] p-4">
        {/* tabs + detection mode */}
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" className="flex flex-wrap gap-1.5">
            {TABS.map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`rounded-md px-3.5 py-2 text-[17px] transition-colors ${focus} ${
                  tab === id ? "bg-[#12315f] text-blue-400" : "text-slate-300 hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab !== "recordings" && (
            <div className="flex flex-wrap items-center gap-2 text-[17px] text-slate-400">
              Detection mode:
              {MODES.map(([id, label]) => (
                <button
                  key={id}
                  aria-pressed={mode === id}
                  disabled={locked}
                  onClick={() => setMode(id)}
                  className={`rounded-full border px-3 py-1.5 text-[13px] transition-colors disabled:opacity-60 ${focus} ${
                    mode === id
                      ? "border-blue-600 bg-[#0f2447] text-blue-300"
                      : "border-[#263753] text-slate-300 hover:border-slate-500"
                  }`}
                >
                  {mode === id ? "✓ " : ""}
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {tab !== "recordings" ? (
          <>
            {tab === "live" && (
              <p className="mb-3.5 rounded-md border border-[#1a2740] bg-[#0a1220] p-3 text-[11px] text-slate-300">
                Paste an RTSP link or camera number below, or add a camera in{" "}
                <Link href="/cameras" className="text-blue-400 underline">
                  Cameras
                </Link>
                .
              </p>
            )}

            <div className="rounded-[10px] border border-[#16233b] bg-[#0a1220] p-4">
              {/* source + buttons */}
              <div className="flex flex-col gap-3.5 md:flex-row">
                {tab === "live" && (
                  <input
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    disabled={locked}
                    onKeyDown={(e) => e.key === "Enter" && !locked && begin()}
                    placeholder="rtsp://user:pass@ip:554/stream  or  0 for a local camera"
                    aria-label="Stream link"
                    className={bigInput}
                  />
                )}
                {tab === "video" && (
                  <input
                    key={inputKey}
                    type="file"
                    accept="video/mp4,video/quicktime,video/x-matroska,video/webm,.avi"
                    aria-label="Choose video"
                    disabled={locked}
                    onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
                    className={`h-[58px] flex-1 rounded-md border border-[#1d2c47] bg-[#0a1324] px-4 text-[13px] leading-[58px] text-slate-300 file:mr-3 file:rounded file:border-0 file:bg-[#12315f] file:px-3 file:py-1.5 file:text-blue-300 disabled:opacity-60 ${focus}`}
                  />
                )}
                {tab === "url" && (
                  <input
                    value={videoLink}
                    onChange={(e) => setVideoLink(e.target.value)}
                    disabled={locked}
                    onKeyDown={(e) => e.key === "Enter" && !locked && begin()}
                    placeholder="https://example.com/traffic-clip.mp4"
                    aria-label="Video link"
                    className={bigInput}
                  />
                )}
                <button
                  onClick={begin}
                  disabled={locked}
                  className={`h-12 min-w-[120px] rounded-md bg-blue-600 px-7 text-[15px] font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-60 md:h-auto ${focus}`}
                >
                  {busy === "uploading"
                    ? `Uploading ${uploadPct}%`
                    : busy === "downloading"
                      ? "Downloading…"
                      : tab === "live"
                        ? "Start"
                        : "Analyse"}
                </button>
                <button
                  onClick={stop}
                  disabled={!active || state === "stopping"}
                  className={`h-12 rounded-md border border-red-700 px-5 text-[15px] font-semibold text-red-300 hover:bg-red-950 disabled:opacity-40 md:h-auto ${focus}`}
                >
                  Stop
                </button>
                <button
                  onClick={clearAll}
                  disabled={locked}
                  className={`h-12 rounded-md border border-[#263753] px-5 text-[15px] font-semibold text-slate-200 hover:border-slate-500 disabled:opacity-40 md:h-auto ${focus}`}
                >
                  Clear
                </button>
              </div>

              <button
                onClick={() => setShowSettings((v) => !v)}
                aria-expanded={showSettings}
                className={`mt-3 rounded text-[13px] text-blue-400 hover:text-blue-300 ${focus}`}
              >
                {showSettings ? "Hide settings" : "Settings"}
              </button>

              {showSettings && (
                <div className="mt-3 grid gap-4 md:grid-cols-3">
                  {doLane && (
                    <CalibPicker
                      label="Lane calibration"
                      value={lanesFile}
                      files={calibs.lanes}
                      folder={calibs.folder}
                      disabled={locked}
                      onChange={setLanesFile}
                      onUpload={(f) => uploadCalib("lanes", f)}
                    />
                  )}
                  {doSpeed && (
                    <CalibPicker
                      label="Speed calibration"
                      value={speedFile}
                      files={calibs.speed}
                      folder={calibs.folder}
                      disabled={locked}
                      onChange={setSpeedFile}
                      onUpload={(f) => uploadCalib("speed", f)}
                    />
                  )}
                  <Labeled label="Plate format">
                    <input
                      className={field}
                      list="plate-formats"
                      value={ocr}
                      onChange={(e) => setOcr(e.target.value)}
                      placeholder="auto (default)"
                      disabled={locked}
                    />
                    <datalist id="plate-formats">
                      <option value="turkey" />
                      <option value="uk" />
                      <option value="india" />
                    </datalist>
                  </Labeled>
                  {doSpeed && (
                    <Labeled label={`Speed limit (km/h): ${limit}`}>
                      <input
                        type="range"
                        min={10}
                        max={200}
                        step={5}
                        value={limit}
                        onChange={(e) => setLimit(e.target.value)}
                        disabled={locked}
                        className="w-full accent-blue-500"
                      />
                    </Labeled>
                  )}
                  <Labeled label={`Vehicle detection confidence: ${Number(conf).toFixed(2)}`}>
                    <input
                      type="range"
                      min={0.05}
                      max={0.95}
                      step={0.05}
                      value={conf}
                      onChange={(e) => setConf(e.target.value)}
                      disabled={locked}
                      className="w-full accent-blue-500"
                    />
                  </Labeled>

                  <div className="flex flex-col gap-2 text-[13px] text-slate-300 md:col-span-3">
                    <span className="text-xs uppercase tracking-wide text-slate-400">Display</span>
                    <div className="flex flex-wrap gap-x-6 gap-y-2">
                      <Check label="Hide lane colors" checked={hideLaneColors} onChange={setHideLaneColors} disabled={locked} />
                      <Check label="Hide speed zone" checked={hideSpeedZone} onChange={setHideSpeedZone} disabled={locked} />
                      <Check label="Hide vehicles outside lanes" checked={hideOutside} onChange={setHideOutside} disabled={locked} />
                      <Check label="Hide plates" checked={hidePlates} onChange={setHidePlates} disabled={locked} />
                    </div>
                    <p className="text-xs text-slate-500">These apply when you press Start.</p>
                  </div>

                  <div className="flex flex-col justify-end gap-2 text-[13px] text-slate-300 md:col-span-3 md:flex-row md:items-center md:gap-6">
                    <Check label="Read plates only for violators" checked={platesOnlyOnViolation} onChange={setPOV} disabled={locked} />
                    <Check label="Save result video" checked={saveVideo} onChange={setSaveVideo} disabled={locked} />
                    <button
                      onClick={loadCalibs}
                      disabled={locked}
                      className={`h-9 rounded-md border border-[#263753] px-4 text-slate-200 hover:border-slate-500 disabled:opacity-60 ${focus}`}
                    >
                      ↻ Rescan files
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div role="alert" className="mt-3 rounded-md border border-red-800 bg-red-950/40 px-3 py-2 text-sm text-red-300">
                  {error}
                </div>
              )}

              {/* viewer */}
              <div className="mt-3.5 flex h-80 items-center justify-center overflow-hidden rounded-lg border border-[#16233b] bg-[#0a1324] text-sm text-slate-500 md:h-[28rem]">
                {image ? (
                  <img src={image} alt="Annotated traffic view" className="h-full w-full object-contain" />
                ) : tab === "video" && preview ? (
                  <video src={preview} controls className="h-full w-full object-contain" />
                ) : state === "starting" ? (
                  "Connecting to the stream…"
                ) : (
                  idleText
                )}
              </div>

              {stats.progress != null && active && (
                <div
                  className="mt-2 h-1 overflow-hidden rounded bg-[#16233b]"
                  role="progressbar"
                  aria-valuenow={Math.round(stats.progress * 100)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div className="h-full bg-blue-500" style={{ width: `${Math.min(100, stats.progress * 100)}%` }} />
                </div>
              )}

              <div role="status" className="mt-3 flex flex-wrap items-center gap-4 text-sm text-slate-400">
                <span className="flex items-center gap-1.5">
                  <span className={`inline-block h-2.5 w-2.5 rounded-full border-[1.5px] ${dot}`} />
                  {STATE_TEXT[state]}
                </span>
                <span>Vehicles in view: {active || stats.unique ? stats.vehicles_now : "--"}</span>
                {stats.fps > 0 && active && <span>{stats.fps.toFixed(1)} fps</span>}
                {message && <span className={state === "error" ? "text-red-400" : "text-slate-300"}>{message}</span>}
                {!hubOk && <span className="text-amber-400">Live feed disconnected, reconnecting…</span>}
              </div>
            </div>

            {/* stats */}
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
              <Stat label="Vehicles seen" value={stats.unique} />
              <Stat label="Lane changes" value={stats.lane_events} />
              <Stat label="Speeding" value={stats.speed_events} />
              <Stat label="Plates read" value={stats.plates} />
              <Stat label="Average speed" value={stats.avg_speed ? `${stats.avg_speed.toFixed(0)} km/h` : "--"} />
            </div>

            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              <div>
                <h2 className="mb-3 text-xl font-semibold">
                  Violations log <span className="text-sm font-normal text-slate-400">{events.length} events</span>
                </h2>
                <div className="flex max-h-[520px] min-h-60 flex-col gap-2.5 overflow-y-auto rounded-[10px] border border-dashed border-[#263753] p-3">
                  {events.length === 0 ? (
                    <p className="self-center py-20 text-center text-xs text-slate-500">
                      No violations detected yet. They appear here as they happen.
                    </p>
                  ) : (
                    events.map((e) => (
                      <ViolationCard key={e.id} e={e} plate={seen.find((o) => o.id === String(e.trackId))?.plate} />
                    ))
                  )}
                </div>
              </div>

              <div>
                <h2 className="mb-3 text-xl font-semibold">Objects detected</h2>
                <div className="max-h-72 overflow-auto rounded-lg border border-[#16233b]">
                  <div className="sticky top-0 grid grid-cols-[1.8fr_1fr_1fr] border-b border-[#16233b] bg-[#0c1424] px-3 py-2.5 text-[15px] font-semibold text-slate-400">
                    <span>Object detected</span>
                    <span>First seen</span>
                    <span>Last seen</span>
                  </div>
                  {seen.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">No objects detected.</div>
                  ) : (
                    seen.map((o) => (
                      <div
                        key={o.id}
                        className="grid grid-cols-[1.8fr_1fr_1fr] border-b border-[#16233b] px-3 py-2.5 text-[13px] last:border-b-0"
                      >
                        <span className="min-w-0 truncate">
                          Vehicle #{o.id}
                          {o.lane && <span className="text-slate-400"> · {o.lane}</span>}
                          {o.speed != null && <span className="text-slate-400"> · {o.speed.toFixed(0)} km/h</span>}
                          {o.plate && <span className="text-blue-300"> · {o.plate}</span>}
                        </span>
                        <span>{time(o.first)}</span>
                        <span>{time(o.last)}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {recError && (
              <div role="alert" className="rounded-md border border-red-800 bg-red-950/40 px-3 py-2 text-sm text-red-300 lg:col-span-2">
                {recError}
              </div>
            )}
            <div className="rounded-[10px] border border-[#16233b] bg-[#0a1220]">
              {recs.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  No recordings yet. Turn on “Save result video” in Settings, then run an analysis.
                </p>
              ) : (
                recs.map((r) => {
                  const done = r.status === "ready" || r.status === "ready-no-h264";
                  const sw = switchesFor(r.fileName);
                  const busy = renderBusy === r.fileName;
                  return (
                    <div
                      key={r.fileName}
                      className="flex flex-col gap-2 border-b border-[#16233b] px-4 py-3 text-[13px] last:border-b-0"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate font-medium">{r.fileName}</div>
                          <div className="text-xs text-slate-400">
                            {new Date(r.createdAt).toLocaleString()} · {(r.sizeBytes / 1048576).toFixed(1)} MB · {r.status}
                          </div>
                        </div>
                        <div className="flex shrink-0 gap-2">
                          {done && (
                            <>
                              <button
                                onClick={() => openVariant(r, "play")}
                                disabled={!!renderBusy}
                                className={`rounded px-2.5 py-1 text-blue-400 hover:bg-[#12315f] disabled:opacity-50 ${focus}`}
                              >
                                {busy ? "Preparing…" : "Play"}
                              </button>
                              <button
                                onClick={() => openVariant(r, "download")}
                                disabled={!!renderBusy}
                                className={`rounded px-2.5 py-1 text-slate-300 hover:bg-[#16233b] disabled:opacity-50 ${focus}`}
                              >
                                Download
                              </button>
                            </>
                          )}
                          {r.status !== "recording" && r.status !== "processing" && (
                            <button
                              onClick={() => removeRec(r.fileName)}
                              disabled={busy}
                              className={`rounded px-2.5 py-1 text-red-400 hover:bg-red-950 disabled:opacity-50 ${focus}`}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>

                      {done && r.canRerender && (
                        <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-[12px] text-slate-300">
                          <Check label="Hide lane colors" checked={sw.lanes} onChange={(v) => setSwitch(r.fileName, "lanes", v)} disabled={busy} />
                          <Check label="Hide speed zone" checked={sw.zone} onChange={(v) => setSwitch(r.fileName, "zone", v)} disabled={busy} />
                          <Check label="Hide vehicles outside lanes" checked={sw.outside} onChange={(v) => setSwitch(r.fileName, "outside", v)} disabled={busy} />
                          <Check label="Hide plates" checked={sw.plates} onChange={(v) => setSwitch(r.fileName, "plates", v)} disabled={busy} />
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              {recs.some((r) => r.canRerender) && (
                <p className="border-t border-[#16233b] px-4 py-2.5 text-[11px] text-slate-500">
                  Choose what to show, then press Play or Download. A new combination takes a moment to prepare the
                  first time and is kept for next time.
                </p>
              )}
            </div>

            <div className="flex min-h-72 items-center justify-center overflow-hidden rounded-[10px] border border-[#16233b] bg-[#0a1324] text-sm text-slate-500">
              {playing ? (
                <div className="w-full">
                  <p className="truncate px-3 pt-2 text-xs text-slate-400">{playing.label}</p>
                  <video
                    key={playing.src}
                    src={playing.src}
                    controls
                    autoPlay
                    onError={() => setPlayError(true)}
                    className="max-h-[420px] w-full object-contain"
                  />
                  {playError && (
                    <p className="p-3 text-xs text-amber-300">
                      This browser can&apos;t play this video. It was saved without ffmpeg, so install ffmpeg and
                      record again, or download it and open it in VLC.
                    </p>
                  )}
                </div>
              ) : (
                "Choose a recording to play it here."
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

/* ---------- small components ---------- */

function CalibPicker({
  label, value, files, folder, disabled, onChange, onUpload,
}: {
  label: string;
  value: string;
  files: string[];
  folder?: string;
  disabled: boolean;
  onChange: (v: string) => void;
  onUpload: (f: File) => void;
}) {
  return (
    <div className="text-xs text-slate-400">
      <label className="block">
        <span className="mb-1 flex items-center gap-2">
          {label}
          {!value && <span className="rounded bg-amber-900/40 px-1.5 py-0.5 text-[10px] text-amber-300">required</span>}
        </span>
        <select className={field} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
          <option value="">(none)</option>
          {files.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </label>
      {files.length === 0 && (
        <p className="mt-1 text-[11px] text-amber-300">
          No .json files found{folder ? ` in ${folder}` : ""}. Add them there and press Rescan files, or upload one below.
        </p>
      )}
      <label className="mt-2 block">
        <span className="mb-1 block">Or upload a calibration file (.json)</span>
        <input
          type="file"
          accept=".json,application/json"
          disabled={disabled}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUpload(f);
            e.target.value = "";
          }}
          className={`w-full rounded-md border border-[#1d2c47] bg-[#0a1324] p-1.5 text-[12px] text-slate-300 file:mr-3 file:rounded file:border-0 file:bg-[#12315f] file:px-3 file:py-1 file:text-blue-300 disabled:opacity-60 ${focus}`}
        />
      </label>
    </div>
  );
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs text-slate-400">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}

function Check({
  label, checked, onChange, disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled: boolean;
}) {
  return (
    <label className="flex items-center gap-2">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} disabled={disabled} />
      {label}
    </label>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-[#16233b] bg-[#0a1220] px-3.5 py-3">
      <span className="block text-xs text-slate-400">{label}</span>
      <strong className="mt-1 block text-[22px] font-semibold">{value}</strong>
    </div>
  );
}

function ViolationCard({ e, plate }: { e: LiveEvent; plate?: string }) {
  const speeding = e.kind === "speed";
  return (
    <div className="flex items-center gap-3 rounded-lg border border-[#16233b] bg-[#0a1324] p-2.5">
      {e.thumbBase64 ? (
        <img
          src={`data:image/jpeg;base64,${e.thumbBase64}`}
          alt={`Vehicle ${e.trackId}`}
          className="h-14 w-[72px] shrink-0 rounded object-cover"
        />
      ) : (
        <div className="h-14 w-[72px] shrink-0 rounded bg-[#16233b]" />
      )}
      <div className="min-w-0 flex-1">
        <span
          className={`rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wide ${
            speeding ? "bg-red-900/50 text-red-300" : "bg-amber-900/40 text-amber-300"
          }`}
        >
          {speeding ? "OVERSPEED" : "LANE CHANGE"}
        </span>
        <div className="mt-1 truncate text-[13px] font-semibold text-slate-100">{e.detail}</div>
        <div className="truncate text-[11px] text-slate-500">
          {e.id} · track #{e.trackId} · t={e.ts.toFixed(1)}s
        </div>
      </div>
      <span
        className={`shrink-0 rounded border px-2 py-1 text-[11px] font-semibold ${
          plate ? "border-blue-700 text-blue-300" : "border-[#263753] text-slate-500"
        }`}
      >
        {plate || "NO PLATE"}
      </span>
    </div>
  );
}