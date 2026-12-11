"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MODELS, ModelId, useEnabledModels } from "../lib/models";
import { Camera, withLogin } from "../lib/cameras";
import {
  DEFAULT_TRAFFIC,
  MODE_HELP,
  MODE_LABEL,
  PLATE_FORMATS,
  TRAFFIC_BACKEND_ID,
  TrafficMode,
  TrafficSettings,
  needsLane,
  needsSpeed,
  validateTraffic,
  findTrafficId,
} from "../lib/traffic";
import { CameraRecord, errorMessage, getCameras, syncCamerasWithResult } from "../lib/setup/api";
import MultiLiveStream from "./MultiLiveStream";

const API = process.env.NEXT_PUBLIC_API_URL;

// Traffic Management's id in MODELS (found by name, so the panel opens whatever the id is)
const TRAFFIC_ID = findTrafficId(MODELS);

type TestResult = {
  ok: boolean;
  width?: number;
  height?: number;
  ms?: number;
  preview?: string | null;
  error?: string | null;
};

// ---------------------------------------------------------------
// Backend <-> UI mapping. The backend (App_Data/cameras.json) is the only store.
// ---------------------------------------------------------------
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Removes "user:pass@" from a stream URL (the login is re-added by withLogin when needed). */
const stripLogin = (url: string) => url.replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/@\s]*@/i, "$1");

function fromBackend(r: CameraRecord): Camera {
  const username = typeof r.username === "string" ? r.username : "";
  const password = typeof r.password === "string" ? r.password : "";
  const raw = Array.isArray(r.modules) ? r.modules : (r.models ?? []);
  // the server only knows the module as "traffic"
  const modules = raw.map((m) => (String(m) === TRAFFIC_BACKEND_ID ? TRAFFIC_ID : String(m))) as ModelId[];
  return {
    id: r.id ?? crypto.randomUUID(),
    name: r.name,
    location: r.location,
    // when a login is stored separately the URL is shown without it
    url: username ? stripLogin(r.url) : r.url,
    username,
    password,
    modules,
    traffic: isRecord(r.traffic) ? (r.traffic as unknown as TrafficSettings) : undefined,
    status: "unknown",
  };
}

function toBackend(c: Camera): CameraRecord {
  const modules = c.modules.map((m) => (m === TRAFFIC_ID ? TRAFFIC_BACKEND_ID : m));
  return {
    id: c.id,
    name: c.name,
    location: c.location,
    url: withLogin(c),
    username: c.username,
    password: c.password,
    models: modules as ModelId[],
    modules,
    traffic: c.modules.includes(TRAFFIC_ID as ModelId) ? (c.traffic ?? DEFAULT_TRAFFIC) : null,
  };
}

const loadFromBackend = async (): Promise<Camera[]> => (await getCameras()).map(fromBackend);

/** Backend list + the live-only state (status, size, last check) we already know for the same camera. */
function reconcile(known: Camera[], backend: Camera[]): Camera[] {
  const byId = new Map(known.map((c) => [c.id, c]));
  return backend.map((b) => {
    const p = byId.get(b.id);
    return p && p.url === b.url
      ? { ...b, status: p.status, width: p.width, height: p.height, checkedAt: p.checkedAt, error: p.error }
      : b;
  });
}

type MutationResult = {
  error: string | null; // the request itself failed
  rejected: string[]; // reasons reported by the server
  dropped: Camera[]; // sent, but not present after reloading
  after: Camera[]; // what the backend holds now
};

// ---------------------------------------------------------------
// Card video
// ---------------------------------------------------------------
function CardVideo({
  camera,
  paused,
  fallback,
}: {
  camera: Camera;
  paused: boolean;
  fallback: React.ReactNode;
}) {
  // A failure belongs to one version of the camera (its URL and last test). When the camera is
  // edited or re-tested the key changes, so the failure no longer matches and the stream is retried
  // without any effect or reset.
  const key = `${camera.url}|${camera.checkedAt ?? ""}`;
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const failed = failedKey === key;

  if (paused || failed) return <>{fallback}</>;

  const src = `${API}/api/FaceRecognition/stream/mjpeg?url=${encodeURIComponent(withLogin(camera))}`;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={camera.name}
      className="h-full w-full object-cover"
      onError={() => setFailedKey(key)}
    />
  );
}

type Filter = "all" | "online" | "offline";

