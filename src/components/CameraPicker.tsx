"use client";

import Link from "next/link";
import { Camera, useCameras } from "../lib/cameras";
import { MODELS, ModelId } from "../lib/models";

// Dropdown of the cameras that have this model switched on
export default function CameraPicker({
  model,
  selectedId,
  onSelect,
  disabled = false,
}: {
  model: ModelId;
  selectedId: string;
  onSelect: (camera: Camera | null) => void;
  disabled?: boolean;
}) {
  const cameras = useCameras();
  const list = cameras.filter((c) => c.modules.includes(model));
  const modelName = MODELS.find((m) => m.id === model)?.name ?? model;
  const selected = list.find((c) => c.id === selectedId);

  if (list.length === 0) {
    return (
      <p className="mb-4 rounded-md border border-slate-800 bg-[#101b2e] p-3 text-xs text-slate-400">
        No camera uses {modelName} yet. Add one in{" "}
        <Link href="/cameras" className="text-blue-400 underline">
          Cameras
        </Link>
        , or paste a stream link below.
      </p>
    );
  }

  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <label htmlFor="camera-picker" className="text-sm font-semibold text-slate-300">
        Select Camera Stream:
      </label>
      <select
        id="camera-picker"
        value={selected?.id ?? ""}
        disabled={disabled}
        onChange={(e) => onSelect(list.find((c) => c.id === e.target.value) ?? null)}
        className="rounded-md border border-slate-700 bg-[#18253a] px-3 py-3 text-sm text-white outline-none focus:border-blue-500 disabled:opacity-60"
      >
        <option value="">Custom link…</option>
        {list.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name} · {c.location}
          </option>
        ))}
      </select>

      {selected && (
        <span
          className={`text-[11px] ${
            selected.status === "online"
              ? "text-emerald-400"
              : selected.status === "offline"
              ? "text-red-400"
              : "text-slate-500"
          }`}
        >
          ● {selected.status === "unknown" ? "not tested" : selected.status}
          {selected.width ? ` · ${selected.width}×${selected.height}` : ""}
        </span>
      )}
    </div>
  );
}