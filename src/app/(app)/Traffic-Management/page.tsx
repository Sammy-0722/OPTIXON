"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Car } from "lucide-react";
import * as signalR from "@microsoft/signalr"; // npm i @microsoft/signalr
import { PageHeader, btnPrimary } from "@/components/ui/kit";
import { Workspace, glass, tabBtn } from "@/components/ui/studio";
import { getApiBase } from "@/lib/apiClient";

/**
 * Traffic Management: src/app/(app)/Traffic-Management/page.tsx
 *
 * REST   POST /api/traffic-detection/start | stop | upload | import-url | calibrations?kind=lane|speed
 *             /recordings/{file}/render
 *        GET  status | recordings | calibrations | recordings/{file}/variant
 *        DELETE recordings/{file}
 * SignalR  hub "/hubs/traffic":  TrafficFrame | TrafficEvent | TrafficStatus
 *
 * Every request to the API sends the login cookie (credentials: "include"), and so does the hub connection,
 * so the REST calls and the live feed are always the same company.
 *
 * .env.local:
 *   NEXT_PUBLIC_API_URL=http://localhost:5015
 *   NEXT_PUBLIC_HUB_URL=http://localhost:5015/hubs/traffic   (optional, this is the default)
 */

const API = getApiBase();
const HUB_URL = process.env.NEXT_PUBLIC_HUB_URL ?? `${API}/hubs/traffic`;
const BASE = `${API}/api/traffic-detection`;
const MAX_SEEN = 300; // vehicles remembered for the table; older ones are dropped
const MAX_PLATES = 2000; // plates remembered for the violations log (tiny strings, so this can be generous)

/** fetch() that always sends the login cookie to the API (it runs on another origin than this page). */
const send = (url: string, init: RequestInit = {}) =>
  fetch(url, { ...init, credentials: "include" });

/* ---------------------------------------------------------------- types */

type Tab = "live" | "video" | "url" | "recordings";
type Mode = "lane" | "speed" | "full";
type State =
  | "idle"
  | "starting"
  | "running"
  | "reconnecting"
  | "stopping"
  | "error";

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
  recordedFlags: string | null;
};
type Switches = {
  lanes: boolean;
  zone: boolean;
  outside: boolean;
  plates: boolean;
};
type Playing = { name: string; src: string; note: string };
type Seen = {
  id: string;
  plate?: string;
  lane?: string;
  speed?: number;
  first: number;
  last: number;
};
type Calibs = {
  lanes: string[];
  speed: string[];
  folder?: string;
  laneFolder?: string;
  speedFolder?: string;
};

/* ------------------------------------------------------------ constants */

const DEFAULT_SW: Switches = {
  lanes: false,
  zone: false,
  outside: true,
  plates: false,
};
const parseFlags = (f: string | null): Switches | null =>
  f && /^L[01]Z[01]O[01]P[01]$/.test(f)
    ? {
        lanes: f[1] === "1",
        zone: f[3] === "1",
        outside: f[5] === "1",
        plates: f[7] === "1",
      }
    : null;
const EMPTY: EngineStats = {
  vehicles_now: 0,
  unique: 0,
  lane_events: 0,
  speed_events: 0,
  plates: 0,
  avg_speed: null,
  fps: 0,
  progress: null,
};

const ICONS = {
  camera:
    "M3 8a2 2 0 0 1 2-2h2l1.5-2h7L17 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8z M12 16a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
  upload: "M12 16V4 M7 9l5-5 5 5 M4 20h16",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  film: "M4 4h16v16H4z M8 4v16 M16 4v16 M4 9h4 M16 9h4 M4 15h4 M16 15h4",
  play: "M7 4l13 8-13 8z",
  download: "M12 4v12 M7 11l5 5 5-5 M4 20h16",
  trash: "M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13",
  refresh:
    "M20 11a8 8 0 0 0-14-4L4 9 M4 4v5h5 M4 13a8 8 0 0 0 14 4l2-2 M20 20v-5h-5",
  stop: "M6 6h12v12H6z",
  x: "M6 6l12 12 M18 6L6 18",
} as const;

