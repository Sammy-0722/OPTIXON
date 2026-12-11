"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Activity,
  Clock,
  Eye,
  Film,
  Image as ImageIcon,
  Link2,
  Loader2,
  Pause,
  Play,
  ScanFace,
  Upload,
  UserCheck,
  UserX,
  Video,
  X,
  type LucideIcon,
} from "lucide-react";
import LiveStream from "@/components/LiveStream";
import {
  recognizeImage,
  recognizeUrl,
  recognizeVideo,
  RecognizeResponse,
  VideoResponse,
} from "@/lib/faceApi";
import OverlayPlayer from "@/components/OverlayPlayer";
import CameraPicker from "@/components/CameraPicker";
import { useCameras, withLogin } from "@/lib/cameras";
import {
  Badge,
  EmptyState,
  Notice,
  PageHeader,
  Skeleton,
  StatCard,
  btnGhost,
  btnPrimary,
  inputCls,
  segBtn,
  segmentWrap,
} from "@/components/ui/kit";
import {
  Chip,
  Metric,
  Stage,
  Status,
  StatusPill,
  ViewportEmpty,
  Workspace,
  glass,
  innerCard,
  pillBtn,
  sectionLabel,
  SummaryPanel,
  streamSkin,
  tabBtn,
} from "@/components/ui/studio";

const BASE_PATH = "/facerecognition";

type InputMode = "camera" | "image" | "video" | "url";

const modes: { id: InputMode; label: string; icon: LucideIcon }[] = [
  { id: "camera", label: "Live Camera", icon: Video },
  { id: "image", label: "Upload Image", icon: Upload },
  { id: "video", label: "Upload Video", icon: Film },
  { id: "url", label: "From URL", icon: Link2 },
];

/* ------------------------------------------------------------------ */
/* Per-source state (unchanged)                                        */
/* ------------------------------------------------------------------ */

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

/* ------------------------------------------------------------------ */
/* Presentational helpers                                              */
/* ------------------------------------------------------------------ */

