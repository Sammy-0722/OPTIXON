"use client";

import { useCallback, useEffect, useState } from "react";
import { useSetup } from "../SetupProvider";
import { Banner, StepNav } from "../ui";
import InfoPanel, { Code } from "../InfoPanel";
import { errorMessage, listCameras, syncCameras, testCameraConnection } from "@/lib/setup/api";
import { isStepDone, prevStep } from "@/lib/setup/progress";
import { modelName, newId } from "@/lib/setup/types";
import type {  ModelId } from "@/lib/setup/types";

import type { CameraRecord } from "@/lib/setup/api";
import {
  panelSm, cardTitle, labelCls, mutedCls, controlCls, checkRow, checkBox,
  primaryBtn, ghostBtn, smallBtn, chip,
} from "../stepStyles";

/** Finds every ".json" calibration file saved anywhere on a camera, whatever the field is called. */
function calibrationFiles(value: unknown, path = ""): { label: string; file: string }[] {
  if (typeof value === "string") {
    // skip the stream URL: an http camera address could end in .json
    if (path === ".url" || !value.toLowerCase().endsWith(".json")) return [];
    const label = /lane/i.test(path) ? "Lane Detection"
      : /plate/i.test(path) ? "Plates"
      : /speed/i.test(path) ? "Speed"
      : "Calibration";
    return [{ label, file: value.split(/[\\/]/).pop() ?? value }];
  }
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, v]) => calibrationFiles(v, `${path}.${key}`));
}

