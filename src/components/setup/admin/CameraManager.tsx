"use client";

import { ReactNode, useCallback, useEffect, useState } from "react";
import type { SetupState } from "@/lib/setup/types";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5015";

// Must match the JSON your .NET CameraRecord returns and accepts.
interface CameraRecord {
  id: string;
  name: string;
  location?: string | null;
  url: string;
  modules: string[];
}

type ModelRef = string | { id: string; name?: string };

interface Props {
  active: readonly ModelRef[];
  sync: (next: SetupState | null) => Promise<SetupState | null>;
  formExtra?: ReactNode;
  listExtra?: ReactNode;
}

const EMPTY: CameraRecord = { id: "", name: "", location: "", url: "", modules: [] };
const card = "rounded-2xl border border-slate-800 bg-slate-900/50 p-6";
const input =
  "mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white focus:border-sky-500 focus:outline-none";
const button =
  "rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800 disabled:opacity-50";

const hideLogin = (url: string) => url.replace(/\/\/.*@/, "//***@");
const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

async function post(path: string, body: unknown) {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path} failed (${res.status})`);
  return res.json().catch(() => null);
}

export default function CameraManager({ active, sync, formExtra, listExtra }: Props) {
  const [cameras, setCameras] = useState<CameraRecord[]>([]);
  const [form, setForm] = useState<CameraRecord>(EMPTY);
  // Saving replaces the whole server list, so it stays off until that list has loaded correctly.
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [saveAnyway, setSaveAnyway] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${API}/api/Cameras`, { cache: "no-store" });
      if (!res.ok) throw new Error(`Could not load cameras (${res.status})`);
      const data = await res.json();
      if (!Array.isArray(data) || data.some((c) => typeof c.id !== "string" || typeof c.url !== "string")) {
        throw new Error("Camera data does not match CameraRecord. Check the field names.");
      }
      setCameras(data.map((c) => ({ ...c, modules: c.modules ?? [] })));
      setLoaded(true);
    } catch (e) {
      setLoaded(false);
      setMessage(e instanceof Error ? e.message : "Could not load cameras");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const change = (patch: Partial<CameraRecord>) => {
    setForm((f) => ({ ...f, ...patch }));
    setSaveAnyway(false);
    setMessage("");
  };

  const reachable = async () => {
    try {
      const data = await post("/api/Cameras/test", { url: form.url.trim() });
      return data?.ok !== false && data?.success !== false;
    } catch {
      return false;
    }
  };

  const persist = async (next: CameraRecord[]) => {
    await post("/api/CameraMonitor/sync", next);
    await load();
    await sync(null);
  };

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setMessage("");
    try {
      await task();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const test = () =>
    run(async () => {
      setMessage((await reachable()) ? "Connection works." : "Could not reach the stream.");
    });

  const save = () =>
    run(async () => {
      if (!form.name.trim() || !form.url.trim()) {
        setMessage("Enter a name and a stream URL.");
        return;
      }
      if (!saveAnyway && !(await reachable())) {
        setSaveAnyway(true);
        setMessage("Could not reach the stream. Press Save anyway to keep it.");
        return;
      }
      const record = { ...form, id: form.id || newId(), name: form.name.trim(), url: form.url.trim() };
      await persist(
        form.id ? cameras.map((c) => (c.id === form.id ? record : c)) : [...cameras, record]
      );
      setForm(EMPTY);
      setSaveAnyway(false);
    });

  const remove = (id: string) =>
    run(async () => {
      await persist(cameras.filter((c) => c.id !== id));
      if (form.id === id) setForm(EMPTY);
    });

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <section className={`${card} space-y-4`}>
          <h2 className="text-lg font-semibold text-white">{form.id ? "Edit camera" : "Add a camera"}</h2>
          <label className="block text-sm text-slate-300">
            Name
            <input className={input} value={form.name} onChange={(e) => change({ name: e.target.value })} />
          </label>
          <label className="block text-sm text-slate-300">
            Stream URL
            <input className={input} value={form.url} onChange={(e) => change({ url: e.target.value })} />
          </label>
          <label className="block text-sm text-slate-300">
            Location (optional)
            <input className={input} value={form.location ?? ""} onChange={(e) => change({ location: e.target.value })} />
          </label>
          <fieldset className="text-sm text-slate-300">
            <legend className="mb-2">Models</legend>
            {active.map((m) => {
              const id = typeof m === "string" ? m : m.id;
              const label = typeof m === "string" ? m : m.name ?? m.id;
              return (
                <label key={id} className="mr-4 inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.modules.includes(id)}
                    onChange={(e) =>
                      change({
                        modules: e.target.checked ? [...form.modules, id] : form.modules.filter((x) => x !== id),
                      })
                    }
                  />
                  {label}
                </label>
              );
            })}
            {active.length === 0 && <p className="text-slate-500">No paid and enabled models yet.</p>}
          </fieldset>
          {message && <p role="status" className="text-sm text-amber-300">{message}</p>}
          <div className="flex flex-wrap gap-3">
            <button type="button" className={button} disabled={busy || !form.url.trim()} onClick={test}>
              Test connection
            </button>
            <button type="button" className={button} disabled={busy || !loaded} onClick={save}>
              {saveAnyway ? "Save anyway" : "Save camera"}
            </button>
            {form.id && (
              <button type="button" className={button} disabled={busy} onClick={() => change(EMPTY)}>
                Cancel
              </button>
            )}
          </div>
        </section>
        {formExtra}
      </div>

      <div className="space-y-6">
        <section className={card}>
          <h2 className="text-lg font-semibold text-white">Cameras</h2>
          {loaded && cameras.length === 0 && <p className="mt-3 text-sm text-slate-400">Add your first camera.</p>}
          <ul className="mt-3 space-y-3">
            {cameras.map((c) => (
              <li key={c.id} className="rounded-xl border border-slate-800 p-4">
                <p className="font-medium text-white">{c.name}</p>
                {c.location && <p className="text-sm text-slate-400">{c.location}</p>}
                <p className="break-all text-sm text-slate-500">{hideLogin(c.url)}</p>
                <div className="mt-3 flex gap-3">
                  <button type="button" className={button} disabled={busy} onClick={() => change(c)}>
                    Edit
                  </button>
                  <button type="button" className={button} disabled={busy || !loaded} onClick={() => remove(c.id)}>
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
        {listExtra}
      </div>
    </div>
  );
}