"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useSetup } from "../SetupProvider";
import { useModelAccess } from "@/components/setup/SetupGate";
import { Badge, Banner, StepNav } from "../ui";
import InfoPanel, { Code } from "../InfoPanel";
import { canProceed, hasFace } from "@/lib/setup/progress";
import { errorMessage, registerPerson, removePerson, uploadPeopleBulk } from "@/lib/setup/api";
import { buildSampleZip, SAMPLE_ZIP_NAME, SAMPLE_FOLDER_ZIP_NAME, type SampleKind } from "@/lib/setup/zip";
import type { BulkRow } from "@/lib/setup/types";
import {
  panelSm, cardTitle, labelCls, mutedCls, bodyCls, controlCls, fileCls,
  primaryBtn, ghostBtn, smallBtn,
} from "../stepStyles";

type Mode = "wizard" | "settings";

export default function PeopleStep({ mode = "wizard" }: { mode?: Mode }) {
  return mode === "settings" ? <SettingsGate /> : <WizardGate />;
}

// Wizard: only SetupProvider exists, so "face is on" means paid and not switched off (same rule as the stepper).
function WizardGate() {
  const { setup } = useSetup();
  return <PeopleBody mode="wizard" faceOn={hasFace(setup)} />;
}

// Settings: SetupGate exists, so "face is on" means purchased AND enabled.
function SettingsGate() {
  const { isActive } = useModelAccess();
  return <PeopleBody mode="settings" faceOn={isActive("face")} />;
}