const TABS: [Tab, string, keyof typeof ICONS][] = [
  ["live", "Live camera", "camera"],
  ["video", "Upload video", "upload"],
  ["url", "From URL", "link"],
  ["recordings", "Recordings", "film"],
];
const MODES: [Mode, string, string][] = [
  ["lane", "Lane detection + plates", "Finds lane changes and reads plates"],
  ["speed", "Speed detection + plates", "Measures speed and reads plates"],
  ["full", "Full: lane + speed + plates", "Everything together"],
];
const STATE_TEXT: Record<State, string> = {
  idle: "Stopped",
  starting: "Starting…",
  running: "Running",
  reconnecting: "Reconnecting to stream…",
  stopping: "Stopping…",
  error: "Error",
};
const REC_STATUS: Record<string, { text: string; cls: string }> = {
  ready: {
    text: "Ready",
    cls: "border border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  },
  "ready-no-h264": {
    text: "Needs ffmpeg",
    cls: "border border-amber-500/30 bg-amber-500/10 text-amber-300",
  },
  processing: {
    text: "Converting…",
    cls: "border border-indigo-500/30 bg-indigo-500/12 text-indigo-300",
  },
  recording: {
    text: "Recording…",
    cls: "border border-rose-500/30 bg-rose-500/12 text-rose-300",
  },
  failed: {
    text: "Failed",
    cls: "border border-rose-500/30 bg-rose-500/10 text-rose-300",
  },
};

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500";
const field = `h-10 w-full min-w-0 rounded-xl border border-white/[0.1] bg-[#090b11] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 disabled:opacity-60 ${focus}`;
const card = glass;

const time = (ms: number) => new Date(ms).toLocaleTimeString();
const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const fmtMb = (b: number) => `${(b / 1048576).toFixed(1)} MB`;

/** Pre-select the file whose name contains `word`, or the only file if there is just one. Never guesses otherwise. */
const pickCalib = (files: string[], word: string) =>
  files.find((f) => f.toLowerCase().includes(word)) ??
  (files.length === 1 ? files[0] : "");

const hiddenNames = (sw: Switches) =>
  [
    sw.lanes && "lane colors",
    sw.zone && "speed zone",
    sw.outside && "vehicles outside lanes",
    sw.plates && "plates",
  ].filter(Boolean) as string[];

/** Upload with XHR so the button can show progress. */
function uploadVideo(file: File, onProgress: (pct: number) => void) {
  return new Promise<{ uploadId: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${BASE}/upload`);
    xhr.withCredentials = true; // send the login cookie, same as the fetch calls
    xhr.upload.onprogress = (e) =>
      e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let d: { error?: string; uploadId?: string } = {};
      try {
        d = JSON.parse(xhr.responseText);
      } catch {
        /* not JSON */
      }
      if (xhr.status >= 200 && xhr.status < 300 && d.uploadId)
        resolve({ uploadId: d.uploadId });
      else
        reject(
          new Error(
            d.error ??
              (xhr.status === 413
                ? "That file is too large."
                : "Upload failed."),
          ),
        );
    };
    xhr.onerror = () =>
      reject(new Error("Could not reach the traffic service."));
    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
}

/* ----------------------------------------------------------------- page */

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
  const [plates, setPlates] = useState<Record<string, string>>({}); // track id -> last plate read, for the whole run
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [hubOk, setHubOk] = useState(false);
  const [calibs, setCalibs] = useState<Calibs>({ lanes: [], speed: [] });

  // recordings
  const [recs, setRecs] = useState<Recording[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [playing, setPlaying] = useState<Playing | null>(null);
  const [switches, setSwitches] = useState<Record<string, Switches>>({});
  const [renderBusy, setRenderBusy] = useState("");
  const [recError, setRecError] = useState("");
  const [playError, setPlayError] = useState(false);

  // refs (note the generics: without them `useRef>(...)` parses as a comparison and returns a boolean)
  const seenRef = useRef<Map<string, Seen>>(new Map());
  const platesRef = useRef<Map<string, string>>(new Map());
  const sessionRef = useRef<string | null>(null);
  const previewRef = useRef<string | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const active =
    state === "starting" ||
    state === "running" ||
    state === "reconnecting" ||
    state === "stopping";
  const locked = active || !!busy;
  const current = recs.find((r) => r.fileName === selected) ?? recs[0] ?? null;

  const clearLive = () => {
    setImage(null);
    setStats(EMPTY);
    setSeen([]);
    setPlates({});
    setEvents([]);
    setError("");
    seenRef.current = new Map();
    platesRef.current = new Map();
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
    [],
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
    send(`${BASE}/recordings`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((list: Recording[]) => setRecs(Array.isArray(list) ? list : []))
      .catch(() => {});
  }, []);

  /** Calibration files this company can start with (also used by "Rescan files"). */
  const loadCalibs = useCallback(() => {
    send(`${BASE}/calibrations`)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json() as Promise<Calibs>;
      })
      .then((c) => {
        setCalibs(c);
        setLanesFile((cur) =>
          c.lanes.includes(cur) ? cur : pickCalib(c.lanes, "lane"),
        );
        setSpeedFile((cur) =>
          c.speed.includes(cur) ? cur : pickCalib(c.speed, "speed"),
        );
      })
      .catch(() =>
        setError(
          "Could not load the calibration files. Check that the API is running and has the /calibrations endpoint.",
        ),
      );
  }, []);
  useEffect(() => {
    loadCalibs();
  }, [loadCalibs]);

  const uploadCalib = async (kind: "lanes" | "speed", f: File) => {
    setError("");
    const form = new FormData();
    form.append("file", f);
    // the API saves it into this company's folder for that kind, which is where Start looks for it
    const apiKind = kind === "lanes" ? "lane" : "speed";
    try {
      const r = await send(`${BASE}/calibrations?kind=${apiKind}`, {
        method: "POST",
        body: form,
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok)
        return setError(d.error ?? "Could not upload the calibration file.");
      loadCalibs();
      (kind === "lanes" ? setLanesFile : setSpeedFile)(d.fileName);
    } catch {
      setError("Could not reach the traffic service.");
    }
  };

  // keep the recordings list fresh while a video is still being saved or converted
  const converting = recs.some(
    (r) => r.status === "recording" || r.status === "processing",
  );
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

    const clearRetry = () => {
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };

    // withCredentials: the hub reads the same login cookie as the REST calls, so the server
    // puts this browser in its own company's group (otherwise it would receive nothing).
    const conn = new signalR.HubConnectionBuilder()
      .withUrl(HUB_URL, { withCredentials: true })
      .withAutomaticReconnect({
        nextRetryDelayInMilliseconds: (ctx) =>
          Math.min(15000, 1000 * (ctx.previousRetryCount + 1)),
      })
      .configureLogging(signalR.LogLevel.None)
      .build();

    conn.on("TrafficFrame", (p: FramePayload) => {
      if (sessionRef.current && p.sessionId !== sessionRef.current) return;
      setImage(`data:image/jpeg;base64,${p.image}`);
      setStats(p.stats);

      const map = seenRef.current;
      const plateMap = platesRef.current;
      let platesChanged = false;
      for (const v of p.vehicles ?? []) {
        const id = String(v.id);
        const prev = map.get(id);

        // An empty or missing plate means "not read in this frame", never "no plate":
        // keep the last real reading. (`??` is not enough: it lets "" through and wipes the plate.)
        const plate = v.plate?.trim() || undefined;
        if (plate && plateMap.get(id) !== plate) {
          plateMap.set(id, plate);
          platesChanged = true;
        }

        map.set(id, {
          id,
          plate: plate ?? prev?.plate,
          lane: v.laneName || prev?.lane,
          speed: v.speedKmh ?? prev?.speed,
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
      if (plateMap.size > MAX_PLATES) {
        // Map keeps insertion order, so the first keys are the oldest
        Array.from(plateMap.keys())
          .slice(0, plateMap.size - MAX_PLATES)
          .forEach((k) => plateMap.delete(k));
      }
      if (platesChanged) setPlates(Object.fromEntries(plateMap));
      setSeen(
        Array.from(map.values())
          .sort((a, b) => b.last - a.last)
          .slice(0, 50),
      );
    });

    conn.on("TrafficEvent", (p: { sessionId: string; event: LiveEvent }) => {
      if (sessionRef.current && p.sessionId !== sessionRef.current) return;
      const ev = p.event;
      setEvents((list) => {
        const i = ev.isUpdate ? list.findIndex((e) => e.id === ev.id) : -1;
        if (i >= 0) {
          // a higher peak speed for the same violation: keep the first thumbnail
          const next = [...list];
          next[i] = {
            ...next[i],
            ...ev,
            thumbBase64: next[i].thumbBase64 ?? ev.thumbBase64,
          };
          return next;
        }
        return [ev, ...list].slice(0, 50);
      });
    });

    conn.on(
      "TrafficStatus",
      (p: { state: State; message?: string; sessionId?: string }) => {
        if (p.sessionId) sessionRef.current = p.sessionId;
        setState(p.state);
        setMessage(p.message ?? "");
        if (p.state === "idle" || p.state === "error") loadRecs();
      },
    );

    conn.onreconnected(() => setHubOk(true));
    conn.onclose(() => setHubOk(false));

    const connect = async () => {
      if (disposed) return;
      clearRetry();
      try {
        await conn.start();
        if (!disposed) setHubOk(true);
      } catch {
        if (!disposed) {
          setHubOk(false);
          retryTimerRef.current = setTimeout(connect, 3000);
        }
      }
    };
    void connect();

    // pick up an analysis that is already running (page reload)
    send(`${BASE}/status`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((s) => {
        setState(s.state);
        setMessage(s.message ?? "");
        sessionRef.current = s.sessionId ?? null;
      })
      .catch(() => {});

    return () => {
      disposed = true;
      clearRetry();
      void conn.stop();
    };
  }, [loadRecs]);

  /* ---------- actions ---------- */
  const begin = async () => {
    setError("");
    if (doLane && !lanesFile)
      return setError("Choose a lane calibration file in the settings panel.");
    if (doSpeed && !speedFile)
      return setError("Choose a speed calibration file in the settings panel.");

    let source: { streamUrl?: string; uploadId?: string };
    try {
      if (tab === "live") {
        if (!url.trim())
          return setError("Paste an RTSP link or camera number first.");
        source = { streamUrl: url.trim() };
      } else if (tab === "video") {
        if (!file) return setError("Choose a video file first.");
        setBusy("uploading");
        setUploadPct(0);
        source = { uploadId: (await uploadVideo(file, setUploadPct)).uploadId };
      } else {
        if (!/^https?:\/\//i.test(videoLink.trim()))
          return setError(
            "Paste a full http:// or https:// link to a video file.",
          );
        setBusy("downloading");
        const r = await send(`${BASE}/import-url`, {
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
      return setError(
        e instanceof Error ? e.message : "Could not reach the traffic service.",
      );
    }
    setBusy("");
    clearLive();
    sessionRef.current = null;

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
      const res = await send(`${BASE}/start`, {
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
      if (res.status === 409)
        return setError(
          d.error ?? "An analysis is already running. Stop it first.",
        );
      setError(d.error ?? d.title ?? "Could not start the analysis.");
    } catch {
      setError(
        "Could not reach the traffic service. Check that the API is running.",
      );
    }
  };

  const stop = async () => {
    setState("stopping");
    try {
      await send(`${BASE}/stop`, { method: "POST" });
    } catch {
      setError("Could not stop the analysis.");
    }
  };

  const switchesFor = (r: Recording) =>
    switches[r.fileName] ?? parseFlags(r.recordedFlags) ?? DEFAULT_SW;

  /**
   * Play or download a recording with its chosen display switches (the version is prepared the first time).
   * `override` lets a caller pass switches that were only just chosen, because the `switches` state
   * has not been updated yet in the render that is still running.
   */
  const openVariant = async (
    r: Recording,
    action: "play" | "download",
    override?: Switches,
  ) => {
    const plain = `${BASE}/recordings/${encodeURIComponent(r.fileName)}`;
    const show = (note: string, src: string) => {
      if (action === "play") {
        setPlayError(false);
        setPlaying({ name: r.fileName, src, note });
      } else {
        window.location.assign(
          `${src}${src.includes("?") ? "&" : "?"}download=true`,
        );
      }
    };
    if (!r.canRerender) return show("Original video", plain); // saved before display options existed

    const sw = override ?? switchesFor(r);
    const flags = `L${Number(sw.lanes)}Z${Number(sw.zone)}O${Number(sw.outside)}P${Number(sw.plates)}`;
    if (flags === r.recordedFlags) return show("As recorded", plain); // already exactly like this: no preparing
    setRecError("");
    setRenderBusy(r.fileName);
    try {
      for (let i = 0; i < 150; i++) {
        const res = await send(`${plain}/render`, {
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
          throw new Error(
            d.error ?? "Could not prepare this version of the video.",
          );
        if (d.status === "ready") {
          const hidden = hiddenNames(sw);
          return show(
            hidden.length ? `Hiding ${hidden.join(", ")}` : "Everything shown",
            d.url ? `${API}${d.url}` : `${plain}/variant?flags=${flags}`,
          );
        }
        await new Promise((ok) => setTimeout(ok, 2000)); // still preparing: ask again in 2 s
      }
      throw new Error(
        "Preparing this version is taking too long. Try again in a moment.",
      );
    } catch (e) {
      setRecError(
        e instanceof Error ? e.message : "Could not reach the traffic service.",
      );
    } finally {
      setRenderBusy("");
    }
  };

  /**
   * Visibility changes: store the new switches, and if this recording is already loaded in the player,
   * refresh the picture right away. It goes through the same openVariant path as the Play button, so
   * nothing new is started on the server: a combination that already exists (including "as recorded")
   * is served as-is, and only a never-seen combination is prepared once.
   * If nothing is playing yet, we only store the switches: Play still starts it, as before.
   */
  const applySwitches = (r: Recording, next: Switches) => {
    setSwitches((all) => ({ ...all, [r.fileName]: next }));
    if (playing?.name === r.fileName && renderBusy !== r.fileName)
      void openVariant(r, "play", next);
  };
  const setSwitch = (r: Recording, key: keyof Switches, value: boolean) =>
    applySwitches(r, { ...switchesFor(r), [key]: value });
  const resetSwitches = (r: Recording) => {
    const asRecorded = parseFlags(r.recordedFlags);
    if (!asRecorded) return;
    setSwitches((all) => {
      const next = { ...all };
      delete next[r.fileName];
      return next;
    });
    if (playing?.name === r.fileName && renderBusy !== r.fileName)
      void openVariant(r, "play", asRecorded);
  };

  const removeRec = async (name: string) => {
    if (!window.confirm(`Delete this recording?\n${name}`)) return;
    await send(`${BASE}/recordings/${encodeURIComponent(name)}`, {
      method: "DELETE",
    });
    if (playing?.name === name) setPlaying(null);
    loadRecs();
  };

  /* ---------- view helpers ---------- */
  const dot =
    state === "running"
      ? "bg-emerald-400"
      : state === "error"
        ? "bg-rose-400"
        : active
          ? "bg-amber-400"
          : "bg-slate-500";
  const idleText =
    tab === "live"
      ? "Paste a stream link above and press Start."
      : tab === "video"
        ? "Choose a video above and press Analyse."
        : "Paste a video link above and press Analyse.";
  const shown =
    playing && current && playing.name === current.fileName ? playing : null;
  const currentSw = current ? switchesFor(current) : DEFAULT_SW;
  const currentDone = current
    ? current.status === "ready" || current.status === "ready-no-h264"
    : false;
  const currentBusy = !!current && renderBusy === current.fileName;
  const madeFlags = current ? parseFlags(current.recordedFlags) : null;
  const madeHidden = madeFlags ? hiddenNames(madeFlags) : [];

  return (
    <Workspace>
      <div className="tm-text">

        {/* ------------------------------------------------ header */}
        <PageHeader
          icon={Car}
          title="Traffic Management"
          subtitle="Track vehicles, speed, lane changes and plates on live camera streams and video files."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Pill>
                <span className={`h-2 w-2 rounded-full ${dot}`} />
                {STATE_TEXT[state]}
              </Pill>
              <Pill>
                <span
                  className={`h-2 w-2 rounded-full ${hubOk ? "bg-emerald-400" : "bg-amber-400"}`}
                />
                {hubOk ? "Live feed connected" : "Live feed reconnecting…"}
              </Pill>
            </div>
          }
        />

        {/* ------------------------------------------------ tabs */}
        <div
          role="tablist"
          className="mt-4 flex w-full max-w-2xl gap-1 rounded-xl border border-white/[0.08] bg-[#090b11] p-1"
        >
          {TABS.map(([id, label, icon]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`${tabBtn(tab === id)} whitespace-nowrap ${focus}`}
            >
              <Icon d={ICONS[icon]} className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>

        {tab !== "recordings" ? (
          <div className="mt-5 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
            {/* ============================================ main column */}
            <div className="min-w-0 space-y-5">
              {/* source */}
              <section className={`${card} p-4`}>
                <h2 className="mb-4 text-lg font-semibold text-white">
                  {tab === "live"
                    ? "Camera stream"
                    : tab === "video"
                      ? "Video file"
                      : "Video link"}
                </h2>
                <div className="flex flex-col gap-3 md:flex-row">
                  {tab === "live" && (
                    <input
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      disabled={locked}
                      onKeyDown={(e) => e.key === "Enter" && !locked && begin()}
                      placeholder="rtsp://user:pass@ip:554/stream  or  0 for a local camera"
                      aria-label="Stream link"
                      className={`${field} flex-1`}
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
                      className={`${field} flex-1 py-1.5 text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-500/15 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-indigo-300`}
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
                      className={`${field} flex-1`}
                    />
                  )}
                  <div className="flex gap-2">
                    <button
                      onClick={begin}
                      disabled={locked}
                      className={`${btnPrimary} min-w-[120px] ${focus}`}
                    >
                      <Icon d={ICONS.play} className="h-4 w-4" />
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
                      className={`flex h-10 items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/12 px-4 text-sm font-semibold text-rose-200 hover:bg-rose-500/20 disabled:opacity-40 ${focus}`}
                    >
                      <Icon d={ICONS.stop} className="h-4 w-4" />
                      Stop
                    </button>
                    <button
                      onClick={clearAll}
                      disabled={locked}
                      className={`flex h-10 items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.03] px-4 text-sm font-semibold text-slate-200 hover:border-white/25 disabled:opacity-40 ${focus}`}
                    >
                      <Icon d={ICONS.x} className="h-4 w-4" />
                      Clear
                    </button>
                  </div>
                </div>
                {tab === "live" && (
                  <p className="mt-3.5 text-xs text-slate-400">
                    Use an RTSP link or a camera number, or add a camera in{" "}
                    <Link href="/cameras" className="font-medium text-cyan-400 underline underline-offset-4 hover:text-cyan-300">
                      Cameras
                    </Link>
                    .
                  </p>
                )}
                {error && (
                  <div
                    role="alert"
                    className="mt-4 break-words rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300"
                  >
                    {error}
                  </div>
                )}
              </section>

              {/* viewer */}
              <section className={`${card} overflow-hidden`}>
                <div className="relative aspect-video max-h-[620px] w-full bg-[#040508]">
                  {image ? (
                    <img
                      src={image}
                      alt="Annotated traffic view"
                      className="h-full w-full object-contain"
                    />
                  ) : tab === "video" && preview ? (
                    <video
                      src={preview}
                      controls
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center px-4 text-center text-sm text-slate-500">
                      {state === "starting"
                        ? "Connecting to the stream…"
                        : idleText}
                    </div>
                  )}
                  {state === "running" && image && (
                    <span className="absolute left-4 top-4 flex items-center gap-2 rounded-full border border-white/10 bg-[#0b0d14]/85 px-3 py-1 text-xs font-medium text-slate-100 backdrop-blur">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
                      {tab === "live" ? "Live" : "Analysing"}
                    </span>
                  )}
                </div>
                {stats.progress != null && active && (
                  <div
                    className="h-1 bg-[#090b11]"
                    role="progressbar"
                    aria-valuenow={Math.round(stats.progress * 100)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400"
                      style={{ width: `${Math.min(100, stats.progress * 100)}%` }}
                    />
                  </div>
                )}
                <div
                  role="status"
                  className="flex flex-wrap items-center gap-x-6 gap-y-1.5 border-t border-white/[0.07] px-5 py-3 text-xs text-slate-300"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <span className={`h-2 w-2 rounded-full ${dot}`} />
                    {STATE_TEXT[state]}
                  </span>
                  <span className="text-slate-400">
                    Vehicles in view:{" "}
                    <b className="font-mono text-slate-100 tabular-nums">
                      {active || stats.unique ? stats.vehicles_now : "--"}
                    </b>
                  </span>
                  {stats.fps > 0 && active && (
                    <span className="font-mono text-cyan-300 tabular-nums">
                      {stats.fps.toFixed(1)} fps
                    </span>
                  )}
                  {message && (
                    <span
                      className={
                        state === "error" ? "text-rose-400" : "text-slate-300"
                      }
                    >
                      {message}
                    </span>
                  )}
                </div>
              </section>

              {/* stats */}
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 2xl:grid-cols-5">
                <Stat label="Vehicles seen" value={stats.unique} />
                <Stat label="Lane changes" value={stats.lane_events} />
                <Stat label="Speeding" value={stats.speed_events} />
                <Stat label="Plates read" value={stats.plates} />
                <Stat
                  label="Average speed"
                  value={stats.avg_speed ? `${stats.avg_speed.toFixed(0)}` : "--"}
                  unit="km/h"
                />
              </div>

              {/* violations + objects */}
              <div className="grid gap-4 2xl:grid-cols-2">
                <section className={`${card} p-4`}>
                  <div className="mb-4 flex items-baseline justify-between gap-3">
                    <h2 className="text-lg font-semibold text-white">
                      Violations log
                    </h2>
                    <span className="text-sm text-slate-400">
                      {events.length} events
                    </span>
                  </div>
                  <div className="flex max-h-[520px] min-h-40 flex-col gap-3 overflow-y-auto pr-1">
                    {events.length === 0 ? (
                      <p className="m-auto py-4 text-center text-sm text-slate-500">
                        No violations yet. They appear here as they happen.
                      </p>
                    ) : (
                      events.map((e) => (
                        <ViolationCard
                          key={e.id}
                          e={e}
                          plate={plates[String(e.trackId)]}
                        />
                      ))
                    )}
                  </div>
                </section>

                <section className={`${card} p-4`}>
                  <div className="mb-4 flex items-baseline justify-between gap-3">
                    <h2 className="text-lg font-semibold text-white">
                      Objects detected
                    </h2>
                    <span className="text-sm text-slate-400">
                      {seen.length} shown
                    </span>
                  </div>
                  <div className="max-h-[520px] min-h-40 overflow-auto rounded-xl border border-white/[0.07] bg-[#090b11]">
                    <div className="sticky top-0 grid grid-cols-[1.8fr_1fr_1fr] gap-3 border-b border-white/[0.07] bg-[#11141f] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      <span>Object</span>
                      <span>First seen</span>
                      <span>Last seen</span>
                    </div>
                    {seen.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-500">
                        No objects detected.
                      </div>
                    ) : (
                      seen.map((o) => (
                        <div
                          key={o.id}
                          className="grid grid-cols-[1.8fr_1fr_1fr] gap-3 border-b border-white/[0.06] px-4 py-2.5 text-xs transition-colors last:border-b-0 hover:bg-white/[0.03]"
                        >
                          <span className="min-w-0 truncate text-slate-100">
                            Vehicle #{o.id}
                            {o.lane && (
                              <span className="text-slate-400"> · {o.lane}</span>
                            )}
                            {o.speed != null && (
                              <span className="font-mono text-slate-400">
                                {" "}
                                · {o.speed.toFixed(0)} km/h
                              </span>
                            )}
                            {o.plate && (
                              <span className="font-mono text-cyan-300"> · {o.plate}</span>
                            )}
                          </span>
                          <span className="font-mono text-slate-300">{time(o.first)}</span>
                          <span className="font-mono text-slate-300">{time(o.last)}</span>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>
            </div>

            {/* ============================================ settings panel */}
            <aside className={`${card} min-w-0 space-y-5 p-4 xl:sticky xl:top-4`}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-white">Settings</h2>
                {locked && (
                  <span className="text-xs text-amber-300">
                    Locked while running
                  </span>
                )}
              </div>

              <PanelSection title="Detection mode">
                <div
                  role="radiogroup"
                  aria-label="Detection mode"
                  className="space-y-2.5"
                >
                  {MODES.map(([id, title, hint]) => (
                    <button
                      key={id}
                      role="radio"
                      aria-checked={mode === id}
                      disabled={locked}
                      onClick={() => setMode(id)}
                      className={`flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors disabled:opacity-60 ${focus} ${
                        mode === id
                          ? "border-indigo-500/45 bg-indigo-500/12"
                          : "border-white/[0.08] bg-[#090b11] hover:border-white/20"
                      }`}
                    >
                      <span
                        className={`mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                          mode === id ? "border-indigo-400" : "border-slate-500"
                        }`}
                      >
                        {mode === id && (
                          <span className="h-2 w-2 rounded-full bg-indigo-400" />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-slate-100">
                          {title}
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-400">
                          {hint}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </PanelSection>

              <PanelSection title="Calibration">
                {doLane && (
                  <CalibPicker
                    label="Lane calibration"
                    value={lanesFile}
                    files={calibs.lanes}
                    folder={calibs.laneFolder ?? calibs.folder}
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
                    folder={calibs.speedFolder ?? calibs.folder}
                    disabled={locked}
                    onChange={setSpeedFile}
                    onUpload={(f) => uploadCalib("speed", f)}
                  />
                )}
                <button
                  onClick={loadCalibs}
                  disabled={locked}
                  className={`flex h-9 items-center gap-2 rounded-xl border border-white/[0.1] bg-[#090b11] px-3 text-xs font-medium text-slate-200 hover:border-white/25 disabled:opacity-60 ${focus}`}
                >
                  <Icon d={ICONS.refresh} className="h-3.5 w-3.5" />
                  Rescan files
                </button>
              </PanelSection>

              <PanelSection title="Parameters">
                {doSpeed && (
                  <Slider
                    label="Speed limit"
                    value={`${limit} km/h`}
                    min={10}
                    max={200}
                    step={5}
                    raw={limit}
                    onChange={setLimit}
                    disabled={locked}
                  />
                )}
                <Slider
                  label="Detection confidence"
                  value={Number(conf).toFixed(2)}
                  min={0.05}
                  max={0.95}
                  step={0.05}
                  raw={conf}
                  onChange={setConf}
                  disabled={locked}
                />
                <label className="block">
                  <span className="mb-1.5 block text-sm text-slate-300">
                    Plate format
                  </span>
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
                </label>
              </PanelSection>

              <PanelSection
                title="Display"
                hint="These apply when you press Start."
              >
                <Toggle
                  label="Hide lane colors"
                  checked={hideLaneColors}
                  onChange={setHideLaneColors}
                  disabled={locked}
                />
                <Toggle
                  label="Hide speed zone"
                  checked={hideSpeedZone}
                  onChange={setHideSpeedZone}
                  disabled={locked}
                />
                <Toggle
                  label="Hide vehicles outside lanes"
                  checked={hideOutside}
                  onChange={setHideOutside}
                  disabled={locked}
                />
                <Toggle
                  label="Hide plates"
                  checked={hidePlates}
                  onChange={setHidePlates}
                  disabled={locked}
                />
              </PanelSection>

              <PanelSection title="Options">
                <Toggle
                  label="Read plates only for violators"
                  checked={platesOnlyOnViolation}
                  onChange={setPOV}
                  disabled={locked}
                />
                <Toggle
                  label="Save result video"
                  checked={saveVideo}
                  onChange={setSaveVideo}
                  disabled={locked}
                />
              </PanelSection>
            </aside>
          </div>
        ) : (
          /* ============================================== recordings */
          <div className="mt-5">
            {recError && (
              <div
                role="alert"
                className="mb-5 break-words rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300"
              >
                {recError}
              </div>
            )}

            {recs.length === 0 ? (
              <section
                className={`${card} flex flex-col items-center gap-3 px-5 py-10 text-center`}
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/[0.08] bg-[#171c2b] text-indigo-300">
                  <Icon d={ICONS.film} className="h-6 w-6" />
                </span>
                <h2 className="text-lg font-semibold text-white">
                  No recordings yet
                </h2>
                <p className="max-w-md text-sm text-slate-400">
                  Turn on “Save result video” in the settings panel, then run an
                  analysis. Your recording will appear here.
                </p>
              </section>
            ) : (
              <div className="grid items-start gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
                {/* ---------- list */}
                <section className={`${card} p-4`}>
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-lg font-semibold text-white">
                      Recordings{" "}
                      <span className="text-sm font-normal text-slate-400">
                        ({recs.length})
                      </span>
                    </h2>
                    <button
                      onClick={loadRecs}
                      aria-label="Refresh list"
                      className={`rounded-lg p-2 text-slate-300 hover:bg-white/[0.04] ${focus}`}
                    >
                      <Icon d={ICONS.refresh} className="h-4 w-4" />
                    </button>
                  </div>
                  <ul className="max-h-[640px] space-y-2.5 overflow-y-auto pr-1">
                    {recs.map((r) => {
                      const st = REC_STATUS[r.status] ?? {
                        text: r.status,
                        cls: "border border-slate-500/30 bg-slate-500/10 text-slate-300",
                      };
                      const isSelected = current?.fileName === r.fileName;
                      return (
                        <li key={r.fileName}>
                          <div
                            className={`flex items-center gap-1 rounded-xl border pr-2 transition-colors ${
                              isSelected
                                ? "border-indigo-500/45 bg-indigo-500/12"
                                : "border-white/[0.07] bg-[#090b11] hover:border-white/20"
                            }`}
                          >
                            <button
                              onClick={() => setSelected(r.fileName)}
                              aria-pressed={isSelected}
                              className={`flex min-w-0 flex-1 items-center gap-3 rounded-xl p-3 text-left ${focus}`}
                            >
                              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#171c2b] text-indigo-300">
                                <Icon d={ICONS.film} />
                              </span>
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-semibold text-slate-100">
                                  {fmtDate(r.createdAt)}
                                </span>
                                <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                                  {fmtMb(r.sizeBytes)}
                                  <span
                                    className={`rounded-md px-2 py-0.5 text-xs font-medium ${st.cls}`}
                                  >
                                    {st.text}
                                  </span>
                                  {(r.status === "ready" ||
                                    r.status === "ready-no-h264") &&
                                    !r.canRerender && (
                                      <span className="rounded-md border border-slate-500/30 bg-slate-500/10 px-2 py-0.5 text-xs text-slate-300">
                                        Original only
                                      </span>
                                    )}
                                </span>
                              </span>
                            </button>
                            {r.status !== "recording" &&
                              r.status !== "processing" && (
                                <button
                                  onClick={() => removeRec(r.fileName)}
                                  disabled={renderBusy === r.fileName}
                                  aria-label={`Delete recording from ${fmtDate(r.createdAt)}`}
                                  className={`rounded-lg p-2.5 text-red-400 hover:bg-red-500/10 disabled:opacity-50 ${focus}`}
                                >
                                  <Icon d={ICONS.trash} />
                                </button>
                              )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>

                {/* ---------- player */}
                {current && (
                  <section
                    className={`${card} overflow-hidden xl:sticky xl:top-4`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
                      <div className="min-w-0">
                        <h2 className="truncate text-lg font-semibold text-white">
                          {fmtDate(current.createdAt)}
                        </h2>
                        <p className="mt-0.5 truncate text-sm text-slate-400">
                          {current.fileName}
                        </p>
                      </div>
                      {shown && (
                        <span className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-xs font-medium text-cyan-300">
                          {shown.note}
                        </span>
                      )}
                    </div>

                    <div className="mx-5 mt-4 aspect-video max-h-[560px] overflow-hidden rounded-xl border border-white/[0.08] bg-[#040508]">
                      {shown ? (
                        <video
                          key={shown.src}
                          src={shown.src}
                          controls
                          autoPlay
                          onError={() => setPlayError(true)}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <div className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center text-sm text-slate-500">
                          <Icon
                            d={ICONS.play}
                            className="h-8 w-8 text-slate-600"
                          />
                          {currentBusy
                            ? "Preparing this version…"
                            : "Choose what to show below, then press Play."}
                        </div>
                      )}
                    </div>
                    {playError && shown && (
                      <p className="mx-5 mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-300">
                        This browser can&apos;t play this video. It was saved
                        without ffmpeg, so install ffmpeg and record again, or
                        download it and open it in VLC.
                      </p>
                    )}

                    {currentDone && current.canRerender ? (
                      <div className="px-5 pt-5">
                        <h3 className="mb-3 text-base font-semibold text-white">
                          What to show in this video
                        </h3>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Toggle
                            label="Hide lane colors"
                            checked={currentSw.lanes}
                            onChange={(v) => setSwitch(current, "lanes", v)}
                            disabled={currentBusy}
                          />
                          <Toggle
                            label="Hide speed zone"
                            checked={currentSw.zone}
                            onChange={(v) => setSwitch(current, "zone", v)}
                            disabled={currentBusy}
                          />
                          <Toggle
                            label="Hide vehicles outside lanes"
                            checked={currentSw.outside}
                            onChange={(v) => setSwitch(current, "outside", v)}
                            disabled={currentBusy}
                          />
                          <Toggle
                            label="Hide plates"
                            checked={currentSw.plates}
                            onChange={(v) => setSwitch(current, "plates", v)}
                            disabled={currentBusy}
                          />
                        </div>
                        <div className="mt-4 space-y-2 text-sm text-slate-400">
                          <p>
                            {madeFlags
                              ? `Made during detection ${madeHidden.length ? `hiding ${madeHidden.join(", ")}` : "with everything shown"}. The switches start from that.`
                              : "This recording was made before its settings were remembered, so these switches are only a starting point and may not match the original video. Press Play to build exactly what is shown."}
                          </p>
                          {madeFlags && switches[current.fileName] && (
                            <button
                              type="button"
                              onClick={() => resetSwitches(current)}
                              disabled={currentBusy}
                              className={`rounded text-cyan-400 hover:text-cyan-300 disabled:opacity-50 ${focus}`}
                            >
                              Reset to as recorded
                            </button>
                          )}
                          <p>
                            A new combination takes a moment to prepare the first
                            time, then it is kept for next time.
                          </p>
                        </div>
                      </div>
                    ) : currentDone ? (
                      <p className="px-5 pt-5 text-sm text-slate-400">
                        This recording was saved before display options existed,
                        so only the original video is available.
                      </p>
                    ) : null}

                    <div className="flex flex-wrap gap-3 p-5">
                      <button
                        onClick={() => openVariant(current, "play")}
                        disabled={!currentDone || !!renderBusy}
                        className={`${btnPrimary} min-w-[130px] ${focus}`}
                      >
                        <Icon d={ICONS.play} className="h-4 w-4" />
                        {currentBusy ? "Preparing…" : "Play"}
                      </button>
                      <button
                        onClick={() => openVariant(current, "download")}
                        disabled={!currentDone || !!renderBusy}
                        className={`flex h-10 items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.03] px-4 text-sm font-semibold text-slate-100 hover:border-white/25 disabled:opacity-50 ${focus}`}
                      >
                        <Icon d={ICONS.download} className="h-4 w-4" />
                        Download
                      </button>
                      {!currentDone && (
                        <span className="self-center text-sm text-slate-400">
                          Available once the recording is ready.
                        </span>
                      )}
                    </div>
                  </section>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </Workspace>
  );
}

/* ------------------------------------------------------ small components */

function Icon({ d, className = "h-5 w-5" }: { d: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#11141f] px-3 py-1 text-xs font-medium text-slate-200">
      {children}
    </span>
  );
}

function PanelSection({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-400">{title}</h3>
        {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function Toggle({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors disabled:opacity-60 ${focus} ${
        checked
          ? "border-indigo-500/45 bg-indigo-500/12"
          : "border-white/[0.08] bg-[#090b11] hover:border-white/20"
      }`}
    >
      <span className="text-xs font-medium text-slate-100">{label}</span>
      <span
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${checked ? "bg-indigo-500" : "bg-white/10"}`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${checked ? "left-[18px]" : "left-0.5"}`}
        />
      </span>
    </button>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  raw,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  min: number;
  max: number;
  step: number;
  raw: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-2 flex items-center justify-between text-xs text-slate-300">
        {label}
        <b className="font-mono text-xs text-cyan-300">{value}</b>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={raw}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="w-full accent-indigo-500"
      />
    </label>
  );
}

function CalibPicker({
  label,
  value,
  files,
  folder,
  disabled,
  onChange,
  onUpload,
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
    <div className="min-w-0">
      <label className="block">
        <span className="mb-1.5 flex items-center gap-2 text-sm text-slate-300">
          {label}
          {!value && (
            <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-300">
              required
            </span>
          )}
        </span>
        <select
          className={`${field} truncate`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
        >
          <option value="">(none)</option>
          {files.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </label>
      {files.length === 0 && (
        <p className="mt-2 break-all text-xs leading-relaxed text-amber-300">
          No .json files found{folder ? ` in ${folder}` : ""}. Add them there
          and press Rescan files, or upload one below.
        </p>
      )}
      <label
        className={`mt-2.5 inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-cyan-400 hover:text-cyan-300 ${disabled ? "pointer-events-none opacity-60" : ""}`}
      >
        <Icon d={ICONS.upload} className="h-4 w-4 shrink-0" />
        Upload a .json file instead
        <input
          type="file"
          accept=".json,application/json"
          disabled={disabled}
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUpload(f);
            e.target.value = "";
          }}
        />
      </label>
    </div>
  );
}

function Stat({
  label,
  value,
  unit,
}: {
  label: string;
  value: string | number;
  unit?: string;
}) {
  return (
    <div className={`${card} px-4 py-3.5`}>
      <span className="block text-xs text-slate-400">{label}</span>
      <strong className="mt-1.5 block text-xl font-semibold text-white tabular-nums">
        {value}
        {unit && value !== "--" && (
          <span className="ml-1.5 text-xs font-normal text-slate-400">
            {unit}
          </span>
        )}
      </strong>
    </div>
  );
}

function ViolationCard({ e, plate }: { e: LiveEvent; plate?: string }) {
  const speeding = e.kind === "speed";
  return (
    <div className="flex items-center gap-4 rounded-xl border border-white/[0.07] bg-[#090b11] p-3.5 transition-colors hover:border-indigo-500/40">
      {e.thumbBase64 ? (
        <img
          src={`data:image/jpeg;base64,${e.thumbBase64}`}
          alt={`Vehicle ${e.trackId}`}
          className="h-16 w-24 shrink-0 rounded-lg object-cover"
        />
      ) : (
        <div className="h-16 w-24 shrink-0 rounded-lg bg-[#171c2b]" />
      )}
      <div className="min-w-0 flex-1">
        <span
          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
            speeding
              ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
              : "border-amber-500/30 bg-amber-500/10 text-amber-300"
          }`}
        >
          {speeding ? "Overspeed" : "Lane change"}
        </span>
        <div className="mt-1.5 truncate text-sm font-semibold text-slate-100">
          {e.detail}
        </div>
        <div className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
          {e.id} · track #{e.trackId} · t={e.ts.toFixed(1)}s
        </div>
      </div>
      <span
        className={`shrink-0 rounded-lg border px-3 py-1.5 font-mono text-xs font-medium ${
          plate
            ? "border-cyan-400/35 bg-cyan-400/10 text-cyan-300"
            : "border-white/[0.08] text-slate-500"
        }`}
      >
        {plate || "No plate"}
      </span>
    </div>
  );
}