"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MODELS, ModelId, useEnabledModels } from "../lib/models";
import { Camera, CAMERAS_KEY, withLogin } from "../lib/cameras";
import MultiLiveStream from "./MultiLiveStream";

type TestResult = {
  ok: boolean;
  width?: number;
  height?: number;
  ms?: number;
  preview?: string | null;
  error?: string | null;
};

function CardVideo({
  camera,
  paused,
  fallback,
}: {
  camera: Camera;
  paused: boolean;
  fallback: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);

  // retry whenever the camera is re-tested or edited
  useEffect(() => {
    setFailed(false);
  }, [camera.checkedAt, camera.url]);

  if (paused || failed) return <>{fallback}</>;

  const src = `${process.env.NEXT_PUBLIC_API_URL}/api/FaceRecognition/stream/mjpeg?url=${encodeURIComponent(withLogin(camera))}`;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={camera.name}
      className="h-full w-full object-cover"
      onError={() => setFailed(true)}
    />
  );
}

type Filter = "all" | "online" | "offline";

const STORAGE_KEY = CAMERAS_KEY;

// force = true when a person pressed a button (it tries again right away).
// force = false for automatic checks (they respect the backend's pause).
async function testStream(url: string, force = true): Promise<TestResult> {
  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/Cameras/test`, {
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
  onSave: (camera: Camera, preview?: string) => void;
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
  const [result, setResult] = useState<TestResult | null>(null);

  const set = <K extends keyof Camera>(key: K, value: Camera[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const toggle = (id: ModelId) =>
    set("modules", form.modules.includes(id) ? form.modules.filter((m) => m !== id) : [...form.modules, id]);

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

  const save = () => {
    if (!form.name.trim() || !form.location.trim() || !form.url.trim()) {
      setError("Camera name, location and stream URL are required.");
      return;
    }
    if (!validUrl) {
      setError("The stream URL must start with rtsp://, http:// or https://");
      return;
    }

    const camera: Camera = {
      ...form,
      id: form.id || crypto.randomUUID(),
      name: form.name.trim(),
      location: form.location.trim(),
      url: form.url.trim(),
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
    onSave(camera, result?.preview ?? undefined);
  };

  // Drawn straight into <body>, so the page's header and sidebar can never sit on top of it
  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}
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
          <button onClick={onClose} className="text-slate-400 hover:text-white" aria-label="Close">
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
          <button onClick={onClose} className="px-3 py-2 text-xs text-slate-400 hover:text-white">
            Cancel
          </button>
          <button onClick={save} className="rounded-md bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500">
            {initial ? "Update Camera" : "Add Camera"}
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
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<Camera | "new" | null>(null);
  const [openId, setOpenId] = useState<string | null>(null); // the card showing its live view
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [testing, setTesting] = useState<string[]>([]);

  // Load and save (browser storage for now; see the notes about a database)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setCameras(JSON.parse(raw));
    } catch {
      // ignore a broken saved value
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cameras));
    } catch {
      // storage can be unavailable
    }
  }, [cameras, loaded]);

  // Send the list to the backend monitor
  useEffect(() => {
    if (!loaded) return;
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/CameraMonitor/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        cameras.map((c) => ({
          id: c.id,
          name: c.name,
          location: c.location,
          url: withLogin(c),
          modules: c.modules,
        }))
      ),
    })
      .then((r) => {
        if (!r.ok) console.error("camera sync failed:", r.status);
      })
      .catch((e) => console.error("camera sync error:", e));
  }, [cameras, loaded]);

  const update = (id: string, change: Partial<Camera>) =>
    setCameras((list) => list.map((c) => (c.id === id ? { ...c, ...change } : c)));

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
    for (const camera of cameras) await testOne(camera, force);
  };

  const autoTested = useRef(false);

  useEffect(() => {
    if (!loaded || autoTested.current || cameras.length === 0) return;
    // flag is set inside the timeout so React Strict Mode's double-run
    // (which clears the first timeout) doesn't cancel the test for good
    const t = setTimeout(() => {
      autoTested.current = true;
      void testAll(false); // automatic check: respects the backend's pause
    }, 0);
    return () => clearTimeout(t);
  }, [loaded, cameras]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (camera: Camera, preview?: string) => {
    setCameras((list) =>
      list.some((c) => c.id === camera.id)
        ? list.map((c) => (c.id === camera.id ? camera : c))
        : [...list, camera]
    );
    if (preview) setPreviews((p) => ({ ...p, [camera.id]: preview }));
    setEditing(null);
  };

  const remove = (camera: Camera) => {
    if (!window.confirm(`Delete "${camera.name}"?`)) return;
    setCameras((list) => list.filter((c) => c.id !== camera.id));
    if (openId === camera.id) setOpenId(null);
  };

  const online = cameras.filter((c) => c.status === "online").length;
  const offline = cameras.filter((c) => c.status === "offline").length;
  const shown = cameras.filter((c) => filter === "all" || c.status === filter);
  const openCamera = cameras.find((c) => c.id === openId) ?? null;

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
          {cameras.length > 0 && (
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
            className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold hover:bg-blue-500"
          >
            + Add Camera
          </button>
        </div>
      </div>

      {shown.length === 0 ? (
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
                      <button onClick={() => setEditing(c)} className="hover:text-white" title="Edit" aria-label="Edit camera">✎</button>
                      <button onClick={() => remove(c)} className="hover:text-red-400" title="Delete" aria-label="Delete camera">🗑</button>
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
                          {m?.name.split(" ")[0] ?? id}
                        </span>
                      );
                    })}
                  </div>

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