export default function CamerasStep({ isWizard = true }: { isWizard?: boolean }) {
  const { state, sync } = useSetup();
const [cameras, setCameras] = useState<CameraRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false); // never sync a list that was not loaded from the backend
  const [loadError, setLoadError] = useState("");

  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [streamUrl, setStreamUrl] = useState("");
  const [location, setLocation] = useState("");
  const [models, setModels] = useState<ModelId[]>([]);
  const [test, setTest] = useState<{ ok: boolean; message: string } | null>(null);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");
  const [busy, setBusy] = useState(false);

  const purchased: ModelId[] = state.purchase?.models ?? [];

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const latest = await listCameras();
      setCameras(latest);
      setLoaded(true);
      return latest;
    } catch (e) {
      setLoadError(errorMessage(e));
      return null;
    } finally {
      setLoading(false);
    }
  }, []);
  // Start the first load in a promise callback, so no state is set in the effect body.
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  function reset() {
    setEditId(null);
    setName("");
    setStreamUrl("");
    setLocation("");
    setModels([]);
    setTest(null);
    setError("");
  }

  const toggle = (id: ModelId) =>
    setModels((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));

  /** Send the full list, then reload from the backend and refresh setup progress. */
 async function persist(next: CameraRecord[]) { 
    const res = await syncCameras(next);
    const refreshed = await listCameras();
    setCameras(refreshed);
    await sync(res);
    return refreshed;
  }

  async function runTest() {
    setBanner("");
    setError("");
    setBusy(true);
    setTest(await testCameraConnection(streamUrl));
    setBusy(false);
  }

  async function submit() {
    setBanner("");
    if (!loaded) return setError("Cameras haven't loaded yet. Reload them before saving.");
    if (!name.trim()) return setError("Enter a camera name.");
    if (!streamUrl.trim()) return setError("Enter a stream URL.");
    setError("");
    setBusy(true);
    try {
      const t = await testCameraConnection(streamUrl);
      if (!t.ok) {
        setTest(t);
        return setError(t.message);
      }
      setTest(null);
      const id = editId ?? newId();
     const entry: CameraRecord = { id, name: name.trim(), url: streamUrl.trim(), location: location.trim(), models };
      const next = editId
        ? cameras.map((c) => (c.id === editId ? { ...c, ...entry, id } : c))
        : [...cameras, entry];
      await persist(next);
      setBanner(editId ? "Camera updated." : "Camera added.");
      reset();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function edit(id: string) {
    const c = cameras.find((x) => x.id === id);
    if (!c) return;
    setEditId(c.id ?? null);
    setName(c.name);
    setStreamUrl(c.url);
    setLocation(c.location);
    setModels(c.models.filter((m) => purchased.includes(m)));
    setBanner("");
    setError("");
    setTest(null);
  }

  async function remove(id: string) {
    if (!loaded) return;
    setBanner("");
    setError("");
    setBusy(true);
    try {
      await persist(cameras.filter((c) => c.id !== id));
      if (editId === id) reset();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const clearBanner = () => { if (banner) setBanner(""); };

  return (
    <div className="space-y-3">
      <div className="grid items-start gap-4 lg:grid-cols-12">
        {/* Left: form + guidance */}
        <div className="space-y-4 lg:col-span-7">
          <section className={panelSm}>
            <h2 className={cardTitle}>{editId ? "Edit camera" : "Add a camera"}</h2>

            <div className="space-y-3">
              <div>
                <label htmlFor="cam-name" className={labelCls}>Camera name</label>
                <input id="cam-name" className={controlCls} value={name}
                  onChange={(e) => { setName(e.target.value); clearBanner(); }}
                  placeholder="Front entrance" />
              </div>

              <div>
                <label htmlFor="cam-url" className={labelCls}>Stream URL</label>
                <input id="cam-url" className={controlCls} value={streamUrl}
                  onChange={(e) => { setStreamUrl(e.target.value); clearBanner(); }}
                  placeholder="rtsp://192.168.1.20:554/stream" />
              </div>

              <div>
                <label htmlFor="cam-loc" className={labelCls}>Location</label>
                <input id="cam-loc" className={controlCls} value={location}
                  onChange={(e) => { setLocation(e.target.value); clearBanner(); }}
                  placeholder="Ground floor lobby" />
              </div>

              <div>
                <span className={labelCls}>Models</span>
                {purchased.length === 0 ? (
                  <p className={mutedCls}>No active models.</p>
                ) : (
                  <div className="space-y-3">
                    {purchased.map((id) => (
                      <label key={id} className={checkRow}>
                        <input type="checkbox" className={checkBox} checked={models.includes(id)} onChange={() => toggle(id)} />
                        <span>{modelName(id)}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {test && <Banner tone={test.ok ? "ok" : "err"}>{test.message}</Banner>}
              {error && <Banner tone="err">{error}</Banner>}
              {banner && <Banner tone="ok">{banner}</Banner>}

              <div className="flex flex-wrap items-center gap-3 border-t border-[#1e2a45] pt-4">
                <button type="button" className={ghostBtn} onClick={runTest} disabled={busy || !streamUrl.trim()}>
                  Test connection
                </button>
                <button type="button" className={primaryBtn} onClick={submit} disabled={busy || !loaded}>
                  {busy ? "Working…" : editId ? "Save camera" : "Add camera"}
                </button>
                {editId && (
                  <button type="button" className={ghostBtn} onClick={reset} disabled={busy}>Cancel</button>
                )}
              </div>
            </div>
          </section>

          <InfoPanel
            title="Adding a camera"
            items={[
              <><strong className="font-medium text-white">Name</strong> the camera after where it points, such as &ldquo;Front entrance&rdquo;, so it is easy to spot in alerts and lists.</>,
              <><strong className="font-medium text-white">Stream URL</strong> is the camera&apos;s network address, for example <Code>rtsp://192.168.1.20:554/stream</Code> or an <Code>http://</Code> stream. Add a username and password in the URL if the camera requires one.</>,
              <><strong className="font-medium text-white">Location</strong> is the physical place of the camera. It is optional and shown beside the camera in lists.</>,
              <>Use <strong className="font-medium text-white">Test connection</strong> to check the URL before saving. Add camera runs the same check and won&apos;t save if it fails.</>,
              <><strong className="font-medium text-white">Models</strong> lists only the models you have paid for. Tick the ones to run on this camera.</>,
            ]}
          />
        </div>

        {/* Right: list + guidance */}
        <div className="space-y-4 lg:sticky lg:top-24 lg:col-span-5">
          <section className={panelSm}>
            <h2 className={cardTitle}>Cameras ({cameras.length})</h2>

            {loading ? (
              <p className={mutedCls}>Loading cameras…</p>
            ) : loadError ? (
              <div className="space-y-3">
                <Banner tone="err">{loadError}</Banner>
                <button type="button" className={smallBtn} onClick={load}>Retry</button>
              </div>
            ) : cameras.length === 0 ? (
              <p className={mutedCls}>No cameras yet.</p>
            ) : (
              <div className="divide-y divide-[#1e2a45]">
                {cameras.map((c) => {
                  const files = c.models.includes("traffic") ? calibrationFiles(c) : [];
                  return (
                    <div key={c.id ?? c.url} className="space-y-2 py-3 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-white">{c.name}</div>
                          <div className="mt-1.5 truncate text-xs text-slate-500">
                            {c.location || "No location"} · {c.url}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <button type="button" className={smallBtn} disabled={busy || !c.id} onClick={() => c.id && edit(c.id)}>Edit</button>
                          <button type="button" className={smallBtn} disabled={busy || !c.id} onClick={() => c.id && remove(c.id)}>Remove</button>
                        </div>
                      </div>
                      {c.models.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {c.models.map((m) => (
                            <span key={m} className={chip}>{modelName(m)}</span>
                          ))}
                          {files.map((f) => (
                            <span key={`${f.label}-${f.file}`} className={chip}>{f.label}: {f.file}</span>
                          ))}
                        </div>
                      ) : (
                        <p className={mutedCls}>No models assigned.</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <InfoPanel
            title="Managing cameras"
            items={[
              <><strong className="font-medium text-white">Edit</strong> loads a camera into the form on the left. Change what you need, then choose Save camera.</>,
              <><strong className="font-medium text-white">Remove</strong> deletes the camera from your setup straight away.</>,
              <>Cameras are saved to your account as soon as you add, edit or remove one, and always reloaded from the server.</>,
              ...(isWizard ? [<>At least one camera is required to continue.</>] : []),
            ]}
          />
        </div>
      </div>

      {isWizard && (
        <StepNav
          back={prevStep(state, "cameras")}
          next="alerts"
          canContinue={isStepDone(state, "cameras")}
          hint="Add at least one camera to continue."
        />
      )}
    </div>
  );
}