function PeopleBody({ mode, faceOn }: { mode: Mode; faceOn: boolean }) {
  const { setup, people, refresh, loadError } = useSetup();
  const isWizard = mode === "wizard";
  const peopleOk = !loadError;
  // Settings gets a little more breathing room than the wizard; wizard values are the originals.
  const stackCls = isWizard ? "space-y-5" : "space-y-5";
  const gridGap = isWizard ? "gap-5" : "gap-5";
  const rowPy = isWizard ? "py-3" : "py-3";
  const [name, setName] = useState("");
  const [empId, setEmpId] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [bulk, setBulk] = useState<BulkRow[] | null>(null);
  const [bulkError, setBulkError] = useState("");
  const [uploading, setUploading] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);
  const zipRef = useRef<HTMLInputElement>(null);

  const total = people.length;
  // Every listed person is registered; with no per-person status from the backend the bar reads 100%.
  const ready = total;
  const pct = total ? Math.round((ready / total) * 100) : 0;

  // refresh() refetches setup AND people.
  async function reloadPeople() {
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
      setError(errorMessage(e) || "Could not register this person.");
    } finally {
      setBusy(false);
    }
  }

  async function importZip(file: File) {
    setBusy(true);
    setUploading(true);
    setError("");
    setBulkError("");
    setBulk(null);
    try {
      setBulk(await uploadPeopleBulk(file));
    } catch (e) {
      setBulkError(errorMessage(e) || "Could not upload that ZIP.");
    } finally {
      // Resync even if the upload threw: the server may have saved some people before failing.
      try {
        await reloadPeople();
      } catch (e) {
        // Keep the upload error if there is one; it is the more useful message.
        setBulkError((prev) => prev || errorMessage(e) || "Could not refresh the people list. Reload the page.");
      }
      setUploading(false);
      setBusy(false);
      if (zipRef.current) zipRef.current.value = "";
    }
  }

  async function downloadSample(kind: SampleKind) {
    setError("");
    try {
      const url = URL.createObjectURL(await buildSampleZip(kind));
      const a = document.createElement("a");
      a.href = url;
      a.download = kind === "folders" ? SAMPLE_FOLDER_ZIP_NAME : SAMPLE_ZIP_NAME;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(errorMessage(e) || "Could not build the sample ZIP.");
    }
  }

  async function remove(employeeId: string) {
    setError("");
    setBusy(true);
    try {
      await removePerson(employeeId);
      await reloadPeople();
    } catch (e) {
      setError(errorMessage(e) || "Could not remove this person.");
    } finally {
      setBusy(false);
    }
  }

  if (!faceOn) {
    return (
      <div className="space-y-3">
        <section className={panelSm}>
          <p className={bodyCls}>
            Face Recognition isn&apos;t active.{" "}
            <Link
              className="text-[#6ea0ff] underline-offset-4 hover:underline"
              href={isWizard ? "/setup/purchase" : "/purchases"}
            >
              {isWizard ? "Purchase" : "Go to Purchases"}
            </Link>
          </p>
        </section>
        {isWizard && <StepNav back="purchase" next="cameras" canContinue />}
      </div>
    );
  }

  // The "unused photos" info row has status "skipped"; it is shown but not counted as a person.
  const personRows = bulk?.filter((r) => r.status !== "skipped") ?? [];
  const okCount = personRows.filter((r) => r.tone !== "err").length;

  return (
    <div className={stackCls}>
      {!peopleOk && (
        <Banner tone="err">
          Could not load the registered people.{" "}
          <button type="button" className="underline underline-offset-4" onClick={() => void refresh()}>Try again</button>
        </Banner>
      )}

      <div className={`grid items-start ${gridGap} lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]`}>
        <div className={stackCls}>
          <section className={panelSm}>
            <h2 className={cardTitle}>Add a person</h2>
            <div className="space-y-3">
              <div className="grid gap-4 sm:grid-cols-2">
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

              <div className="flex justify-end border-t border-[#1e2a45] pt-4">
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
                if (f) void importZip(f);
              }}
            />
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className={ghostBtn} disabled={busy || !peopleOk} onClick={() => zipRef.current?.click()}>
                {uploading ? "Uploading…" : "Choose ZIP"}
              </button>
              <button type="button" className={ghostBtn} disabled={busy} onClick={() => downloadSample("sheet")}>
                Sample ZIP (spreadsheet)
              </button>
              <button type="button" className={ghostBtn} disabled={busy} onClick={() => downloadSample("folders")}>
                Sample ZIP (folders)
              </button>
            </div>
          </section>

          <InfoPanel
            title="Registering people"
            items={[
              <><strong className="font-medium text-white">One person:</strong> enter a name and a unique Employee ID, then upload up to 5 clear photos, each showing only that person&apos;s face.</>,
              <><strong className="font-medium text-white">Bulk, spreadsheet + photos:</strong> a <Code>.zip</Code> with <Code>people.csv</Code> or <Code>people.xlsx</Code> and the photos. Columns: <Code>employeeId</Code>, <Code>name</Code>, <Code>photos</Code>.</>,
              <>In <Code>photos</Code>, list file names or paths separated by <Code>;</Code>, for example <Code>photos/a.jpg;photos/b.jpg</Code>, or give a folder name. Leave it empty to use every photo named after the ID, such as <Code>EMP003_1.jpg</Code>. Photos can have any name.</>,
              <><strong className="font-medium text-white">Bulk, folders:</strong> no spreadsheet needed. Use one folder per person, named <Code>&lt;EmployeeId&gt;_&lt;Full Name&gt;</Code>, for example <Code>EMP001_Aarav Sharma/</Code>, with the photos inside.</>,
              <>Up to 5 photos per person, one face each. After the upload, every person is listed with a status and any warnings (missing or repeated IDs, photos not found, unused photos), so you can fix and re-upload only the rows that need attention.</>,
            ]}
          />
        </div>

        <section className={panelSm}>
          <h2 className={cardTitle}>People ({total})</h2>

          {bulkError && (
            <div className="mb-4">
              <Banner tone="err">{bulkError}</Banner>
            </div>
          )}

          {bulk && (
            <div className="mb-4">
              <Banner tone={okCount > 0 ? "ok" : "err"}>
                Processed {personRows.length} {personRows.length === 1 ? "person" : "people"}: {okCount} registered
                {personRows.length - okCount > 0 && `, ${personRows.length - okCount} failed`}.
              </Banner>
              {bulk.length > 0 && (
                <ul className="mt-4 max-h-64 overflow-auto divide-y divide-[#1e2a45] rounded-xl border border-[#1e2a45] bg-[#0a1020]">
                  {bulk.map((r, i) => (
                    <li key={`${r.employeeId}-${i}`} className="px-4 py-4">
                      <div className="flex items-center justify-between gap-3">
                        <span className="min-w-0 truncate text-sm text-white">
                          {r.employeeId && <span className="font-mono text-slate-400">{r.employeeId} </span>}
                          {r.name || "Unnamed"}
                        </span>
                        <Badge tone={r.tone}>{r.status}</Badge>
                      </div>
                      {r.message && (
                        <p className={`mt-2 text-xs ${r.tone === "err" ? "text-red-300" : "text-slate-400"}`}>{r.message}</p>
                      )}
                      {r.warnings.length > 0 && (
                        <ul className="mt-2 list-disc space-y-1 pl-6 text-xs text-amber-300">
                          {r.warnings.map((w, j) => <li key={j}>{w}</li>)}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="mb-3 flex items-center justify-between text-sm text-slate-400">
            <span>
              <strong className="text-white">{ready}</strong> of <strong className="text-white">{total}</strong> registered
            </span>
            <span className="font-semibold text-blue-400">{pct}%</span>
          </div>
          <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-[#1e2a45]">
            <div className="h-full rounded-full bg-[#2563eb] transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} />
          </div>

          {total === 0 ? (
            <p className={`${mutedCls} py-3 text-center`}>No people yet.</p>
          ) : (
            <div className="max-h-[560px] overflow-auto rounded-xl border border-[#1e2a45] bg-[#0a1020]">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="sticky top-0 bg-[#0d1528] text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-4 font-medium">Name</th>
                    <th className="px-3 py-4 font-medium">ID</th>
                    <th className="px-3 py-4 font-medium">Photos</th>
                    <th className="px-4 py-4" />
                  </tr>
                </thead>
                <tbody>
                  {people.map((p) => (
                    <tr key={p.employeeId} className="border-t border-[#1e2a45] transition-colors hover:bg-white/[0.02]">
                      <td className={`px-4 ${rowPy} text-sm font-semibold text-white`}>{p.name}</td>
                      <td className={`px-3 ${rowPy} font-mono text-sm text-slate-300`}>{p.employeeId || "—"}</td>
                      <td className={`px-3 ${rowPy} text-slate-300`}>{p.photoCount ?? p.embeddingCount ?? 0}</td>
                      <td className={`px-4 ${rowPy} text-right`}>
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

      {isWizard && (
        <StepNav back="purchase" next="cameras" canContinue={canProceed(setup, "people")} hint="Add at least one person to continue." />
      )}
    </div>
  );
}