// force = true when a person pressed a button (it tries again right away).
// force = false for automatic checks (they respect the backend's pause).
async function testStream(url: string, force = true): Promise<TestResult> {
  try {
    const response = await fetch(`${API}/api/Cameras/test`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, force }),
    });
    if (!response.ok) return { ok: false, error: (await response.text()) || `Request failed (${response.status})` };
    return await response.json();
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not reach the server." };
  }
}

const inputClass =
  "mt-1.5 w-full rounded-md border border-slate-700 bg-[#18253a] px-3 py-2.5 text-xs text-white outline-none focus:border-blue-500";

const sectionLabel = "mt-4 text-[10px] font-semibold uppercase tracking-wider text-slate-500";

// ---------------------------------------------------------------
// Calibration picker: dropdown of saved files + upload of a new .json
// ---------------------------------------------------------------
function CalibrationPicker({
  label,
  kind,
  value,
  required,
  onChange,
}: {
  label: string;
  kind: "lane" | "speed";
  value: string;
  required: boolean;
  onChange: (name: string) => void;
}) {
  const [files, setFiles] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [uploading, setUploading] = useState(false);

  const [folder, setFolder] = useState(""); // where uploads are saved on the server
  const [serverDown, setServerDown] = useState(false);
  const [reloadKey, setReloadKey] = useState(0); // bump to scan the server's folders again (Rescan, upload)
  const [scannedKey, setScannedKey] = useState(-1); // the reloadKey of the last finished scan
  const scanning = scannedKey !== reloadKey;

  useEffect(() => {
    let alive = true;
    fetch(`${API}/api/TrafficCalibration?kind=${kind}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: { folder: string; files: string[] }) => {
        if (!alive) return;
        setFiles(data.files);
        setFolder(data.folder);
        setServerDown(false);
        setScannedKey(reloadKey);
      })
      .catch(() => {
        if (!alive) return;
        setServerDown(true);
        setScannedKey(reloadKey);
      });
    return () => {
      alive = false;
    };
  }, [kind, reloadKey]);

  const upload = async (file: File | undefined, input: HTMLInputElement) => {
    if (!file) return;
    setMsg("");
    if (!file.name.toLowerCase().endsWith(".json")) {
      setMsg("Only .json files are allowed.");
      input.value = "";
      return;
    }
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const r = await fetch(`${API}/api/TrafficCalibration/${kind}`, { method: "POST", body });
      if (!r.ok) {
        setMsg((await r.text()) || "Upload failed.");
      } else {
        const { name } = await r.json();
        setReloadKey((k) => k + 1);
        onChange(name);
      }
    } catch {
      setMsg("Could not reach the server.");
    }
    setUploading(false);
    input.value = "";
  };

  // keep a saved value visible even if the server list does not contain it
  const options = value && !files.includes(value) ? [value, ...files] : files;

  return (
    <div className="mt-3">
      <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-300">
        {label}
        {required && (
          <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-300">
            required for this mode
          </span>
        )}
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          disabled={scanning}
          className="ml-auto rounded-md border border-slate-600 px-2 py-0.5 text-[10px] font-medium text-slate-300 hover:border-slate-400 disabled:opacity-50"
        >
          {scanning ? "Scanning…" : "⟳ Rescan"}
        </button>
      </div>
      <select className={inputClass} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Select a calibration file…</option>
        {options.map((f) => (
          <option key={f} value={f}>
            {f}
          </option>
        ))}
      </select>
      {!scanning &&
        (serverDown ? (
          <p className="mt-1 text-[11px] text-red-400">Cannot reach the server to list the files.</p>
        ) : files.length === 0 ? (
          <p className="mt-1 text-[11px] text-amber-400">
            No .json files found. Copy your {kind} calibration files into <span className="font-mono">{folder}</span> (or set
            Traffic:CalibrationFolder in appsettings.json), then press Rescan.
          </p>
        ) : (
          <p className="mt-1 text-[11px] text-slate-500">{files.length} file(s) found</p>
        ))}
      <p className="mt-2 text-[11px] text-slate-400">Or upload a {kind} calibration file (.json)</p>
      <input
        type="file"
        accept=".json,application/json"
        disabled={uploading}
        onChange={(e) => void upload(e.target.files?.[0], e.target)}
        className="mt-1 w-full rounded-md border border-slate-700 bg-[#18253a] px-2 py-1.5 text-xs text-slate-300 file:mr-3 file:rounded file:border file:border-slate-600 file:bg-slate-700/40 file:px-2 file:py-1 file:text-xs file:text-slate-200"
      />
      {uploading && <p className="mt-1 text-[11px] text-slate-400">Uploading…</p>}
      {msg && <p className="mt-1 text-[11px] text-red-400">{msg}</p>}
    </div>
  );
}

// ---------------------------------------------------------------
// Traffic Management settings panel
// ---------------------------------------------------------------
function TrafficPanel({
  value,
  onChange,
}: {
  value: TrafficSettings;
  onChange: (next: TrafficSettings) => void;
}) {
  const set = <K extends keyof TrafficSettings>(key: K, v: TrafficSettings[K]) => onChange({ ...value, [key]: v });

  // plate formats = the OCR profiles the server knows about
  const [profiles, setProfiles] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    fetch(`${API}/api/TrafficCalibration/plate-profiles`)
      .then((r) => (r.ok ? r.json() : []))
      .then((list: string[]) => alive && setProfiles(list))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const plateOptions = Array.from(new Set([...PLATE_FORMATS, ...profiles, value.plateFormat]));

  const modes: TrafficMode[] = ["lane", "speed", "full"];
  const displayFlags: { key: "hideLaneColors" | "hideSpeedZone" | "hideOutsideLanes" | "hidePlates"; label: string }[] = [
    { key: "hideLaneColors", label: "Hide lane colors" },
    { key: "hideSpeedZone", label: "Hide speed zone" },
    { key: "hideOutsideLanes", label: "Hide vehicles outside lanes" },
    { key: "hidePlates", label: "Hide plates" },
  ];

  return (
    <div className="mt-5 rounded-lg border border-slate-800 bg-[#101b2e] p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-white">Traffic Management</h3>
        <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
          ANPR INTEGRATED
        </span>
      </div>
      <p className="mt-1 text-[11px] text-slate-400">
        Choose what to detect and pick or upload the calibration files you already created for this camera.
      </p>

      <p className={sectionLabel}>Detection mode</p>
      <div className="mt-2 space-y-2">
        {modes.map((m) => (
          <label key={m} className="flex cursor-pointer items-center gap-2 text-xs text-slate-200">
            <input
              type="radio"
              name="traffic-mode"
              checked={value.mode === m}
              onChange={() => set("mode", m)}
              className="accent-blue-500"
            />
            {MODE_LABEL[m]}
          </label>
        ))}
      </div>
      <p className="mt-3 rounded-md border border-slate-800 bg-[#0b1425] p-3 text-[11px] text-slate-400">
        {MODE_HELP[value.mode]}
      </p>

      <p className={sectionLabel}>Calibration</p>
      <CalibrationPicker
        label="Lane calibration"
        kind="lane"
        value={value.laneCalibration}
        required={needsLane(value.mode)}
        onChange={(n) => set("laneCalibration", n)}
      />
      <CalibrationPicker
        label="Speed calibration"
        kind="speed"
        value={value.speedCalibration}
        required={needsSpeed(value.mode)}
        onChange={(n) => set("speedCalibration", n)}
      />

      <p className={sectionLabel}>Parameters</p>
      <label className="mt-3 block text-[11px] font-semibold text-slate-300">
        Speed limit (km/h): <span className="text-white">{value.speedLimit}</span>
        <input
          type="range"
          min={10}
          max={200}
          step={5}
          value={value.speedLimit}
          onChange={(e) => set("speedLimit", Number(e.target.value))}
          className="mt-1.5 w-full accent-blue-500"
        />
      </label>
      <label className="mt-3 block text-[11px] font-semibold text-slate-300">
        Vehicle detection confidence: <span className="text-white">{value.confidence.toFixed(2)}</span>
        <input
          type="range"
          min={0.05}
          max={0.95}
          step={0.05}
          value={value.confidence}
          onChange={(e) => set("confidence", Number(e.target.value))}
          className="mt-1.5 w-full accent-blue-500"
        />
      </label>
      <label className="mt-3 block text-[11px] font-semibold text-slate-300">
        Plate format
        <select className={inputClass} value={value.plateFormat} onChange={(e) => set("plateFormat", e.target.value)}>
          {plateOptions.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </label>

      <p className={sectionLabel}>Display</p>
      <div className="mt-2 space-y-2">
        {displayFlags.map((d) => (
          <label key={d.key} className="flex cursor-pointer items-center gap-2 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={value[d.key]}
              onChange={(e) => set(d.key, e.target.checked)}
              className="accent-blue-500"
            />
            {d.label}
          </label>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-slate-500">These apply when analysis runs.</p>
    </div>
  );
}

// ---------------------------------------------------------------
// Add / edit form
// ---------------------------------------------------------------
function CameraForm({
  initial,
  enabled,
  onSave,
  onClose,
}: {
  initial: Camera | null;
  enabled: ModelId[];
  /** Resolves to an error message (the form stays open and shows it) or null when saved. */
  onSave: (camera: Camera, preview?: string) => Promise<string | null>;
  onClose: () => void;
}) {
  const [form, setForm] = useState<Camera>(
    initial ?? {
      id: "",
      name: "",
      location: "",
      url: "",
      username: "",
      password: "",
      modules: [],
      status: "unknown",
    }
  );
  const [error, setError] = useState("");
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<TestResult | null>(null);

  const set = <K extends keyof Camera>(key: K, value: Camera[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const toggle = (id: ModelId) => {
    const on = form.modules.includes(id);
    setForm((f) => ({
      ...f,
      modules: on ? f.modules.filter((m) => m !== id) : [...f.modules, id],
      // first time Traffic is ticked: start from the defaults
      traffic: id === TRAFFIC_ID && !on && !f.traffic ? { ...DEFAULT_TRAFFIC } : f.traffic,
    }));
  };

  const trafficOn = form.modules.includes(TRAFFIC_ID as ModelId);

  const validUrl = /^(rtsp|https?):\/\/\S+$/i.test(form.url.trim());

  const test = async () => {
    if (!validUrl) {
      setError("Enter a valid rtsp://, http:// or https:// link first.");
      return;
    }
    setError("");
    setTesting(true);
    setResult(await testStream(withLogin(form)));
    setTesting(false);
  };

  const save = async () => {
    if (saving) return;
    if (!form.name.trim() || !form.location.trim() || !form.url.trim()) {
      setError("Camera name, location and stream URL are required.");
      return;
    }
    if (!validUrl) {
      setError("The stream URL must start with rtsp://, http:// or https://");
      return;
    }
    if (trafficOn) {
      const problem = validateTraffic(form.traffic ?? DEFAULT_TRAFFIC);
      if (problem) {
        setError(problem);
        return;
      }
    }

    const camera: Camera = {
      ...form,
      id: form.id || crypto.randomUUID(),
      name: form.name.trim(),
      location: form.location.trim(),
      url: form.url.trim(),
      // settings are only kept while the module is ticked
      traffic: trafficOn ? form.traffic ?? { ...DEFAULT_TRAFFIC } : undefined,
      // If it was just tested, keep that result as the card status
      ...(result
        ? {
            status: result.ok ? "online" : "offline",
            width: result.width,
            height: result.height,
            checkedAt: new Date().toISOString(),
            error: result.error ?? undefined,
          }
        : {}),
    };

    setError("");
    setSaving(true);
    const problem = await onSave(camera, result?.preview ?? undefined);
    if (problem) {
      setError(problem);
      setSaving(false);
    }
    // on success the page closes this form
  };

  // Drawn straight into <body>, so the page's header and sidebar can never sit on top of it
  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && !saving && onClose()}
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-700 bg-[#0f1a2f] p-6">
        <div className="mb-5 flex items-start justify-between">
          <div>
            <h2 className="text-base font-bold text-white">
              {initial ? "Edit Camera Feed" : "Add Camera Feed"}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Configure the connection and choose which modules run on this camera.
            </p>
          </div>
          <button onClick={onClose} disabled={saving} className="text-slate-400 hover:text-white disabled:opacity-50" aria-label="Close">
            ✕
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-[11px] font-semibold text-slate-300">
            Camera Name *
            <input className={inputClass} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Exam Hall A - Front" />
          </label>
          <label className="text-[11px] font-semibold text-slate-300">
            Location / Area *
            <input className={inputClass} value={form.location} onChange={(e) => set("location", e.target.value)} placeholder="North Wing, Floor 2" />
          </label>
        </div>

        <label className="mt-4 block text-[11px] font-semibold text-slate-300">
          Stream URL *
          <input
            className={`${inputClass} font-mono`}
            value={form.url}
            onChange={(e) => {
              set("url", e.target.value);
              setResult(null);
            }}
            placeholder="rtsp://192.168.1.10:554/live/ch0  or  http://192.168.1.15:8080/video"
          />
        </label>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-[11px] font-semibold text-slate-300">
            Username (RTSP)
            <input className={inputClass} value={form.username} onChange={(e) => set("username", e.target.value)} autoComplete="off" />
          </label>
          <label className="text-[11px] font-semibold text-slate-300">
            Password (RTSP)
            <input type="password" className={inputClass} value={form.password} onChange={(e) => set("password", e.target.value)} autoComplete="new-password" />
          </label>
        </div>

        <p className="mt-5 text-[11px] font-semibold text-slate-300">Run purchased modules on this camera:</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {MODELS.map((m) => {
            const owned = enabled.includes(m.id);
            const on = form.modules.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                disabled={!owned}
                onClick={() => toggle(m.id)}
                title={owned ? m.description : "Not purchased. Ask your provider to enable it."}
                className={`rounded-md border px-3 py-2 text-xs transition ${
                  !owned
                    ? "cursor-not-allowed border-slate-800 text-slate-600"
                    : on
                    ? "border-blue-500 bg-blue-500/10 text-blue-300"
                    : "border-slate-700 text-slate-400 hover:text-white"
                }`}
              >
                {!owned ? "🔒 " : on ? "☑ " : "☐ "}
                {m.name}
              </button>
            );
          })}
        </div>

        {trafficOn && (
          <TrafficPanel
            value={form.traffic ?? DEFAULT_TRAFFIC}
            onChange={(next) => set("traffic", next)}
          />
        )}

        <div className="mt-5 rounded-lg border border-slate-800 bg-[#101b2e] p-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={test}
              disabled={testing}
              className="rounded-md border border-slate-600 px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-400 disabled:opacity-50"
            >
              {testing ? "Testing…" : "⟳ Test Connection"}
            </button>
            {result?.ok && (
              <span className="text-xs text-emerald-400">
                ● Connected · {result.width}×{result.height} · {result.ms} ms
              </span>
            )}
            {result && !result.ok && <span className="text-xs text-red-400">● {result.error}</span>}
          </div>
          {result?.ok && result.preview && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`data:image/jpeg;base64,${result.preview}`} alt="Camera preview" className="mt-3 max-h-40 rounded-md border border-slate-800" />
          )}
        </div>

        {error && (
          <p className="mt-4 rounded-md border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-400">{error}</p>
        )}

        <div className="mt-6 flex justify-end gap-3 border-t border-slate-800 pt-4">
          <button onClick={onClose} disabled={saving} className="px-3 py-2 text-xs text-slate-400 hover:text-white disabled:opacity-50">
            Cancel
          </button>
          <button
            onClick={() => void save()}
            disabled={saving}
            className="rounded-md bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
          >
            {saving ? "Saving…" : initial ? "Update Camera" : "Add Camera"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

// ---------------------------------------------------------------
// Live view popup: opens smoothly, starts by itself, saves the snapshot when closed
// ---------------------------------------------------------------
function CameraLiveModal({
  camera,
  enabled,
  onClose,
  onEdit,
}: {
  camera: Camera;
  enabled: ModelId[];
  onClose: () => void;
  onEdit: () => void;
}) {
  const [shown, setShown] = useState(false);
  const closing = useRef(false);
  const runModules = camera.modules.filter((m) => enabled.includes(m));

  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(true));
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = previous;
    };
  }, []);

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    setShown(false);
    window.setTimeout(onClose, 200); // let the fade-out finish, then remove (this saves the snapshot)
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Drawn straight into <body>, so the page's header and sidebar can never sit on top of it
  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className={`fixed inset-0 z-[1000] flex items-start justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm transition-opacity duration-200 ${
        shown ? "opacity-100" : "opacity-0"
      }`}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Live view: ${camera.name}`}
        className={`my-3 min-h-[94vh] w-[98vw] max-w-[1900px] rounded-xl border border-slate-700 bg-[#0b1425] p-8 shadow-2xl transition-all duration-200 ease-out ${
          shown ? "translate-y-0 scale-100 opacity-100" : "translate-y-6 scale-95 opacity-0"
        }`}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="truncate text-2xl font-bold">{camera.name}</h2>
            <p className="mt-1.5 text-sm text-slate-400">
              📍 {camera.location} · running{" "}
              {runModules.map((id) => MODELS.find((m) => m.id === id)?.name).join(" + ") || "no module"}
            </p>
          </div>
          <button
            onClick={close}
            className="rounded-md border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:text-white"
            aria-label="Close live view"
          >
            ✕ Close
          </button>
        </div>

        {runModules.length === 0 ? (
          <p className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-400">
            No module is assigned to this camera, so there is nothing to process.{" "}
            <button onClick={onEdit} className="underline">
              Edit the camera
            </button>{" "}
            and tick a module.
          </p>
        ) : (
          <MultiLiveStream
            key={camera.id}
            modelIds={runModules}
            url={withLogin(camera)}
            cameraName={camera.name}
            onUrlChange={() => {}}
            autoStart
            popup
            viewOnly
            cameraId={camera.id}
          />
        )}
      </div>
    </div>,
    document.body
  );
}

// ---------------------------------------------------------------
// Page
// ---------------------------------------------------------------
export default function CameraConfig() {
  const { enabled } = useEnabledModels();

  const [cameras, setCameras] = useState<Camera[]>([]);
  const camerasRef = useRef<Camera[]>([]); // always the latest list, readable inside async code
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState<{ tone: "error" | "warn"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<Camera | "new" | null>(null);
  const [openId, setOpenId] = useState<string | null>(null); // the card showing its live view
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [testing, setTesting] = useState<string[]>([]);

  const applyCameras = useCallback((list: Camera[]) => {
    camerasRef.current = list;
    setCameras(list);
  }, []);

  // The backend is the only store: read it on open (and on Retry). Nothing is written back from here.
  const load = useCallback(async () => {
    try {
      const list = await loadFromBackend();
      applyCameras(reconcile(camerasRef.current, list));
      setPhase("ready");
    } catch (e) {
      setLoadError(errorMessage(e));
      setPhase("error");
    }
  }, [applyCameras]);

  useEffect(() => {
    void load();
  }, [load]);

  const retry = () => {
    setPhase("loading");
    void load();
  };

  /**
   * The only write path. Re-reads the backend, applies one change to that fresh list (so edits made on
   * /settings/cameras are never overwritten), syncs, then reloads what the server really kept.
   */
  const mutate = async (apply: (fresh: Camera[]) => Camera[]): Promise<MutationResult> => {
    if (savingRef.current) {
      return { error: "Another change is still being saved. Try again in a moment.", rejected: [], dropped: [], after: camerasRef.current };
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const fresh = reconcile(camerasRef.current, await loadFromBackend());
      const next = apply(fresh);
      const { rejected } = await syncCamerasWithResult(next.map(toBackend));
      const after = reconcile(next, await loadFromBackend());
      applyCameras(after);
      const dropped = next.filter((c) => !after.some((a) => a.id === c.id));
      return { error: null, rejected, dropped, after };
    } catch (e) {
      // show what the server really has, so a failed change never lingers on screen
      try {
        applyCameras(reconcile(camerasRef.current, await loadFromBackend()));
      } catch {
        /* keep the current view */
      }
      return { error: errorMessage(e), rejected: [], dropped: [], after: camerasRef.current };
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const report = (r: MutationResult) => {
    const lines = r.rejected.length ? r.rejected : r.dropped.map((c) => `"${c.name}" was not stored by the server.`);
    if (r.error) setNotice({ tone: "error", text: r.error });
    else if (lines.length) setNotice({ tone: "warn", text: `The server did not accept: ${lines.join(" · ")}` });
  };

  const update = (id: string, change: Partial<Camera>) =>
    applyCameras(camerasRef.current.map((c) => (c.id === id ? { ...c, ...change } : c)));

  const testOne = async (camera: Camera, force = true) => {
    setTesting((t) => [...t, camera.id]);
    const result = await testStream(withLogin(camera), force);
    update(camera.id, {
      status: result.ok ? "online" : "offline",
      width: result.width,
      height: result.height,
      checkedAt: new Date().toISOString(),
      error: result.error ?? undefined,
    });
    if (result.preview) setPreviews((p) => ({ ...p, [camera.id]: result.preview! }));
    setTesting((t) => t.filter((id) => id !== camera.id));
  };

  // One at a time: IP cameras only allow a few connections
  const testAll = async (force = true) => {
    for (const camera of camerasRef.current) await testOne(camera, force);
  };

  const autoTested = useRef(false);

  useEffect(() => {
    if (phase !== "ready" || autoTested.current || cameras.length === 0) return;
    // flag is set inside the timeout so React Strict Mode's double-run
    // (which clears the first timeout) doesn't cancel the test for good
    const t = setTimeout(() => {
      autoTested.current = true;
      void testAll(false); // automatic check: respects the backend's pause
    }, 0);
    return () => clearTimeout(t);
  }, [phase, cameras]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (camera: Camera, preview?: string): Promise<string | null> => {
    setNotice(null);
    const r = await mutate((fresh) =>
      fresh.some((c) => c.id === camera.id) ? fresh.map((c) => (c.id === camera.id ? camera : c)) : [...fresh, camera]
    );
    if (r.error) return r.error;
    if (r.dropped.some((c) => c.id === camera.id)) {
      return r.rejected.length ? r.rejected.join(" · ") : "The server did not accept this camera.";
    }
    report({ ...r, dropped: [] }); // other cameras the server refused (if any)
    if (preview) setPreviews((p) => ({ ...p, [camera.id]: preview }));
    setEditing(null);
    return null;
  };

  const remove = async (camera: Camera) => {
    if (!window.confirm(`Delete "${camera.name}"?`)) return;
    setNotice(null);
    const r = await mutate((fresh) => fresh.filter((c) => c.id !== camera.id));
    if (!r.error && r.after.some((c) => c.id === camera.id)) {
      setNotice({ tone: "error", text: `"${camera.name}" could not be deleted on the server.` });
      return;
    }
    report(r);
    if (!r.error && openId === camera.id) setOpenId(null);
  };

  const online = cameras.filter((c) => c.status === "online").length;
  const offline = cameras.filter((c) => c.status === "offline").length;
  const shown = cameras.filter((c) => filter === "all" || c.status === filter);
  const openCamera = cameras.find((c) => c.id === openId) ?? null;
  const ready = phase === "ready";

  const tab = (id: Filter, label: string) => (
    <button
      key={id}
      onClick={() => setFilter(id)}
      className={`rounded-md px-3 py-1.5 text-[11px] font-medium ${
        filter === id ? "bg-[#253b5b] text-white" : "text-slate-400 hover:text-white"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="min-h-screen bg-[#0b1425] p-4 text-white sm:p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">Connected Video Streams</h1>
          <p className="mt-2 text-base text-slate-400">
            Manage RTSP endpoints, IP cameras and the modules that run on each one.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-1 rounded-lg border border-slate-800 bg-[#101b2e] p-1">
            {tab("all", `All (${cameras.length})`)}
            {tab("online", `Online (${online})`)}
            {tab("offline", `Offline (${offline})`)}
          </div>
          {ready && cameras.length > 0 && (
            <button
              onClick={() => testAll(true)}
              disabled={testing.length > 0}
              className="rounded-md border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:text-white disabled:opacity-50"
            >
              ⟳ Test all
            </button>
          )}
          <button
            onClick={() => setEditing("new")}
            disabled={!ready || saving}
            className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold hover:bg-blue-500 disabled:opacity-50"
          >
            + Add Camera
          </button>
        </div>
      </div>

      {notice && (
        <div
          role="alert"
          className={`mb-5 flex items-start justify-between gap-4 rounded-lg border p-3 text-xs ${
            notice.tone === "error"
              ? "border-red-500/30 bg-red-500/10 text-red-300"
              : "border-amber-500/30 bg-amber-500/10 text-amber-300"
          }`}
        >
          <span>{notice.text}</span>
          <button onClick={() => setNotice(null)} aria-label="Dismiss" className="text-slate-300 hover:text-white">
            ✕
          </button>
        </div>
      )}

      {saving && <p className="mb-4 text-xs text-slate-400">Saving to the server…</p>}

      {phase === "loading" ? (
        <div className="rounded-xl border border-slate-800 bg-[#101b2e] p-12 text-center">
          <p className="text-sm text-slate-400">Loading cameras…</p>
        </div>
      ) : phase === "error" ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-12 text-center">
          <p className="text-sm font-semibold text-red-300">Could not load the cameras</p>
          <p className="mt-2 text-xs text-slate-400">{loadError}</p>
          <button onClick={retry} className="mt-5 rounded-md border border-slate-600 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-slate-400">
            ⟳ Retry
          </button>
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-700 bg-[#101b2e] p-12 text-center">
          <p className="text-sm font-semibold">
            {cameras.length === 0 ? "No cameras yet" : "No cameras match this filter"}
          </p>
          <p className="mt-2 text-xs text-slate-400">
            {cameras.length === 0
              ? "Add your first camera with its RTSP or HTTP stream link."
              : "Press Test all to refresh the Online and Offline status."}
          </p>
          {cameras.length === 0 && (
            <button onClick={() => setEditing("new")} className="mt-5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold hover:bg-blue-500">
              + Add Camera
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 2xl:grid-cols-3">
          {shown.map((c) => {
            const busy = testing.includes(c.id);
            const preview = previews[c.id];
            const hasTraffic = c.modules.includes(TRAFFIC_ID as ModelId) && !!c.traffic;
            return (
              <div key={c.id} className="overflow-hidden rounded-2xl border border-slate-800 bg-[#0f1a2f]">
                <div className="relative flex aspect-video items-center justify-center bg-[#0a1324]">
                  {c.status === "offline" ? (
                    <p className="px-6 text-center text-sm text-slate-500">{c.error || "Camera unreachable"}</p>
                  ) : (
                    <CardVideo
                      camera={c}
                      paused={openId === c.id}
                      fallback={
                        preview ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={`data:image/jpeg;base64,${preview}`} alt={c.name} className="h-full w-full object-cover" />
                        ) : (
                          <p className="px-6 text-center text-sm text-slate-500">{busy ? "Connecting…" : "Loading…"}</p>
                        )
                      }
                    />
                  )}

                  <span
                    className={`absolute left-3 top-3 rounded-full border px-3 py-1 text-xs font-semibold ${
                      c.status === "online"
                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                        : c.status === "offline"
                        ? "border-red-500/40 bg-red-500/15 text-red-300"
                        : "border-slate-600 bg-slate-700/30 text-slate-300"
                    }`}
                  >
                    ● {busy ? "testing…" : c.status === "unknown" ? "not tested" : c.status}
                  </span>
                  {c.width && (
                    <span className="absolute right-3 top-3 rounded bg-black/60 px-2 py-1 font-mono text-xs">
                      {c.width}×{c.height}
                    </span>
                  )}
                </div>

                <div className="p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h3 className="truncate text-lg font-semibold">{c.name}</h3>
                      <p className="mt-1 truncate text-sm text-slate-400">📍 {c.location}</p>
                    </div>
                    <div className="flex gap-3 text-lg text-slate-400">
                      <button onClick={() => setEditing(c)} disabled={saving} className="hover:text-white disabled:opacity-50" title="Edit" aria-label="Edit camera">✎</button>
                      <button onClick={() => void remove(c)} disabled={saving} className="hover:text-red-400 disabled:opacity-50" title="Delete" aria-label="Delete camera">🗑</button>
                    </div>
                  </div>

                  <p className="mt-4 truncate rounded-lg border border-slate-800 bg-[#101b2e] px-3 py-2.5 font-mono text-xs text-slate-300" title={c.url}>
                    {c.url}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    Modules:
                    {c.modules.length === 0 && <span className="text-slate-600">none</span>}
                    {c.modules.map((id) => {
                      const m = MODELS.find((x) => x.id === id);
                      const owned = enabled.includes(id);
                      return (
                        <span
                          key={id}
                          title={owned ? "" : "This module is no longer enabled for your account"}
                          className={`rounded-md border px-2.5 py-0.5 text-xs ${
                            owned ? "border-blue-500/50 bg-blue-500/10 text-blue-300" : "border-slate-700 text-slate-600 line-through"
                          }`}
                        >
                          {m?.name ?? id}
                        </span>
                      );
                    })}
                  </div>

                  {hasTraffic && c.traffic && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      Traffic: {MODE_LABEL[c.traffic.mode]}
                      {(needsLane(c.traffic.mode) || needsSpeed(c.traffic.mode)) &&
                        [
                          needsLane(c.traffic.mode) ? c.traffic.laneCalibration : "",
                          needsSpeed(c.traffic.mode) ? c.traffic.speedCalibration : "",
                        ].some(Boolean) && (
                          <>
                            ·
                            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] text-emerald-300">
                              {[
                                needsLane(c.traffic.mode) ? c.traffic.laneCalibration : "",
                                needsSpeed(c.traffic.mode) ? c.traffic.speedCalibration : "",
                              ]
                                .filter(Boolean)
                                .join(" + ")}
                            </span>
                          </>
                        )}
                    </div>
                  )}

                  <div className="mt-5 flex gap-3 border-t border-slate-800 pt-5">
                    <button
                      onClick={() => testOne(c)}
                      disabled={busy}
                      className="rounded-lg border border-slate-600 px-6 py-3 text-base font-medium text-slate-200 hover:border-slate-400 disabled:opacity-50"
                    >
                      ⟳ Test Connection
                    </button>
                    <button
                      onClick={() => setOpenId(c.id)}
                      title="Open the live processed stream"
                      className="rounded-lg border border-blue-500/50 bg-blue-500/10 px-4 py-2.5 text-xs font-medium text-blue-300 hover:bg-blue-500/20"
                    >
                      👁 Live view
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {openCamera && (
        <CameraLiveModal
          camera={openCamera}
          enabled={enabled}
          onClose={() => setOpenId(null)}
          onEdit={() => {
            setOpenId(null);
            setEditing(openCamera);
          }}
        />
      )}

      {editing && (
        <CameraForm
          initial={editing === "new" ? null : editing}
          enabled={enabled}
          onSave={save}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}