"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useSetup } from "../SetupProvider";
import { Badge, Banner, StepNav } from "../ui";
import InfoPanel, { Code } from "../InfoPanel";
import { canProceed, paidModels } from "@/lib/setup/progress";
import { errorMessage, getPeople, registerPerson, removePerson, uploadPeopleBulk } from "@/lib/setup/api";
import { buildSampleZip, SAMPLE_ZIP_NAME } from "@/lib/setup/zip";
import type { BulkRow } from "@/lib/setup/types";
import {
  panelSm, cardTitle, labelCls, mutedCls, bodyCls, controlCls, fileCls,
  primaryBtn, ghostBtn, smallBtn,
} from "../stepStyles";

export default function PeopleStep() {
  const { setup, people, peopleOk, setPeople, refresh, reload } = useSetup();
  const faceOn = paidModels(setup).includes("face");
  const [name, setName] = useState("");
  const [empId, setEmpId] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [bulk, setBulk] = useState<BulkRow[] | null>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const zipRef = useRef<HTMLInputElement>(null);

  const total = people.length;
  // Every listed person is registered; with no per-person status from the backend the bar reads 100%.
  const ready = total;
  const pct = total ? Math.round((ready / total) * 100) : 0;

  async function reloadPeople() {
    setPeople(await getPeople());
    await refresh();
  }

  async function addOne() {
    setError("");
    const id = empId.trim();
    if (!name.trim()) return setError("Enter the person's name.");
    if (!id) return setError("Employee ID is required.");
    if (people.some((p) => p.employeeId.toLowerCase() === id.toLowerCase())) return setError(`ID ${id} is already registered.`);
    if (files.length < 1 || files.length > 5) return setError("Choose 1 to 5 photos.");
    setBusy(true);
    try {
      await registerPerson({ employeeId: id, name: name.trim(), files });
      await reloadPeople();
      setName(""); setEmpId(""); setFiles([]);
      if (photoRef.current) photoRef.current.value = "";
    } catch (e) {
      setError(errorMessage(e, "Could not register this person."));
    } finally {
      setBusy(false);
    }
  }

  async function importZip(file: Blob, fileName?: string) {
    setBusy(true);
    setError("");
    setBulk(null);
    try {
      setBulk(await uploadPeopleBulk(file, fileName));
      await reloadPeople();
    } catch (e) {
      setError(errorMessage(e, "Could not upload that ZIP."));
    } finally {
      setBusy(false);
      if (zipRef.current) zipRef.current.value = "";
    }
  }

  async function downloadSample() {
    setError("");
    try {
      const url = URL.createObjectURL(await buildSampleZip());
      const a = document.createElement("a");
      a.href = url;
      a.download = SAMPLE_ZIP_NAME;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(errorMessage(e, "Could not build the sample ZIP."));
    }
  }

  async function remove(employeeId: string) {
    setError("");
    setBusy(true);
    try {
      await removePerson(employeeId);
      setPeople(people.filter((p) => p.employeeId !== employeeId));
      await refresh();
    } catch (e) {
      setError(errorMessage(e, "Could not remove this person."));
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
      {!peopleOk && (
        <Banner tone="err">
          Could not load the registered people.{" "}
          <button type="button" className="underline underline-offset-4" onClick={reload}>Try again</button>
        </Banner>
      )}

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="space-y-8">
          <section className={panelSm}>
            <h2 className={cardTitle}>Add a person</h2>
            <div className="space-y-7">
              <div className="grid gap-6 sm:grid-cols-2">
                <div>
                  <label htmlFor="p-name" className={labelCls}>Name</label>
                  <input id="p-name" className={controlCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Aarav Sharma" />
                </div>
                <div>
                  <label htmlFor="p-id" className={labelCls}>Employee ID</label>
                  <input id="p-id" className={controlCls} value={empId} onChange={(e) => setEmpId(e.target.value)} placeholder="EMP001" />
                </div>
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

              <div className="flex justify-end border-t border-[#1e2a45] pt-6">
                <button type="button" className={primaryBtn} onClick={addOne} disabled={busy || !peopleOk}>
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
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importZip(f, f.name);
              }}
            />
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className={ghostBtn} disabled={busy || !peopleOk} onClick={() => zipRef.current?.click()}>
                Choose ZIP
              </button>
              <button type="button" className={ghostBtn} disabled={busy} onClick={downloadSample}>
                Download sample ZIP
              </button>
            </div>

            {bulk && (
              <div className="mt-6">
                <Banner tone={okCount > 0 ? "ok" : "err"}>
                  Processed {bulk.length} {bulk.length === 1 ? "person" : "people"}: {okCount} registered
                  {bulk.length - okCount > 0 && `, ${bulk.length - okCount} failed`}.
                </Banner>
                {bulk.length > 0 && (
                  <ul className="mt-4 divide-y divide-[#1e2a45] rounded-xl border border-[#1e2a45] bg-[#0a1020]">
                    {bulk.map((r, i) => (
                      <li key={`${r.employeeId}-${i}`} className="px-5 py-4">
                        <div className="flex items-center justify-between gap-3">
                          <span className="min-w-0 truncate text-lg text-white">
                            {r.employeeId && <span className="font-mono text-slate-400">{r.employeeId} </span>}
                            {r.name || "Unnamed"}
                          </span>
                          <Badge tone={r.tone}>{r.status}</Badge>
                        </div>
                        {r.message && (
                          <p className={`mt-2 text-base ${r.tone === "err" ? "text-red-300" : "text-slate-400"}`}>{r.message}</p>
                        )}
                        {r.warnings.length > 0 && (
                          <ul className="mt-2 list-disc space-y-1 pl-6 text-base text-amber-300">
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
              <><strong className="font-medium text-white">One person:</strong> enter a name and a unique Employee ID, then upload up to 5 clear photos, each showing only that person&apos;s face.</>,
              <><strong className="font-medium text-white">Bulk upload:</strong> a <Code>.zip</Code> with one folder per person, named <Code>&lt;EmployeeId&gt;_&lt;Full Name&gt;</Code>, for example <Code>EMP001_Aarav Sharma/</Code>.</>,
              <>Put the photos inside each folder, such as <Code>photo1.jpg</Code>, <Code>photo2.jpg</Code>. The sample ZIP shows the layout; replace its placeholder photos with real ones.</>,
              <>After the upload, every person is listed with a status and any warnings, so you can fix and re-upload only the rows that need attention.</>,
            ]}
          />
        </div>

        <section className={panelSm}>
          <h2 className={cardTitle}>People ({total})</h2>

          <div className="mb-3 flex items-center justify-between text-lg text-slate-400">
            <span>
              <strong className="text-white">{ready}</strong> of <strong className="text-white">{total}</strong> registered
            </span>
            <span className="font-semibold text-blue-400">{pct}%</span>
          </div>
          <div className="mb-7 h-2.5 overflow-hidden rounded-full bg-[#1e2a45]">
            <div className="h-full rounded-full bg-[#2563eb] transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} />
          </div>

          {total === 0 ? (
            <p className={`${mutedCls} py-6 text-center`}>No people yet.</p>
          ) : (
            <div className="max-h-[720px] overflow-auto rounded-xl border border-[#1e2a45] bg-[#0a1020]">
              <table className="w-full min-w-[560px] text-left text-lg">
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
                    <tr key={p.employeeId} className="border-t border-[#1e2a45] transition-colors hover:bg-white/[0.02]">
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

      <StepNav back="cameras" next="alerts" canContinue={canProceed(setup, "people")} hint="Add at least one person to continue." />
    </div>
  );
}