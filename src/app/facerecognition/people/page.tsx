"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  addPersonImage,
  deletePerson,
  getPeople,
  registerPerson,
  Person,
} from "../../../lib/faceApi";

export default function PeoplePage() {
  const [people, setPeople] = useState<Person[]>([]);
  const [employeeId, setEmployeeId] = useState("");
  const [name, setName] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [busy, setBusy] = useState(false);

  const addInputRef = useRef<HTMLInputElement>(null);
  const [addTarget, setAddTarget] = useState<Person | null>(null);

  const notify = (text: string, error = false) => {
    setMessage(text);
    setIsError(error);
  };

  const load = async () => {
    try {
      setPeople(await getPeople());
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not load people.", true);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    if (picked.length > 5) {
      notify("You can upload at most 5 images.", true);
      return;
    }
    setFiles(picked);
    notify("");
  };

  const handleRegister = async () => {
    if (!employeeId.trim() || !name.trim() || files.length === 0) {
      notify("Employee ID, name and at least one image are required.", true);
      return;
    }
    setBusy(true);
    try {
      await registerPerson(employeeId.trim(), name.trim(), files);
      notify(`Registered ${name.trim()} (${employeeId.trim()}).`);
      setEmployeeId("");
      setName("");
      setFiles([]);
      await load();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Registration failed.", true);
    } finally {
      setBusy(false);
    }
  };

  const startAddPhoto = (person: Person) => {
    setAddTarget(person);
    addInputRef.current?.click();
  };

  const handleAddPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !addTarget) return;

    setBusy(true);
    try {
      await addPersonImage(addTarget.employeeId, addTarget.name, file);
      notify(`Added a new photo to ${addTarget.name}.`);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not add photo.", true);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (person: Person) => {
    if (!confirm(`Delete ${person.name} (${person.employeeId}) and all face data?`))
      return;
    setBusy(true);
    try {
      await deletePerson(person.employeeId);
      notify(`Deleted ${person.name}.`);
      await load();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Delete failed.", true);
    } finally {
      setBusy(false);
    }
  };

  const inputClass =
    "rounded-md border border-slate-700 bg-[#18253a] px-4 py-3 text-sm text-white outline-none focus:border-blue-500";

  return (
    <div className="min-h-screen bg-[#0b1425] p-4 text-white sm:p-6 lg:p-8">
      <div className="mb-6 flex items-center justify-between border-b border-slate-800 pb-5">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">People Roster</h1>
          <p className="mt-1 text-xs text-slate-400">
            Register employees and manage their face data.
          </p>
        </div>
        <Link
          href="/facerecognition"
          className="rounded-md border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800"
        >
          ← Back to Recognition
        </Link>
      </div>

      {message && (
        <p
          className={`mb-4 rounded-md border p-3 text-xs ${
            isError
              ? "border-red-500/30 bg-red-500/10 text-red-400"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
          }`}
        >
          {message}
        </p>
      )}

      {/* Register form */}
      <div className="mb-6 rounded-xl border border-slate-800 bg-[#111c30] p-5">
        <h2 className="mb-4 font-semibold">Register New Person</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
            placeholder="Employee ID (e.g. EMP101)"
            className={inputClass}
          />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name"
            className={inputClass}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="cursor-pointer rounded-md border border-slate-700 px-4 py-2.5 text-xs text-slate-300 hover:bg-slate-800">
            Choose images (max 5)
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={handleFiles}
              className="hidden"
            />
          </label>
          <span className="text-xs text-slate-400">
            {files.length > 0 ? `${files.length} image(s) selected` : "No images selected"}
          </span>
          <button
            onClick={handleRegister}
            disabled={busy}
            className="ml-auto rounded-md bg-blue-600 px-5 py-2.5 text-xs font-semibold hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "Working..." : "Register"}
          </button>
        </div>
      </div>

      {/* Hidden input used by the per-row "Add photo" button */}
      <input
        ref={addInputRef}
        type="file"
        accept="image/*"
        onChange={handleAddPhoto}
        className="hidden"
      />

      {/* Roster table */}
      <div className="overflow-x-auto rounded-lg border border-slate-800">
        <div className="flex items-center justify-between border-b border-slate-800 p-4">
          <h3 className="text-sm font-semibold">Registered People</h3>
          <span className="text-xs text-slate-500">{people.length} total</span>
        </div>
        <table className="w-full min-w-[600px] text-left text-xs">
          <thead className="bg-[#172338] text-slate-400">
            <tr>
              <th className="p-4">Employee ID</th>
              <th className="p-4">Name</th>
              <th className="p-4">Face Samples</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {people.length === 0 ? (
              <tr>
                <td colSpan={4} className="p-8 text-center text-slate-500">
                  No people registered yet.
                </td>
              </tr>
            ) : (
              people.map((p) => (
                <tr key={p.id} className="border-t border-slate-800">
                  <td className="p-4 font-mono text-cyan-400">{p.employeeId}</td>
                  <td className="p-4">{p.name}</td>
                  <td className="p-4 text-slate-400">{p.embeddingCount}</td>
                  <td className="p-4 text-right">
                    <button
                      onClick={() => startAddPhoto(p)}
                      disabled={busy}
                      className="mr-3 text-blue-400 hover:text-blue-300 disabled:opacity-50"
                    >
                      Add photo
                    </button>
                    <button
                      onClick={() => handleDelete(p)}
                      disabled={busy}
                      className="text-red-400 hover:text-red-300 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}