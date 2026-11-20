"use client";

import Link from "next/link";
import { useState } from "react";
import LiveStream from "../../components/LiveStream";
import {
  recognizeImage,
  recognizeUrl,
  recognizeVideo,
  RecognizeResponse,
  VideoResponse,
} from "../../lib/faceApi";
import OverlayPlayer from "../../components/OverlayPlayer";
import CameraPicker from "../../components/CameraPicker";
import { useCameras, withLogin } from "../../lib/cameras";

const BASE_PATH = "/facerecognition";

type InputMode = "camera" | "image" | "video" | "url";

const modes: { id: InputMode; label: string; icon: string }[] = [
  { id: "camera", label: "Live Camera", icon: "▣" },
  { id: "image", label: "Upload Image", icon: "↑" },
  { id: "video", label: "Upload Video", icon: "▷" },
  { id: "url", label: "From URL", icon: "↗" },
];

function useSlot<T>() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");

  const [result, setResult] = useState<T | null>(null);
  const [ms, setMs] = useState<number | null>(null);
  const [at, setAt] = useState("");

  const clearResult = () => {
    setResult(null);
    setMs(null);
    setAt("");
  };

  const reset = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl("");
    clearResult();
  };

  const pick = (f: File) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(f);
    setPreviewUrl(URL.createObjectURL(f));
    clearResult();
  };

  const finish = (data: T, elapsedMs: number) => {
    setMs(elapsedMs);
    setAt(new Date().toLocaleTimeString());
    setResult(data);
  };

  return { file, previewUrl, result, ms, at, reset, pick, finish, clearResult };
}

function Stats({ items }: { items: string[][] }) {
  return (
    <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map(([title, value]) => (
        <div
          key={title}
          className="rounded-lg border border-slate-800 bg-[#101b2e] p-4"
        >
          <p className="text-[10px] uppercase text-slate-400">{title}</p>
          <h3 className="mt-2 text-xl font-bold text-white">{value}</h3>
        </div>
      ))}
    </div>
  );
}
function PreviewBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-360px w-full items-center justify-center overflow-hidden rounded-lg border border-slate-800 bg-[#0b1425] sm:h-[420px]">
      {children}
    </div>
  );
}

const pct = (v: number | null) =>
  v === null ? "--" : `${(v * 100).toFixed(0)}%`;

