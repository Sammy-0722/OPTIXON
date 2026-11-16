"use client";

import { useState } from "react";
import OverlayPlayer from "../../components/OverlayPlayer";
import {
  detectPhonesInImage,
  detectPhonesInVideo,
  PhoneImageResponse,
  PhoneVideoResponse,
} from "../../lib/phoneApi";

type Mode = "image" | "video";

function PreviewBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-[360px] w-full items-center justify-center overflow-hidden rounded-lg border border-slate-800 bg-[#0b1425] sm:h-[420px]">
      {children}
    </div>
  );
}

function Stats({ items }: { items: string[][] }) {
  return (
    <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map(([title, value]) => (
        <div key={title} className="rounded-lg border border-slate-800 bg-[#101b2e] p-4">
          <p className="text-[10px] uppercase text-slate-400">{title}</p>
          <h3 className="mt-2 text-xl font-bold text-white">{value}</h3>
        </div>
      ))}
    </div>
  );
}

export default function PhoneDetectionPage() {
  const [mode, setMode] = useState<Mode>("image");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [imageResult, setImageResult] = useState<PhoneImageResponse | null>(null);
  const [videoResult, setVideoResult] = useState<PhoneVideoResponse | null>(null);
  const [ms, setMs] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const clearResults = () => {
    setImageResult(null);
    setVideoResult(null);
    setMs(null);
  };

  const reset = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl("");
    clearResults();
  };

  const switchMode = (next: Mode) => {
    reset();
    setMessage("");
    setMode(next);
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;

    if (!picked.type.startsWith(mode === "image" ? "image/" : "video/")) {
      setMessage(`Please select a valid ${mode}.`);
      return;
    }

    const limitMb = mode === "image" ? 10 : 100;
    if (picked.size > limitMb * 1024 * 1024) {
      setMessage(`File must be smaller than ${limitMb} MB.`);
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(picked);
    setPreviewUrl(URL.createObjectURL(picked));
    clearResults();
    setMessage("");
  };

  const analyze = async () => {
    if (!file) return;

    clearResults();
    setLoading(true);
    setMessage("");

    try {
      const start = performance.now();

      if (mode === "image") setImageResult(await detectPhonesInImage(file));
      else setVideoResult(await detectPhonesInVideo(file));

      setMs(Math.round(performance.now() - start));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const phones = imageResult?.detections ?? [];
  const bestConfidence = phones.length > 0 ? Math.max(...phones.map((p) => p.confidence)) : null;

  const imageStats = [
    ["Phones Detected", imageResult ? String(imageResult.totalPhones) : "--"],
    ["Best Confidence", bestConfidence !== null ? `${(bestConfidence * 100).toFixed(0)}%` : "--"],
    ["Processing Time", ms !== null ? `${ms} ms` : "--"],
  ];

  const videoStats = [
    [
      "Frames With Phone",
      videoResult ? `${videoResult.framesWithPhone} of ${videoResult.framesAnalysed}` : "--",
    ],
    ["Phone Visible Time", videoResult ? `${videoResult.phoneSeconds.toFixed(1)} s` : "--"],
    ["Max Phones In Frame", videoResult ? String(videoResult.maxPhonesInFrame) : "--"],
    ["Processing Time", ms !== null ? `${(ms / 1000).toFixed(1)} s` : "--"],
  ];

  const tabClass = (active: boolean) =>
    `rounded-md px-3 py-2 text-xs font-medium transition ${
      active
        ? "bg-[#253b5b] text-blue-400"
        : "text-slate-400 hover:bg-[#1b2940] hover:text-white"
    }`;

  return (
    <div className="min-h-screen bg-[#0b1425] p-4 text-white sm:p-6 lg:p-8">
      <div className="mb-6 border-b border-slate-800 pb-5">
        <h1 className="text-xl font-bold sm:text-2xl">Phone Detection</h1>
        <p className="mt-1 text-xs text-slate-400">
          Find mobile phones in images and videos.
        </p>
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#111c30] p-4 sm:p-5">
        <div className="mb-5 flex gap-2">
          <button onClick={() => switchMode("image")} className={tabClass(mode === "image")}>
            ↑ Upload Image
          </button>
          <button onClick={() => switchMode("video")} className={tabClass(mode === "video")}>
            ▷ Upload Video
          </button>
        </div>

        {/* Upload area */}
        <div className="rounded-lg border border-dashed border-cyan-500/50 bg-[#101b2e] p-5 sm:p-8">
          {!previewUrl ? (
            <label className="flex min-h-[220px] cursor-pointer flex-col items-center justify-center text-center">
              <h3 className="font-semibold">
                {mode === "image" ? "Upload an image" : "Upload a video"}
              </h3>
              <p className="mt-2 text-xs text-slate-500">
                {mode === "image" ? "Maximum size: 10 MB" : "Maximum size: 100 MB"}
              </p>
              <input
                type="file"
                accept={mode === "image" ? "image/*" : "video/*"}
                onChange={handleFile}
                className="hidden"
              />
              <span className="mt-5 rounded-md bg-blue-600 px-5 py-2.5 text-xs font-semibold">
                Browse Files
              </span>
            </label>
          ) : (
            <div className="flex flex-col items-center">
              <div className="w-full max-w-3xl">
                <PreviewBox>
                  {mode === "image" ? (
                    <img
                      src={previewUrl}
                      alt="Selected image preview"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <video
                      src={previewUrl}
                      controls
                      className="h-full w-full object-contain"
                    />
                  )}
                </PreviewBox>
              </div>

              <div className="mt-4 flex items-center gap-3 rounded-md border border-slate-700 bg-[#172338] px-4 py-2">
                <div>
                  <p className="text-xs font-medium">{file?.name}</p>
                  {file && (
                    <p className="text-[10px] text-slate-400">
                      {(file.size / (1024 * 1024)).toFixed(2)} MB
                    </p>
                  )}
                </div>
                <button
                  onClick={reset}
                  className="ml-3 text-slate-400 hover:text-red-400"
                  title="Remove file"
                >
                  ✕
                </button>
              </div>
            </div>
          )}
        </div>

        {message && (
          <p className="mt-3 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-400">
            {message}
          </p>
        )}

        {file && (
          <div className="mt-4 flex justify-end">
            <button
              onClick={analyze}
              disabled={loading}
              className="rounded-md bg-blue-600 px-5 py-3 text-xs font-semibold hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading
                ? mode === "video"
                  ? "Analyzing video (this can take a while)..."
                  : "Analyzing..."
                : `Detect Phones in ${mode === "image" ? "Image" : "Video"}`}
            </button>
          </div>
        )}

        {/* Image results */}
        {mode === "image" && (
          <div className="mt-8">
            <h2 className="mb-4 font-semibold">Detection Results</h2>

            {imageResult && (
              <div className="mb-4">
                <PreviewBox>
                  <img
                    src={`data:image/jpeg;base64,${imageResult.imageBase64}`}
                    alt="Annotated result"
                    className="h-full w-full object-contain"
                  />
                </PreviewBox>
              </div>
            )}

            <Stats items={imageStats} />

            <div className="overflow-x-auto rounded-lg border border-slate-800">
              <table className="w-full min-w-[500px] text-left text-xs">
                <thead className="bg-[#172338] text-slate-400">
                  <tr>
                    <th className="p-4">#</th>
                    <th className="p-4">Bounding Box</th>
                    <th className="p-4">Confidence</th>
                  </tr>
                </thead>
                <tbody>
                  {phones.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="p-8 text-center text-slate-500">
                        {imageResult
                          ? "No phones were detected in this image."
                          : "Upload an image and click Detect to see results."}
                      </td>
                    </tr>
                  ) : (
                    phones.map((p, i) => (
                      <tr key={i} className="border-t border-slate-800">
                        <td className="p-4 text-slate-400">{i + 1}</td>
                        <td className="p-4 text-slate-400">
                          {p.x}, {p.y} · {p.width}×{p.height}
                        </td>
                        <td className="p-4 text-orange-400">
                          {(p.confidence * 100).toFixed(0)}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Video results */}
        {mode === "video" && (
          <div className="mt-8">
            <h2 className="mb-4 font-semibold">Video Results</h2>

            {videoResult && (
              <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-lg border border-slate-800 bg-[#101b2e] p-4">
                  <h3 className="mb-3 text-sm font-semibold">Video with Detections</h3>
                  <OverlayPlayer src={previewUrl} frames={videoResult.frames} />
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#101b2e] p-4">
                  <h3 className="mb-3 text-sm font-semibold">Best Snapshot</h3>
                  {videoResult.snapshot ? (
                    <>
                      <PreviewBox>
                        <img
                          src={`data:image/jpeg;base64,${videoResult.snapshot.imageBase64}`}
                          alt="Best snapshot"
                          className="h-full w-full object-contain"
                        />
                      </PreviewBox>
                      <p className="mt-2 text-xs text-slate-400">
                        {videoResult.snapshot.phoneCount} phone(s) at{" "}
                        {videoResult.snapshot.timestamp.toFixed(1)} s · confidence{" "}
                        {(videoResult.snapshot.confidence * 100).toFixed(0)}%
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-slate-500">
                      No phones were detected, so there is no snapshot.
                    </p>
                  )}
                </div>
              </div>
            )}

            <Stats items={videoStats} />

            <p className="text-xs text-slate-500">
              Visible time counts how long a phone was in view, sampled every half
              second. It does not yet tell whether someone was using it.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}