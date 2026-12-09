"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSetup } from "../SetupProvider";
import { Badge, Banner, StepNav } from "../ui";
import InfoPanel, { Code } from "../InfoPanel";
import { hasFace, isStepDone } from "@/lib/setup/progress";
import { bulkUploadPeople, errorMessage, listPeople, registerPerson, removePerson } from "@/lib/setup/api";
import { buildSampleZip, downloadBlob } from "@/lib/setup/zip";
import type { BulkRow, Person } from "@/lib/setup/types";
import {
  panelSm, cardTitle, labelCls, mutedCls, bodyCls, controlCls, fileCls,
  primaryBtn, ghostBtn, smallBtn,
} from "../stepStyles";

export default function PeopleStep() {
  const { state, refresh } = useSetup();
  const faceOn = hasFace(state);
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [name, setName] = useState("");
  const [empId, setEmpId] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");
  const [busy, setBusy] = useState(false);
  const [bulk, setBulk] = useState<BulkRow[] | null>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const zipRef = useRef<HTMLInputElement>(null);

  const total = people.length;

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      setPeople(await listPeople());
    } catch (e) {
      setLoadError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { if (faceOn) void load(); }, [faceOn, load]);

  async function reload() {
    setPeople(await listPeople());
    await refresh();
  }

  async function addOne() {
    setError("");
    setBanner("");
    const id = empId.trim();
    if (!name.trim()) return setError("Enter the person's name.");
    if (!id) return setError("Employee ID is required.");
    if (people.some((p) => p.employeeId.toLowerCase() === id.toLowerCase())) return setError(`ID ${id} is already registered.`);
    if (files.length < 1 || files.length > 5) return setError("Choose 1 to 5 photos (3 or more works best).");
    setBusy(true);
    try {
      await registerPerson({ employeeId: id, name: name.trim(), files });
      setName(""); setEmpId(""); setFiles([]);
      if (photoRef.current) photoRef.current.value = "";
      await reload();
      setBanner(`${name.trim()} was registered.`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function importZip(file: File) {
    setBusy(true);
    setError("");
    setBanner("");
    setBulk(null);
    try {
      setBulk(await bulkUploadPeople(file, file.name));
      await reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
      if (zipRef.current) zipRef.current.value = "";
    }
  }

  async function remove(employeeId: string) {
    setError("");
    setBanner("");
    setBusy(true);
    try {
      await removePerson(employeeId);
      await reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (!faceOn) {
    return (
      <div className="space-y-6">
        <section className={panelSm}>
          <p className={bodyCls}>
            Face Recognition isn&apos;t active.{" "}
            <Link className="text-[#6ea0ff] underline-offset-4 hover:underline" href="/setup/purchase">Purchase</Link>
          </p>
        </section>
        <StepNav back="cameras" next="alerts" canContinue />
      </div>
    );
  }

  const okCount = bulk?.filter((r) => r.tone !== "err").length ?? 0;

  return (
    <div className="space-y-8">
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="space-y-8">
          <section className={panelSm}>
            <h2 className={cardTitle}>Add a person</h2>
            <div className="space-y-7">
              <div>
                <label htmlFor="p-name" className={labelCls}>Name</label>
                <input id="p-name" className={controlCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Aarav Sharma" />
              </div>

              <div>
                <label htmlFor="p-id" className={labelCls}>Employee ID</label>
                <input id="p-id" className={controlCls} value={empId} onChange={(e) => setEmpId(e.target.value)} placeholder="EMP001" />
              </div>

              <div>
                <label htmlFor="p-photos" className={labelCls}>Photos (up to 5)</label>
                <input
                  id="p-photos"
                  ref={photoRef}
                  className={fileCls}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                />
              </div>

              {error && <Banner tone="err">{error}</Banner>}
              {banner && <Banner tone="ok">{banner}</Banner>}

              <div className="flex justify-end border-t border-[#1e2a45] pt-6">
                <button type="button" className={primaryBtn} onClick={addOne} disabled={busy}>
                  {busy ? "Working…" : "Add person"}
                </button>
              </div>
            </div>
          </section>

          <section className={panelSm}>
            <h2 className={cardTitle}>Bulk upload</h2>
            <input
              ref={zipRef}
              type="file"
              accept=".zip"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && importZip(e.target.files[0])}
            />
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className={ghostBtn} disabled={busy} onClick={() => zipRef.current?.click()}>
                Choose ZIP
              </button>
              <button type="button" className={ghostBtn} disabled={busy} onClick={() => downloadBlob(buildSampleZip(), "optixon-people-sample.zip")}>
                Download sample ZIP
              </button>
            </div>

            {bulk && (
              <div className="mt-6">
                <Banner tone={okCount > 0 ? "ok" : "err"}>
                  {bulk.length === 0
                    ? "No people were found in that ZIP."
                    : `${okCount} of ${bulk.length} people processed.`}
                </Banner>
                {bulk.length > 0 && (
                  <ul className="mt-4 divide-y divide-[#1e2a45] rounded-xl border border-[#1e2a45] bg-[#0a1020]">
                    {bulk.map((r, i) => (
                      <li key={`${r.employeeId}-${i}`} className="space-y-2 px-5 py-4">
                        <div className="flex items-center justify-between gap-3">
                          <span className="min-w-0 truncate text-lg text-white">
                            <span className="font-mono text-slate-400">{r.employeeId || "—"}</span> · {r.name || "Unnamed"}
                          </span>
                          <Badge tone={r.tone}>{r.status}</Badge>
                        </div>
                        {r.message && <p className="text-base text-slate-400">{r.message}</p>}
                        {r.warnings.length > 0 && (
                          <ul className="list-disc space-y-1 pl-6 text-base text-amber-300">
                            {r.warnings.map((w, j) => <li key={j}>{w}</li>)}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>

          <InfoPanel
            title="Registering people"
            items={[
              <><strong className="font-medium text-white">One person:</strong> enter a name and a unique Employee ID, then upload up to 5 clear photos, each showing only that person&apos;s face. Three or more photos work best.</>,
              <><strong className="font-medium text-white">Bulk upload:</strong> a <Code>.zip</Code> with one folder per person, named <Code>&lt;EmployeeId&gt;_&lt;Full Name&gt;</Code>, for example <Code>EMP001_Aarav Sharma/photo1.jpg</Code>.</>,
              <>Put up to 5 photos in each folder. Use <strong className="font-medium text-white">Download sample ZIP</strong> to get the folder layout, then replace the placeholder files with real photos.</>,
              <>After an upload, every person is listed with a status and any warnings, so you can fix problem rows and upload them again.</>,
            ]}
          />
        </div>

        <section className={panelSm}>
          <h2 className={cardTitle}>People ({total})</h2>

          {loading ? (
            <p className={`${mutedCls} py-6 text-center`}>Loading people…</p>
          ) : loadError ? (
            <div className="space-y-4">
              <Banner tone="err">{loadError}</Banner>
              <button type="button" className={smallBtn} onClick={load}>Retry</button>
            </div>
          ) : total === 0 ? (
            <p className={`${mutedCls} py-6 text-center`}>No people yet.</p>
          ) : (
            <div className="max-h-180 overflow-auto rounded-xl border border-[#1e2a45] bg-[#0a1020]">
              <table className="w-full min-w-130 text-left text-lg">
                <thead className="sticky top-0 bg-[#0d1528] text-base uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-4 font-medium">Name</th>
                    <th className="px-3 py-4 font-medium">ID</th>
                    <th className="px-3 py-4 font-medium">Photos</th>
                    <th className="px-5 py-4" />
                  </tr>
                </thead>
                <tbody>
                  {people.map((p) => (
                    <tr key={p.employeeId} className="border-t border-[#1e2a45] transition-colors hover:bg-white/2">
                      <td className="px-5 py-5 text-xl font-semibold text-white">{p.name}</td>
                      <td className="px-3 py-5 font-mono text-lg text-slate-300">{p.employeeId || "—"}</td>
                      <td className="px-3 py-5 text-slate-300">{p.photoCount ?? "—"}</td>
                      <td className="px-5 py-5 text-right">
                        <button type="button" className={smallBtn} disabled={busy} onClick={() => remove(p.employeeId)}>Remove</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <StepNav back="cameras" next="alerts" canContinue={isStepDone(state, "people")} hint="Add at least one person to continue." />
    </div>
  );
}