export default function FaceRecognitionPage() {
  const [inputMode, setInputMode] = useState<InputMode>("camera");
  const [activeTab, setActiveTab] = useState("Analyze & Live");
  const [frozen, setFrozen] = useState(false);
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sourceUrl, setSourceUrl] = useState("");
  const [urlPreview, setUrlPreview] = useState("");
  const [cameraId, setCameraId] = useState("");
  const [liveUrl, setLiveUrl] = useState("");
  const allCameras = useCameras();
  const camera =
    allCameras.find((c) => c.id === cameraId && c.modules.includes("face")) ??
    null;

  const image = useSlot<RecognizeResponse>();
  const video = useSlot<VideoResponse>();
  const slot = inputMode === "video" ? video : image; // the active section

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > 100 * 1024 * 1024) {
      setMessage("File size must be less than 100 MB.");
      event.target.value = "";
      return;
    }
    if (inputMode === "image" && !file.type.startsWith("image/")) {
      setMessage("Please select a valid image.");
      return;
    }
    if (inputMode === "video" && !file.type.startsWith("video/")) {
      setMessage("Please select a valid video.");
      return;
    }

    slot.pick(file);
    setMessage("");
  };

  const handleUrlPreview = () => {
    try {
      const parsedUrl = new URL(sourceUrl);
      if (!["http:", "https:"].includes(parsedUrl.protocol)) {
        setMessage("Please enter a valid HTTP or HTTPS URL.");
        return;
      }
      setUrlPreview(sourceUrl);
      setMessage("");
    } catch {
      setMessage("Please enter a valid URL.");
    }
  };

  // Shared runner: validates size, calls the API, stores the result in the right slot.
  const run = async <T,>(
    file: File | null,
    maxMb: number,
    call: (f: File) => Promise<T>,
    finish: (data: T, elapsedMs: number) => void,
  ) => {
    if (!file) return;
    if (file.size > maxMb * 1024 * 1024) {
      setMessage(`File must be smaller than ${maxMb} MB for this analysis.`);
      return;
    }

    setIsLoading(true);
    setMessage("");

    try {
      const start = performance.now();
      const data = await call(file);
      finish(data, Math.round(performance.now() - start));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleAnalyze = () => {
    slot.clearResult();
    if (inputMode === "video") {
      run(video.file, 100, recognizeVideo, video.finish);
    } else {
      run(image.file, 10, recognizeImage, image.finish);
    }
  };
  const handleAnalyzeUrl = async () => {
    try {
      const parsed = new URL(sourceUrl);
      if (!["http:", "https:"].includes(parsed.protocol)) {
        setMessage("Please enter a valid HTTP or HTTPS URL.");
        return;
      }
    } catch {
      setMessage("Please enter a valid URL.");
      return;
    }

    setUrlPreview(sourceUrl);
    image.clearResult();
    setIsLoading(true);
    setMessage("");

    try {
      const start = performance.now();
      const data = await recognizeUrl(sourceUrl);
      image.finish(data, Math.round(performance.now() - start));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setIsLoading(false);
    }
  };

  const detections = image.result?.detections ?? [];
  const total = detections.length;
  const matched = detections.filter((d) => d.recognized).length;
  const imageStats = [
    ["Faces Detected", image.result ? String(total) : "--"],
    [
      "Matched Rate",
      image.result && total > 0
        ? `${Math.round((matched / total) * 100)}%`
        : "--",
    ],
    ["Unknown Faces", image.result ? String(total - matched) : "--"],
    ["Processing Time", image.ms !== null ? `${image.ms} ms` : "--"],
  ];

  // Video results
  const people = video.result?.recognizedPeople ?? [];
  const snapshot = video.result?.snapshot ?? null;
  const videoStats = [
    ["People Recognized", video.result ? String(people.length) : "--"],
    ["Best Frame At", snapshot ? `${snapshot.timestamp.toFixed(1)} s` : "--"],
    [
      "Frames Matched",
      video.result
        ? String(people.reduce((sum, p) => sum + p.matchedFrames, 0))
        : "--",
    ],
    [
      "Processing Time",
      video.ms !== null ? `${(video.ms / 1000).toFixed(1)} s` : "--",
    ],
  ];

  const tabClass = (name: string) =>
    `rounded-md px-3 py-2 text-xs transition ${
      activeTab === name
        ? "bg-[#30425e] text-white"
        : "text-slate-400 hover:text-white"
    }`;

  const fileAccept = inputMode === "image" ? "image/*" : "video/*";

  return (
    <div className="min-h-screen bg-[#0b1425] p-4 text-white sm:p-6 lg:p-8">
      <div className="mb-6 flex flex-col justify-between gap-4 border-b border-slate-800 pb-5 lg:flex-row lg:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/10 text-2xl text-cyan-400">
            ◎
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h1
                style={{ fontSize: "37px" }}
                className=" font-bold leading-tight text-white  "
              >
                Face Recognition
              </h1>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-400">
                ● Online
              </span>
            </div>
            <p className="text-[17px]mt-1 text-xs text-slate-400">
              Biometric face detection, landmark verification and identity
              matching.
            </p>
          </div>
        </div>

        <div className=" text-[17px] flex flex-wrap gap-1 rounded-lg bg-[#18253a] p-1">
          <button
            onClick={() => setActiveTab("Analyze & Live")}
            className={tabClass("Analyze & Live")}
          >
            Analyze & Live
          </button>
          <Link
            href={`${BASE_PATH}/people`}
            className="rounded-md px-3 py-2 text-xs text-slate-400 hover:bg-[#30425e] hover:text-white"
          >
            People Roster
          </Link>

          <Link
            href={`${BASE_PATH}/history`}
            className="rounded-md px-3 py-2 text-xs text-slate-400 hover:bg-[#30425e] hover:text-white"
          >
            Job History
          </Link>
          <button
            onClick={() => setActiveTab("Settings")}
            className={tabClass("Settings")}
          >
            Settings
          </button>
        </div>
      </div>

      {activeTab === "Settings" ? (
        <div className="rounded-xl border border-slate-800 bg-[#111c30] p-8">
          <h2 className="text-lg font-semibold">Recognition Settings</h2>
          <p className="text-[14px]mt-2 text-sm text-slate-400">
            Recognition threshold and detection configuration will be
            implemented here.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-800 bg-[#111c30] p-4 sm:p-5">
          {/* Input source navigation */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {modes.map((mode) => (
                <button
                  key={mode.id}
                  onClick={() => {
                    setInputMode(mode.id);
                    setMessage("");
                  }}
                  className={` text-[16px] rounded-md px-3 py-2 text-xs font-medium transition ${
                    inputMode === mode.id
                      ? "bg-[#253b5b] text-blue-400"
                      : "text-slate-400 hover:bg-[#1b2940] hover:text-white"
                  }`}
                >
                  <span className="mr-2">{mode.icon}</span>
                  {mode.label}
                </button>
              ))}
            </div>
            <span className="rounded-md border border-slate-700 px-3 py-2 text-xs text-slate-400">
              ◉ Detection Overlay: Visible
            </span>
          </div>

          {/* Camera mode */}
          {inputMode === "camera" && (
            <div className="rounded-lg border border-slate-800 bg-[#101b2e] p-4">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <CameraPicker
                  model="face"
                  selectedId={camera?.id ?? ""}
                  onSelect={(c) => {
                    setCameraId(c?.id ?? "");
                    setLiveUrl(c ? withLogin(c) : "");
                  }}
                />
                <button
                  onClick={() => setFrozen(!frozen)}
                  className="rounded-md border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800"
                >
                  {frozen ? "▶ Resume Stream" : "Ⅱ Freeze Stream"}
                </button>
              </div>

              <LiveStream
                key={camera?.id ?? "custom"}
                url={camera ? withLogin(camera) : liveUrl}
                cameraName={camera?.name}
                onUrlChange={setLiveUrl}
              />
            </div>
          )}

          {/* Image / Video upload mode */}
          {(inputMode === "image" || inputMode === "video") && (
            <div className="rounded-lg border border-dashed border-cyan-500/50 bg-[#101b2e] p-5 sm:p-8">
              {!slot.previewUrl ? (
                <label className="flex min-h-260px cursor-pointer flex-col items-center justify-center text-center">
                  <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-cyan-500/10 text-3xl text-cyan-400">
                    {inputMode === "image" ? "▧" : "▷"}
                  </div>
                  <h3 className="font-semibold text-white">
                    {inputMode === "image"
                      ? "Upload Image for Recognition"
                      : "Upload Video for Analysis"}
                  </h3>
                  <p className=" text-[17px] mt-2 text-xs text-slate-400">
                    Click to browse or drag your file here.
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    {inputMode === "image"
                      ? "Maximum size: 10 MB"
                      : "Maximum size: 100 MB"}
                  </p>
                  <input
                    type="file"
                    accept={fileAccept}
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <span className="mt-5 rounded-md bg-blue-600 px-5 py-2.5 text-xl font-semibold text-white">
                    Browse Files
                  </span>
                </label>
              ) : (
                <div className="flex flex-col items-center  ">
                  <div className="w-full max-w-3xl ">
                    <PreviewBox>
                      {inputMode === "image" ? (
                        <img
                          src={slot.previewUrl}
                          alt="Selected image preview"
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <video
                          src={slot.previewUrl}
                          controls
                          className="block h-[480px] w-auto max-w-full rounded-lg bg-black"
                        />
                      )}
                    </PreviewBox>
                  </div>

                  <div className="mt-4 flex items-center gap-3 rounded-md border border-slate-700 bg-[#172338] px-4 py-2">
                    <span className="text-emerald-400">▣</span>
                    <div>
                      <p className="text-xs font-medium text-white">
                        {slot.file?.name}
                      </p>
                      {slot.file && (
                        <p className="text-[10px] text-slate-400">
                          {(slot.file.size / (1024 * 1024)).toFixed(2)} MB
                        </p>
                      )}
                    </div>
                    <button
                      onClick={slot.reset}
                      className="ml-3 text-slate-400 hover:text-red-400"
                      title="Remove file"
                    >
                      ✕
                    </button>
                    <label className="cursor-pointer text-[16px] text-blue-400 hover:text-blue-300">
                      Replace
                      <input
                        type="file"
                        accept={fileAccept}
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* URL mode */}
          {inputMode === "url" && (
            <div className="rounded-lg border border-slate-800 bg-[#101b2e] p-6">
              <h3 className="font-semibold">Analyze Media from URL</h3>
              <p className="mt-2 text-xs text-slate-400">
                Enter an accessible HTTP or HTTPS image URL.
              </p>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <input
                  type="url"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://example.com/image.jpg"
                  className="flex-1 rounded-md border border-slate-700 bg-[#18253a] px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                />
                <button
                  onClick={handleUrlPreview}
                  className="rounded-md border border-slate-700 px-5 py-3 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  Preview URL
                </button>
                <button
                  onClick={handleAnalyzeUrl}
                  disabled={isLoading || !sourceUrl.trim()}
                  className="rounded-md bg-blue-600 px-5 py-3 text-xs font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isLoading ? "Analyzing..." : "Analyze URL"}
                </button>
              </div>
              {urlPreview && (
                <div className="mt-5">
                  <img
                    src={urlPreview}
                    alt="URL image preview"
                    className="max-h-[350px] rounded-lg object-contain"
                    onError={() => setMessage("Unable to load this image URL.")}
                  />
                  <button
                    onClick={() => setUrlPreview("")}
                    className="mt-3 text-xs text-red-400"
                  >
                    Remove Preview
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Error / information message */}
          {message && (
            <p className="mt-3 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-400">
              {message}
            </p>
          )}

          {/* Analyze button (image and video) */}
          {(inputMode === "image" || inputMode === "video") && slot.file && (
            <div className="mt-4 flex justify-end">
              <button
                onClick={handleAnalyze}
                disabled={isLoading}
                className="cursor-pointer rounded-md bg-blue-600 px-5 py-3 text-xs font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isLoading
                  ? inputMode === "video"
                    ? "Analyzing video (this can take a while)..."
                    : "Analyzing..."
                  : `Analyze ${inputMode === "image" ? "Image" : "Video"}`}
              </button>
            </div>
          )}

          {/* Analyze button (URL, not connected yet) */}

          {/* Image results */}
          {(inputMode === "image" || inputMode === "url") && (
            <div className="mt-8">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="font-semibold">Analysis Results View</h2>
                  <p className="mt-1 text-x text-slate-400">
                    Parsed detections with bounding boxes and recognition
                    results.
                  </p>
                </div>
                <span className="text-x text-slate-500">
                  {image.result ? `${total} face(s) found` : "No results yet"}
                </span>
              </div>

              {image.result && (
                <div className="mb-4">
                  <PreviewBox>
                    <img
                      src={`data:image/jpeg;base64,${image.result.imageBase64}`}
                      alt="Annotated recognition result"
                      className="h-full w-full object-contain"
                    />
                  </PreviewBox>
                </div>
              )}

              <Stats items={imageStats} />

              <div className="overflow-x-auto rounded-lg border border-slate-800">
                <div className="border-b border-slate-800 p-4">
                  <h3 className="text-m font-semibold">Parsed Detections</h3>
                </div>
                <table className="w-full min-w-[650px] text-left text-xs">
                  <thead className="bg-[#172338] text-slate-400">
                    <tr>
                      <th className="p-4">Subject / Object</th>
                      <th className="p-4">Module Engine</th>
                      <th className="p-4">Bounding Box</th>
                      <th className="p-4">Confidence</th>
                      <th className="p-4">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {total === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="p-8 text-center text-slate-500"
                        >
                          {image.result
                            ? "No faces were detected in this image."
                            : "Upload an image and click Analyze to see results."}
                        </td>
                      </tr>
                    ) : (
                      detections.map((d, i) => (
                        <tr key={i} className="border-t border-slate-800">
                          <td className="p-4">
                            <span
                              className={
                                d.recognized
                                  ? "text-emerald-400"
                                  : "text-amber-400"
                              }
                            >
                              {d.name}
                            </span>
                            {d.employeeId && (
                              <span className="block font-mono text-[10px] text-slate-500">
                                {d.employeeId}
                              </span>
                            )}
                          </td>
                          <td className="p-4 text-slate-400">
                            YOLOv8 + ArcFace
                          </td>
                          <td className="p-4 text-slate-400">
                            {d.x}, {d.y} · {d.width}×{d.height}
                          </td>
                          <td className="p-4">
                            Match: {pct(d.similarity)}
                            <br />
                            <span className="text-slate-500">
                              Detection:{" "}
                              {(d.detectionConfidence * 100).toFixed(0)}%
                            </span>
                          </td>
                          <td className="p-4 text-slate-400">{image.at}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Video results */}
          {inputMode === "video" && (
            <div className="mt-8">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="font-semibold">Video Analysis Results</h2>
                  <p className="mt-1 text-xs text-slate-400">
                    People recognized across the video, sampled every half
                    second.
                  </p>
                </div>
                <span className="text-xs text-slate-500">
                  {video.result
                    ? `${people.length} person(s) found`
                    : "No results yet"}
                </span>
              </div>

              {video.result && !video.result.frames && (
                <p className="mb-4 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-400">
                  The API response has no frames field. The running API is an
                  old build. Stop it completely, rebuild, and start it again.
                </p>
              )}

              {video.result && (
                <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-lg border border-slate-800 bg-[#101b2e] p-4">
                    <h3 className="mb-3 text-sm font-semibold">
                      Video with Detections
                    </h3>
                    <OverlayPlayer
                      src={video.previewUrl}
                      frames={video.result.frames ?? []}
                    />
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#101b2e] p-4">
                    <h3 className="mb-3 text-sm font-semibold">
                      Best Snapshot
                    </h3>
                    {snapshot ? (
                      <>
                        <PreviewBox>
                          <img
                            src={`data:image/jpeg;base64,${snapshot.imageBase64}`}
                            alt="Best face snapshot"
                            className="h-full w-full object-contain"
                          />
                        </PreviewBox>
                        <p className="mt-2 text-xs text-slate-400">
                          {snapshot.faceCount
                            ? `${snapshot.faceCount} people in frame (${snapshot.recognizedCount} recognized) at `
                            : "Best frame at "}
                          {snapshot.timestamp.toFixed(1)} s · detection
                          confidence {(snapshot.confidence * 100).toFixed(0)}%
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-slate-500">
                        No registered person was recognized, so there is no
                        snapshot.
                      </p>
                    )}
                  </div>
                </div>
              )}

              <Stats items={videoStats} />

              <div className="overflow-x-auto rounded-lg border border-slate-800">
                <div className="border-b border-slate-800 p-4">
                  <h3 className="text-sm font-semibold">Recognized People</h3>
                </div>
                <table className="w-full min-w-[650px] text-left text-xs">
                  <thead className="bg-[#172338] text-slate-400">
                    <tr>
                      <th className="p-4">Person</th>
                      <th className="p-4">First Seen</th>
                      <th className="p-4">Last Seen</th>
                      <th className="p-4">Matched Frames</th>
                      <th className="p-4">Best Match</th>
                    </tr>
                  </thead>
                  <tbody>
                    {people.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="p-8 text-center text-slate-500"
                        >
                          {video.result
                            ? "No registered people were recognized in this video."
                            : "Upload a video and click Analyze to see results."}
                        </td>
                      </tr>
                    ) : (
                      people.map((p) => (
                        <tr key={p.name} className="border-t border-slate-800">
                          <td className="p-4 text-emerald-400">{p.name}</td>
                          <td className="p-4 text-slate-400">
                            {p.firstSeen.toFixed(1)} s
                          </td>
                          <td className="p-4 text-slate-400">
                            {p.lastSeen.toFixed(1)} s
                          </td>
                          <td className="p-4 text-slate-400">
                            {p.matchedFrames}
                          </td>
                          <td className="p-4">{pct(p.bestSimilarity)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