function Stats({ items, loading }: { items: string[][]; loading: boolean }) {
  return (
    <div className="mb-4 grid grid-cols-2 gap-4 xl:grid-cols-4">
      {items.map(([title, value]) => (
        <StatCard key={title} title={title} value={value} loading={loading} />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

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
  // UI-only state
  const [dragOver, setDragOver] = useState(false);

  const allCameras = useCameras();
  const camera =
    allCameras.find((c) => c.id === cameraId && c.modules.includes("face")) ?? null;

  const image = useSlot<RecognizeResponse>();
  const video = useSlot<VideoResponse>();
  const slot = inputMode === "video" ? video : image; // the active section

  /* ---------------- handlers (logic unchanged) ---------------- */

  // Same validation as before, shared by the file picker and drag-and-drop.
  const acceptFile = (file: File): boolean => {
    if (file.size > 100 * 1024 * 1024) {
      setMessage("File size must be less than 100 MB.");
      return false;
    }
    if (inputMode === "image" && !file.type.startsWith("image/")) {
      setMessage("Please select a valid image.");
      return false;
    }
    if (inputMode === "video" && !file.type.startsWith("video/")) {
      setMessage("Please select a valid video.");
      return false;
    }

    slot.pick(file);
    setMessage("");
    return true;
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!acceptFile(file)) event.target.value = "";
  };

  const handleDrop = (event: React.DragEvent<HTMLElement>) => {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file) acceptFile(file);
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

  /* ---------------- derived data (unchanged) ---------------- */

  const detections = image.result?.detections ?? [];
  const total = detections.length;
  const matched = detections.filter((d) => d.recognized).length;
  const imageStats = [
    ["Faces Detected", image.result ? String(total) : "--"],
    [
      "Matched Rate",
      image.result && total > 0 ? `${Math.round((matched / total) * 100)}%` : "--",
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
      video.result ? String(people.reduce((sum, p) => sum + p.matchedFrames, 0)) : "--",
    ],
    ["Processing Time", video.ms !== null ? `${(video.ms / 1000).toFixed(1)} s` : "--"],
  ];

  const tabClass = (name: string) => segBtn(activeTab === name);
  const fileAccept = inputMode === "image" ? "image/*" : "video/*";

  /* ---------------- UI-only derived values ---------------- */

  const isUpload = inputMode === "image" || inputMode === "video";
  const hasCameraSource = Boolean(camera || liveUrl);

  const status: Status = isLoading
    ? "processing"
    : inputMode === "camera"
      ? frozen
        ? "frozen"
        : hasCameraSource
          ? "live"
          : "ready"
      : slot.result
        ? "complete"
        : "ready";

  const viewportTitle =
    inputMode === "camera"
      ? "Live feed"
      : inputMode === "video"
        ? "Video viewport"
        : inputMode === "url"
          ? "URL viewport"
          : "Image viewport";

  const switchMode = (id: InputMode) => {
    setInputMode(id);
    setMessage("");
  };

  const tabActive = (group: "live" | "upload" | "url") =>
    group === "live"
      ? inputMode === "camera"
      : group === "url"
        ? inputMode === "url"
        : isUpload;

  const modeIcon = modes.find((m) => m.id === inputMode)?.icon ?? Video;
  const ModeIcon = modeIcon;

  // Session summary values (display only)
  const modeLabel = modes.find((m) => m.id === inputMode)?.label ?? "";
  const inputLabel =
    inputMode === "camera"
      ? camera?.name ?? (liveUrl ? "Custom stream URL" : "None selected")
      : inputMode === "url"
        ? sourceUrl.trim() || "No URL"
        : slot.file?.name ?? "No file";
  const lastRunLabel = inputMode === "camera" ? "--" : slot.at || "--";
  const durationLabel =
    inputMode === "camera" || slot.ms === null
      ? "--"
      : inputMode === "video"
        ? `${(slot.ms / 1000).toFixed(1)} s`
        : `${slot.ms} ms`;
  const resultLabel =
    inputMode === "video"
      ? video.result
        ? `${people.length} recognized`
        : "--"
      : inputMode !== "camera" && image.result
        ? `${total} detected, ${matched} matched`
        : "--";

  return (
    <Workspace>
      <PageHeader
        icon={ScanFace}
        title="Face Recognition"
        subtitle="Biometric face detection, landmark verification and identity matching."
        badge={
          <Badge tone="emerald" dot>
            Online
          </Badge>
        }
        actions={
          <div className={segmentWrap}>
            <button onClick={() => setActiveTab("Analyze & Live")} className={tabClass("Analyze & Live")}>
              Analyze &amp; Live
            </button>
            <Link href={`${BASE_PATH}/people`} className={segBtn(false)}>
              People Roster
            </Link>
            <Link href={`${BASE_PATH}/history`} className={segBtn(false)}>
              Job History
            </Link>
            <button onClick={() => setActiveTab("Settings")} className={tabClass("Settings")}>
              Settings
            </button>
          </div>
        }
      />

      <div className="fr-text relative flex flex-1 flex-col">
      {/* Page-scoped text scale (~10% bump over previous scale): lifts small text
          inside this page, including shared studio/kit components and LiveStream. */}
      <style>{`
        .fr-text .text-\\[10px\\],
        .fr-text .text-\\[11px\\],
        .fr-text .text-\\[12px\\],
        .fr-text .text-xs { font-size: 1.25rem !important; line-height: 1.52 !important; }
        .fr-text .text-\\[13px\\],
        .fr-text .text-sm { font-size: 1.375rem !important; line-height: 1.56 !important; }
        .fr-text .fr-tabs button {
          font-size: 1.1875rem !important;
          gap: 0.375rem;
          padding-left: 0.5rem;
          padding-right: 0.5rem;
        }
      `}</style>

        {activeTab === "Settings" ? (
          <div className={`${glass} relative p-5`}>
            <h2 className="text-4xl font-semibold text-white">Recognition Settings</h2>
            <p className="mt-2 text-sm text-slate-400">
              Recognition threshold and detection configuration will be implemented here.
            </p>
          </div>
        ) : (
          <div className="relative grid flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
            {/* ============================================================ */}
            {/* LEFT: control & input studio                                  */}
            {/* ============================================================ */}
            <aside className="flex lg:col-span-5">
              <div className={`${glass} flex w-full flex-col p-5`}>
                <div className="mb-4 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-3xl font-semibold text-white">Input studio</h2>
                    <p className="mt-1 text-sm text-slate-400">Choose a source, then run recognition.</p>
                  </div>
                  <Badge tone="slate">
                    <Eye className="h-3.5 w-3.5" /> Overlay on
                  </Badge>
                </div>

                {/* Mode tabs */}
                <div className="fr-tabs flex gap-1.5 rounded-xl border border-[#1e2a47] bg-[#0a1020] p-1.5">
                  <button
                    onClick={() => switchMode("camera")}
                    className={tabBtn(tabActive("live"))}
                  >
                    <Video className="h-4 w-4" />
                    Live Stream
                  </button>
                  <button
                    onClick={() => switchMode(isUpload ? inputMode : "image")}
                    className={tabBtn(tabActive("upload"))}
                  >
                    <Upload className="h-4 w-4" />
                    Upload Media
                  </button>
                  <button
                    onClick={() => switchMode("url")}
                    className={tabBtn(tabActive("url"))}
                  >
                    <Link2 className="h-4 w-4" />
                    URL Stream
                  </button>
                </div>

                <div className="mt-5">
                  {/* ---------- Camera ---------- */}
                  {inputMode === "camera" && (
                    <div className="space-y-4">
                      <div>
                        <p className={`${sectionLabel} mb-2.5`}>Camera</p>
                        <CameraPicker
                          model="face"
                          selectedId={camera?.id ?? ""}
                          onSelect={(c) => {
                            setCameraId(c?.id ?? "");
                            setLiveUrl(c ? withLogin(c) : "");
                          }}
                        />
                      </div>

                      <div className={`${innerCard} flex items-center justify-between gap-4 p-4`}>
                        <div className="flex items-center gap-3.5">
                          <span className="grid h-10 w-10 place-items-center rounded-lg border border-blue-500/30 bg-blue-500/10 text-blue-400">
                            <Activity className="h-4 w-4" />
                          </span>
                          <div>
                            <p className="text-sm font-medium text-white">
                              {camera?.name ?? (liveUrl ? "Custom stream URL" : "No stream selected")}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-400">
                              {hasCameraSource
                                ? "Pick another camera or paste a URL in the viewport."
                                : "Pick a camera, or paste a stream URL in the viewport."}
                            </p>
                          </div>
                        </div>
                      </div>

                      <button onClick={() => setFrozen(!frozen)} className={`${btnGhost} w-full justify-center`}>
                        {frozen ? (
                          <>
                            <Play className="h-4 w-4" /> Resume stream
                          </>
                        ) : (
                          <>
                            <Pause className="h-4 w-4" /> Freeze stream
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {/* ---------- Upload (image / video) ---------- */}
                  {isUpload && (
                    <div className="space-y-4">
                      <div className="flex items-center gap-2.5">
                        <button
                          onClick={() => switchMode("image")}
                          className={pillBtn(inputMode === "image")}
                        >
                          <ImageIcon className="h-3.5 w-3.5" /> Image
                        </button>
                        <button
                          onClick={() => switchMode("video")}
                          className={pillBtn(inputMode === "video")}
                        >
                          <Film className="h-3.5 w-3.5" /> Video
                        </button>
                      </div>

                      <div
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragOver(true);
                        }}
                        onDragLeave={() => setDragOver(false)}
                        onDrop={handleDrop}
                      >
                        {!slot.previewUrl ? (
                          <label
                            className={`relative flex min-h-[220px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed p-6 text-center transition ${
                              dragOver
                                ? "border-blue-400 bg-blue-500/10"
                                : "border-[#2a3b63] bg-[#0b1425]/50 hover:border-blue-500/50 hover:bg-[#0b1425]"
                            }`}
                          >
                            <span className="mb-3 grid h-12 w-12 place-items-center rounded-lg bg-[#16213a] text-slate-300">
                              {inputMode === "image" ? <Upload className="h-5 w-5" /> : <Film className="h-5 w-5" />}
                            </span>
                            <h3 className="relative text-3xl font-semibold text-white">
                              {dragOver
                                ? "Drop to load"
                                : inputMode === "image"
                                  ? "Drop an image here"
                                  : "Drop a video here"}
                            </h3>
                            <p className="relative mt-1.5 text-sm text-slate-400">or click to browse your files</p>
                            <p className="relative mt-1 text-xs text-slate-500">
                              {inputMode === "image" ? "Up to 10 MB" : "Up to 100 MB"}
                            </p>
                            <input
                              type="file"
                              accept={fileAccept}
                              onChange={handleFileChange}
                              className="hidden"
                            />
                            <span className={`${btnPrimary} relative mt-4`}>Browse files</span>
                          </label>
                        ) : (
                          <div
                            className={`${innerCard} flex items-center gap-4 p-4 transition ${
                              dragOver ? "border-blue-400 bg-blue-500/10" : ""
                            }`}
                          >
                            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-emerald-500/10 text-emerald-400">
                              {inputMode === "image" ? (
                                <ImageIcon className="h-5 w-5" />
                              ) : (
                                <Film className="h-5 w-5" />
                              )}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-white">{slot.file?.name}</p>
                              {slot.file && (
                                <p className="mt-0.5 text-xs text-slate-400">
                                  {(slot.file.size / (1024 * 1024)).toFixed(2)} MB · drop a file to replace
                                </p>
                              )}
                            </div>
                            <label className="cursor-pointer text-sm font-medium text-blue-400 transition hover:text-blue-300">
                              Replace
                              <input
                                type="file"
                                accept={fileAccept}
                                onChange={handleFileChange}
                                className="hidden"
                              />
                            </label>
                            <button
                              onClick={slot.reset}
                              className="grid h-9 w-9 place-items-center rounded-md text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-400"
                              title="Remove file"
                              aria-label="Remove file"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>

                      {slot.file && (
                        <button
                          onClick={handleAnalyze}
                          disabled={isLoading}
                          className={`${btnPrimary} w-full justify-center`}
                        >
                          {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                          {isLoading
                            ? inputMode === "video"
                              ? "Analyzing video (this can take a while)..."
                              : "Analyzing..."
                            : `Analyze ${inputMode === "image" ? "image" : "video"}`}
                        </button>
                      )}
                    </div>
                  )}

                  {/* ---------- URL ---------- */}
                  {inputMode === "url" && (
                    <div className="space-y-4">
                      <div>
                        <p className={`${sectionLabel} mb-2.5`}>Image URL</p>
                        <input
                          type="url"
                          value={sourceUrl}
                          onChange={(e) => setSourceUrl(e.target.value)}
                          placeholder="https://example.com/image.jpg"
                          className={`${inputCls} w-full`}
                        />
                        <p className="mt-2 text-xs text-slate-400">
                          Enter an accessible HTTP or HTTPS image URL.
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <button onClick={handleUrlPreview} className={`${btnGhost} justify-center`}>
                          Preview URL
                        </button>
                        <button
                          onClick={handleAnalyzeUrl}
                          disabled={isLoading || !sourceUrl.trim()}
                          className={`${btnPrimary} justify-center`}
                        >
                          {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                          {isLoading ? "Analyzing..." : "Analyze URL"}
                        </button>
                      </div>

                      {urlPreview && (
                        <button
                          onClick={() => setUrlPreview("")}
                          className="text-sm text-rose-400 transition hover:text-rose-300"
                        >
                          Remove preview
                        </button>
                      )}
                    </div>
                  )}

                  {/* Error / information message */}
                  {message && (
                    <div className="mt-4">
                      <Notice>{message}</Notice>
                    </div>
                  )}
                </div>

                <SummaryPanel
                  status={status}
                  footnote="YOLOv8 detection + ArcFace matching"
                  rows={[
                    ["Source", modeLabel],
                    ["Input", inputLabel],
                    ["Last run", lastRunLabel],
                    ["Duration", durationLabel],
                    ["Result", resultLabel],
                  ]}
                />
              </div>
            </aside>

            {/* ============================================================ */}
            {/* RIGHT: viewport + results stage                               */}
            {/* ============================================================ */}
            <section className="flex flex-col gap-5 lg:col-span-7">
              {/* ---------- Viewport ---------- */}
              <div className={`${glass} flex flex-1 flex-col overflow-hidden`}>
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1e2a47] px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-lg border border-blue-500/30 bg-blue-500/10 text-blue-400">
                      <ModeIcon className="h-4 w-4" />
                    </span>
                    <h2 className="text-3xl font-semibold text-white">{viewportTitle}</h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <StatusPill status={status} />
                  </div>
                </div>

                {/* Camera */}
                {inputMode === "camera" && (
                  <div className="flex-1 bg-[#0b1425] p-5">
                    <div className={streamSkin}>
                      <LiveStream
                        key={camera?.id ?? "custom"}
                        url={camera ? withLogin(camera) : liveUrl}
                        cameraName={camera?.name}
                        onUrlChange={setLiveUrl}
                      />
                    </div>
                  </div>
                )}

                {/* Image upload */}
                {inputMode === "image" && (
                  <Stage empty={!image.result && !image.previewUrl}>
                    {image.result ? (
                      <img
                        src={`data:image/jpeg;base64,${image.result.imageBase64}`}
                        alt="Annotated recognition result"
                        className="max-h-[540px] w-full object-contain"
                      />
                    ) : image.previewUrl ? (
                      <img
                        src={image.previewUrl}
                        alt="Selected image preview"
                        className="max-h-[540px] w-full object-contain"
                      />
                    ) : (
                      <ViewportEmpty
                        icon={ImageIcon}
                        title="No image loaded"
                        text="Drop an image into the input studio to preview it here."
                      />
                    )}
                  </Stage>
                )}

                {/* Video upload */}
                {inputMode === "video" && (
                  <Stage empty={!video.result && !video.previewUrl}>
                    {video.result ? (
                      <div className="w-full">
                        <OverlayPlayer src={video.previewUrl} frames={video.result.frames ?? []} />
                      </div>
                    ) : video.previewUrl ? (
                      <video
                        src={video.previewUrl}
                        controls
                        className="max-h-[540px] w-full rounded-lg bg-black"
                      />
                    ) : (
                      <ViewportEmpty
                        icon={Film}
                        title="No video loaded"
                        text="Drop a video into the input studio to preview it here."
                      />
                    )}
                  </Stage>
                )}

                {/* URL */}
                {inputMode === "url" && (
                  <Stage empty={!image.result && !urlPreview}>
                    {image.result ? (
                      <img
                        src={`data:image/jpeg;base64,${image.result.imageBase64}`}
                        alt="Annotated recognition result"
                        className="max-h-[540px] w-full object-contain"
                      />
                    ) : urlPreview ? (
                      <img
                        src={urlPreview}
                        alt="URL image preview"
                        className="max-h-[540px] w-full object-contain"
                        onError={() => setMessage("Unable to load this image URL.")}
                      />
                    ) : (
                      <ViewportEmpty
                        icon={Link2}
                        title="No URL loaded"
                        text="Enter an image URL and choose Preview URL or Analyze URL."
                      />
                    )}
                  </Stage>
                )}

                {/* Viewport footer */}
                <div className="flex items-center justify-between gap-4 border-t border-[#1e2a47] px-5 py-3.5 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" />
                    {slot.at ? `Last run ${slot.at}` : "No analysis run yet"}
                  </span>
                  <span>YOLOv8 + ArcFace</span>
                </div>
              </div>

              {/* ---------- Image results ---------- */}
              {(inputMode === "image" || inputMode === "url") && (
                <div className={`${glass} p-5`}>
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-4xl font-semibold text-white">Analysis results</h2>
                      <p className="mt-1 text-sm text-slate-400">
                        Detections with bounding boxes and recognition results.
                      </p>
                    </div>
                    <Badge tone={image.result ? "blue" : "slate"}>
                      {image.result ? `${total} face(s) found` : "No results yet"}
                    </Badge>
                  </div>

                  {isLoading && !image.result && <Skeleton className="mb-4 h-[160px] w-full rounded-xl" />}

                  <Stats items={imageStats} loading={isLoading && !image.result} />

                  {total === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#243252]">
                      <EmptyState
                        icon={UserX}
                        title={
                          image.result ? "No faces were detected in this image." : "No results yet"
                        }
                        text={
                          image.result
                            ? undefined
                            : "Upload an image and click Analyze to see results."
                        }
                      />
                    </div>
                  ) : (
                    <ul className="space-y-4">
                      {detections.map((d, i) => (
                        <li
                          key={i}
                          className={`${innerCard} p-4 transition hover:border-blue-500/40 hover:bg-white/[0.04]`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div className="flex items-center gap-3.5">
                              <span
                                className={`grid h-11 w-11 place-items-center rounded-lg ${
                                  d.recognized
                                    ? "bg-emerald-500/10 text-emerald-400"
                                    : "bg-amber-500/10 text-amber-400"
                                }`}
                              >
                                {d.recognized ? <UserCheck className="h-5 w-5" /> : <UserX className="h-5 w-5" />}
                              </span>
                              <div>
                                <p
                                  className={`text-2xl font-medium ${
                                    d.recognized ? "text-emerald-400" : "text-amber-400"
                                  }`}
                                >
                                  {d.name}
                                </p>
                                {d.employeeId && (
                                  <p className="mt-0.5 text-xs text-slate-400">{d.employeeId}</p>
                                )}
                              </div>
                            </div>
                            <Chip tone={d.recognized ? "emerald" : "amber"}>
                              {d.recognized ? "Matched" : "Unknown"}
                            </Chip>
                          </div>

                          <div className="mt-4 grid gap-4 sm:grid-cols-2">
                            <Metric
                              label="Match"
                              value={d.similarity}
                            />
                            <Metric label="Detection" value={d.detectionConfidence} />
                          </div>

                          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-400">
                            <span>
                              Box {d.x}, {d.y} · {d.width}×{d.height}
                            </span>
                            <span>YOLOv8 + ArcFace</span>
                            {image.at && <span>{image.at}</span>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* ---------- Video results ---------- */}
              {inputMode === "video" && (
                <div className={`${glass} p-5`}>
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-4xl font-semibold text-white">Video analysis results</h2>
                      <p className="mt-1 text-sm text-slate-400">
                        People recognized across the video, sampled every half second.
                      </p>
                    </div>
                    <Badge tone={video.result ? "blue" : "slate"}>
                      {video.result ? `${people.length} person(s) found` : "No results yet"}
                    </Badge>
                  </div>

                  {isLoading && !video.result && <Skeleton className="mb-4 h-[160px] w-full rounded-xl" />}

                  {video.result && !video.result.frames && (
                    <div className="mb-4">
                      <Notice>
                        The API response has no frames field. The running API is an old build. Stop it
                        completely, rebuild, and start it again.
                      </Notice>
                    </div>
                  )}

                  <Stats items={videoStats} loading={isLoading && !video.result} />

                  {video.result && (
                    <div className={`${innerCard} mb-5 p-4`}>
                      <h3 className="mb-3 text-2xl font-semibold text-white">Best snapshot</h3>
                      {snapshot ? (
                        <div className="flex flex-col gap-4 sm:flex-row">
                          <div className="relative h-[220px] w-full overflow-hidden rounded-xl border border-[#1e2a47] bg-[#0a1020] sm:w-[320px] sm:shrink-0">
                            <img
                              src={`data:image/jpeg;base64,${snapshot.imageBase64}`}
                              alt="Best face snapshot"
                              className="relative h-full w-full object-contain"
                            />
                          </div>
                          <div className="flex-1 space-y-4">
                            <p className="text-sm text-slate-400">
                              {snapshot.faceCount
                                ? `${snapshot.faceCount} people in frame (${snapshot.recognizedCount} recognized) at `
                                : "Best frame at "}
                              {snapshot.timestamp.toFixed(1)} s
                            </p>
                            <Metric label="Detection confidence" value={snapshot.confidence} />
                          </div>
                        </div>
                      ) : (
                        <EmptyState
                          icon={UserX}
                          title="No snapshot"
                          text="No registered person was recognized, so there is no snapshot."
                        />
                      )}
                    </div>
                  )}

                  <h3 className="mb-3 text-2xl font-semibold text-white">Recognized people</h3>
                  {people.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#243252]">
                      <EmptyState
                        icon={UserX}
                        title={
                          video.result
                            ? "No registered people were recognized in this video."
                            : "No results yet"
                        }
                        text={
                          video.result
                            ? undefined
                            : "Upload a video and click Analyze to see results."
                        }
                      />
                    </div>
                  ) : (
                    <ul className="space-y-4">
                      {people.map((p) => (
                        <li
                          key={p.name}
                          className={`${innerCard} p-4 transition hover:border-blue-500/40 hover:bg-white/[0.04]`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-4">
                            <div className="flex items-center gap-3.5">
                              <span className="grid h-11 w-11 place-items-center rounded-lg bg-emerald-500/10 text-emerald-400">
                                <UserCheck className="h-5 w-5" />
                              </span>
                              <p className="text-2xl font-medium text-emerald-400">{p.name}</p>
                            </div>
                            <Chip tone="emerald">{p.matchedFrames} frames matched</Chip>
                          </div>
                          <div className="mt-4 grid gap-4 sm:grid-cols-2">
                            <Metric label="Best match" value={p.bestSimilarity} />
                            <div className="flex items-end justify-between gap-4 text-xs text-slate-400 sm:justify-end">
                              <span>First seen {p.firstSeen.toFixed(1)} s</span>
                              <span>Last seen {p.lastSeen.toFixed(1)} s</span>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </Workspace>
  );
}