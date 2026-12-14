"use client";

import { useEffect, useRef, useState } from "react";
import { recognizeStream, Detection, RecognizeResponse } from "../lib/faceApi";

type Snapshot = {
  key: string;
  
  name: string;
  employeeId?: string | null;
  similarity: number | null;
  confidence: number;
  seenAt: string;
  image: string;
};

const MIN_FACE = 60; // ignore tiny faces, they make poor snapshots
const TARGET_CONFIDENCE = 0.8;
// Cuts one face (with some margin) out of a full frame
function cropFace(src: string, d: Detection): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const padX=d.width*0.6;
      const padTop = d.height * 0.9;
const padBottom = d.height * 0.5;
      const x = Math.max(0, d.x - padX);
      const y = Math.max(0, d.y - padTop);
      const w = Math.min(img.naturalWidth - x, d.width  + 2 * padX);
      const h = Math.min(img.naturalHeight - y, d.height +padTop+padBottom);
      if (w <= 0 || h <= 0) return resolve(null);

      const scale = Math.min(1, 240 / Math.max(w, h));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(null);

      ctx.drawImage(img, x, y, w, h, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export default function LiveStream({
  url: urlProp,
  onUrlChange,
  cameraName,
}: {
  url?: string;
  onUrlChange?: (value: string) => void;
  cameraName?: string;
}) {
  const [ownUrl, setOwnUrl] = useState("");
const url = urlProp ?? ownUrl;
const setUrl = onUrlChange ?? setOwnUrl;
  const [streamSrc, setStreamSrc] = useState("");
  const [detections, setDetections] = useState<Detection[]>([]);
  const [snapshots, setSnapshots] = useState<Record<string, Snapshot>>({});
  const [error, setError] = useState("");
  const running = streamSrc !== "";
  const runningRef = useRef(false);
  const bestRef = useRef<Record<string, number>>({});
  const imgRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => () => { runningRef.current = false; }, []);

  const stop = () => {
    runningRef.current = false;
    setStreamSrc("");
    setDetections([]);
  };

  // Keeps the clearest snapshot of every recognized person
  const collect = async (data: RecognizeResponse) => {
    const src = `data:image/jpeg;base64,${data.imageBase64}`;

    for (const d of data.detections) {
      if (!d.recognized || d.width < MIN_FACE || d.height < MIN_FACE) continue;

      const key = d.employeeId ?? d.name;
      const previousBest = bestRef.current[key] ?? 0;
if (previousBest >= TARGET_CONFIDENCE || d.detectionConfidence <= previousBest + 0.02) continue;

      bestRef.current[key] = d.detectionConfidence;
      const image = await cropFace(src, d);
      if (!image) {
        bestRef.current[key] = previousBest;
        continue;
      }

      setSnapshots((prev) => {
        if (prev[key] && prev[key].confidence >= d.detectionConfidence) return prev;
        return {
          ...prev,
          [key]: {
            key,
            name: d.name,
            employeeId: d.employeeId,
            similarity: d.similarity,
            confidence: d.detectionConfidence,
            seenAt: new Date().toLocaleTimeString(),
            image,
          },
        };
      });
    }
  };

  const clearSnapshots = () => {
    bestRef.current = {};
    setSnapshots({});
  };

  const start = async () => {
    const link = url.trim();
    if (!link) { setError("Paste a stream link first."); return; }

    setError("");
    clearSnapshots();
    setStreamSrc(
      `${process.env.NEXT_PUBLIC_API_URL}/api/FaceRecognition/stream/mjpeg?url=${encodeURIComponent(link)}`
    );
    runningRef.current = true;

    while (runningRef.current) {
      try {
        const data = await recognizeStream(link);
        if (!runningRef.current) break;
        setDetections(data.detections);
        void collect(data); // runs beside the loop, never slows it down
      } catch (e) {
        setError(e instanceof Error ? e.message : "Recognition failed.");
        stop();
        break;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
  };

  // Draw boxes over the video whenever new detections arrive
  useEffect(() => {
    const img = imgRef.current;
    const canvas = canvasRef.current;
    if (!img || !canvas) return;

    canvas.width = img.clientWidth;
    canvas.height = img.clientHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (!img.naturalWidth) return;
    const sx = img.clientWidth / img.naturalWidth;
    const sy = img.clientHeight / img.naturalHeight;

    ctx.lineWidth = 2;
    ctx.font = "14px sans-serif";
    detections.forEach((d) => {
      const color = d.recognized ? "#34d399" : "#fbbf24";
      const label = d.similarity !== null ? `${d.name} ${(d.similarity * 100).toFixed(0)}%` : d.name;
      ctx.strokeStyle = color;
      ctx.strokeRect(d.x * sx, d.y * sy, d.width * sx, d.height * sy);
      ctx.fillStyle = color;
      ctx.fillText(label, d.x * sx, Math.max(14, d.y * sy - 4));
    });
  }, [detections]);

  const people = Object.values(snapshots);

  return (
    <div className="rounded-lg border border-slate-800 bg-[#172338] p-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          value={cameraName ?? url}
          onChange={(e) => setUrl(e.target.value)}
          disabled={running || !!cameraName}
          placeholder="http://192.168.1.15:8080/video  or  rtsp://user:pass@ip:554/stream"
          className="flex-1 rounded-md border border-slate-700 bg-[#18253a] px-4 py-3 text-sm text-white outline-none focus:border-blue-500 disabled:opacity-60"
        />
        {running ? (
          <button onClick={stop} className="rounded-md bg-red-600 px-5 py-3 text-xs font-semibold hover:bg-red-500">Stop</button>
        ) : (
          <button onClick={start} className="rounded-md bg-blue-600 px-5 py-3 text-xs font-semibold hover:bg-blue-500">Start</button>
        )}
      </div>

      {error && (
        <p className="mt-3 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400">{error}</p>
      )}

      <div className="mt-4 flex min-h-[260px] items-center justify-center rounded-lg border border-slate-800 bg-[#101b2e] p-2">
        {running ? (
<div className="relative w-full max-w-3xl">
            <img
              ref={imgRef}
              src={streamSrc}
              alt="Live stream"
className="block h-auto w-full rounded-lg"
            />
            <canvas ref={canvasRef} className="pointer-events-none absolute left-0 top-0" />
          </div>
        ) : (
          <p className="text-xs text-slate-500">Paste a link and press Start.</p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-400">
        <span>Faces: {running ? detections.length : "--"}</span>
        <span>People seen: {people.length}</span>
        <span className={running ? "text-emerald-400" : "text-slate-500"}>{running ? "● Live" : "○ Stopped"}</span>
      </div>

      {/* Snapshot gallery */}
      <div className="mt-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Detected People</h3>
          {people.length > 0 && (
            <button onClick={clearSnapshots} className="text-xs text-slate-400 hover:text-red-400">
              Clear
            </button>
          )}
        </div>

        {people.length === 0 ? (
          <p className="rounded-lg border border-slate-800 bg-[#101b2e] p-6 text-center text-xs text-slate-500">
            Recognized people will appear here with their clearest snapshot.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {people.map((p) => (
              <div key={p.key} className="overflow-hidden rounded-lg border border-slate-800 bg-[#101b2e]">
                <div className="flex h-[160px] items-center justify-center bg-[#0b1425]">
                  <img src={p.image} alt={p.name} className="h-full w-full object-contain" />
                </div>
                <div className="p-3">
                  <p className="truncate text-xs font-semibold text-emerald-400">{p.name}</p>
                  {p.employeeId && (
                    <p className="font-mono text-[10px] text-slate-500">{p.employeeId}</p>
                  )}
                  <p className="mt-1 text-[10px] text-slate-400">
                    Match {p.similarity !== null ? `${(p.similarity * 100).toFixed(0)}%` : "--"} · Seen {p.seenAt}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}