"use client";

import { useState } from "react";
import {
  Car,
  Check,
  Film,
  Image as ImageIcon,
  Loader2,
  Plus,
  ScanFace,
  Smartphone,
  Upload,
  UserCheck,
  UserX,
  Video,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  recognizeImage,
  recognizeVideo,
  RecognizeResponse,
  VideoResponse,
} from "../lib/faceApi";
import {
  detectPhonesInImage,
  detectPhonesInVideo,
  PhoneImageResponse,
  PhoneVideoResponse,
} from "../lib/phoneApi";
import CameraPicker from "./CameraPicker";
import { useCameras, withLogin } from "../lib/cameras";
import {
  COLORS,
  MODELS,
  ModelId,
  faceBoxes,
  faceLayer,
  matchImage,
  matchVideo,
  useEnabledModels,
} from "../lib/models";
import { OverlayImage, OverlayVideo } from "./DetectionOverlay";
import MultiLiveStream, { ResultTable } from "./MultiLiveStream";
import {
  EmptyState,
  Notice,
  PageHeader,
  StatCard,
  btnPrimary,
} from "./ui/kit";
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
} from "./ui/studio";

type Source = "live" | "image" | "video";

const SOURCES: { id: Source; label: string; icon: LucideIcon }[] = [
  { id: "live", label: "Live Camera", icon: Video },
  { id: "image", label: "Upload Image", icon: Upload },
  { id: "video", label: "Upload Video", icon: Film },
];

const HEADER_ICONS: Record<string, LucideIcon> = {
  face: ScanFace,
  phone: Smartphone,
  traffic: Car,
};

export default function ModelWorkspace({
  primary,
  title,
  subtitle,
}: {
  primary: ModelId;
  title: string;
  subtitle: string;
}) {
  const { enabled } = useEnabledModels();

  // Other active models the user added to this page's source
  const [extras, setExtras] = useState<ModelId[]>([]);
  const [source, setSource] = useState<Source>("live");
  const [liveUrl, setLiveUrl] = useState("");

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [seconds, setSeconds] = useState<number | null>(null);
  const [analysedAt, setAnalysedAt] = useState("");
  const [dragOver, setDragOver] = useState(false); // UI only

  const [faceImage, setFaceImage] = useState<RecognizeResponse | null>(null);
  const [phoneImage, setPhoneImage] = useState<PhoneImageResponse | null>(null);
  const [faceVideo, setFaceVideo] = useState<VideoResponse | null>(null);
  const [phoneVideo, setPhoneVideo] = useState<PhoneVideoResponse | null>(null);
  const [cameraId, setCameraId] = useState("");
  const allCameras = useCameras();
  const camera =
    allCameras.find((c) => c.id === cameraId && c.modules.includes(primary)) ?? null;

  const others = MODELS.filter((m) => m.id !== primary && enabled.includes(m.id));
  const active: ModelId[] = [
    primary,
    ...extras.filter((id) => others.some((m) => m.id === id)),
  ];
  const has = (id: ModelId) => active.includes(id);

  const toggleExtra = (id: ModelId) =>
    setExtras((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id]
    );

  const clearResults = () => {
    setFaceImage(null);
    setPhoneImage(null);
    setFaceVideo(null);
    setPhoneVideo(null);
    setSeconds(null);
  };

  const reset = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl("");
    clearResults();
  };

  const switchSource = (next: Source) => {
    reset();
    setMessage("");
    setSource(next);
  };

  // Same validation as before, shared by the file picker and drag-and-drop.
  const acceptFile = (picked: File) => {
    if (!picked.type.startsWith(source === "image" ? "image/" : "video/")) {
      setMessage(`Please select a valid ${source}.`);
      return;
    }

    const limitMb = source === "image" ? 10 : 100;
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

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    acceptFile(picked);
  };

  const handleDrop = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    setDragOver(false);
    const picked = e.dataTransfer.files?.[0];
    if (picked) acceptFile(picked);
  };

  const analyze = async () => {
    if (!file) return;

    clearResults();
    setLoading(true);
    setMessage("");

    const start = performance.now();
    const jobs: { name: string; run: Promise<void> }[] = [];

    if (source === "image") {
      if (has("face"))
        jobs.push({ name: "Face recognition", run: recognizeImage(file).then(setFaceImage) });
      if (has("phone"))
        jobs.push({ name: "Phone detection", run: detectPhonesInImage(file).then(setPhoneImage) });
    } else {
      if (has("face"))
        jobs.push({ name: "Face recognition", run: recognizeVideo(file).then(setFaceVideo) });
      if (has("phone"))
        jobs.push({ name: "Phone detection", run: detectPhonesInVideo(file).then(setPhoneVideo) });
    }

    // The selected models run at the same time. If one fails, the others still show.
    const results = await Promise.allSettled(jobs.map((j) => j.run));

    const errors = results
      .map((r, i) =>
        r.status === "rejected"
          ? `${jobs[i].name}: ${r.reason instanceof Error ? r.reason.message : "failed"}`
          : null
      )
      .filter(Boolean);

    if (errors.length > 0) setMessage(errors.join("  |  "));

    setSeconds((performance.now() - start) / 1000);
    setAnalysedAt(new Date().toLocaleTimeString());
    setLoading(false);
  };

  const imageMatch =
    has("phone") && phoneImage
      ? matchImage(phoneImage.detections, has("face") ? faceImage?.detections ?? [] : [])
      : null;

  const imageBoxes = [
    ...(has("face") ? faceBoxes(faceImage?.detections ?? []) : []),
    ...(imageMatch?.boxes ?? []),
  ];

  const videoMatch =
    has("phone") && phoneVideo
      ? matchVideo(phoneVideo.frames, has("face") ? faceVideo?.frames : undefined)
      : null;

  const videoLayers = [
    ...(has("face") ? [faceLayer(faceVideo?.frames)] : []),
    ...(has("phone") ? [videoMatch?.layer ?? []] : []),
  ];

  const hasResult = faceImage || phoneImage || faceVideo || phoneVideo;

  /* ---------------- UI-only derived values ---------------- */

  const hasCameraSource = Boolean(camera || liveUrl);
  const status: Status = loading
    ? "processing"
    : source === "live"
      ? hasCameraSource
        ? "live"
        : "ready"
      : hasResult
        ? "complete"
        : "ready";

  const activeNames = active
    .map((id) => MODELS.find((m) => m.id === id)?.name)
    .filter(Boolean)
    .join(" + ");

  const viewportTitle =
    source === "live" ? "Live feed" : source === "image" ? "Image viewport" : "Video viewport";
  const SourceIcon = SOURCES.find((s) => s.id === source)?.icon ?? Video;

  const sourceLabel = SOURCES.find((s) => s.id === source)?.label ?? "";
  const inputLabel =
    source === "live"
      ? camera?.name ?? (liveUrl ? "Custom stream URL" : "None selected")
      : file?.name ?? "No file";
  const resultLabel =
    source === "live"
      ? "--"
      : [
          faceImage && `${faceImage.detections.length} face(s)`,
          faceVideo && `${faceVideo.recognizedPeople.length} person(s)`,
          phoneImage && `${phoneImage.totalPhones} phone(s)`,
          phoneVideo && `max ${phoneVideo.maxPhonesInFrame} phone(s) in frame`,
        ]
          .filter(Boolean)
          .join(", ") || "--";

  const modelChips = MODELS.filter((m) => m.id === primary || others.some((o) => o.id === m.id));

  return (
    <Workspace>
      <PageHeader
        icon={HEADER_ICONS[primary as string] ?? ScanFace}
        title={title}
        subtitle={subtitle}
      />

      <div className="mw-text relative flex flex-1 flex-col">
        <style>{`
          .mw-text .text-\\[10px\\],
          .mw-text .text-\\[11px\\],
          .mw-text .text-\\[12px\\],
          .mw-text .text-xs { font-size: 1.2125rem !important; line-height: 1.5 !important; }
          .mw-text .text-\\[13px\\],
          .mw-text .text-sm { font-size: 1.33375rem !important; line-height: 1.54 !important; }
          .mw-text .mw-tabs button {
            font-size: 1.151875rem !important;
            gap: 0.375rem;
            padding-left: 0.5rem;
            padding-right: 0.5rem;
          }
        `}</style>

        <div className="relative grid flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
          {/* ============================================================ */}
          {/* LEFT: control & input studio                                  */}
          {/* ============================================================ */}
          <aside className="flex lg:col-span-5">
            <div className={`${glass} flex w-full flex-col p-5`}>
              <div className="mb-4">
                <h2 className="text-2xl font-semibold text-white">Input studio</h2>
                <p className="mt-1 text-sm text-slate-400">Choose a source, then run the selected models.</p>
              </div>

              {/* Source tabs */}
              <div className="mw-tabs flex gap-1.5 rounded-xl border border-[#1e2a47] bg-[#0a1020] p-1.5">
                {SOURCES.map((s) => {
                  const Icon = s.icon;
                  return (
                    <button
                      key={s.id}
                      onClick={() => switchSource(s.id)}
                      className={tabBtn(source === s.id)}
                      suppressHydrationWarning
                    >
                      <Icon className="h-4 w-4" />
                      {s.label}
                    </button>
                  );
                })}
              </div>

              {/* Models running on this source */}
              <div className="mt-5">
                <p className={`${sectionLabel} mb-2.5`}>Models</p>
                <div className="flex flex-wrap items-center gap-2.5">
                  {modelChips.map((m) => {
                    const locked = m.id === primary;
                    const on = has(m.id);
                    return (
                      <button
                        key={m.id}
                        disabled={locked}
                        onClick={() => toggleExtra(m.id)}
                        title={locked ? "This is the page's own model" : m.description}
                        className={`${pillBtn(on)} ${locked ? "cursor-default" : ""}`}
                      >
                        {on ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                        {m.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5">
                {/* ---------- Live ---------- */}
                {source === "live" && (
                  <div className="space-y-4">
                    <div>
                      <p className={`${sectionLabel} mb-2.5`}>Camera</p>
                      <CameraPicker
                        model={primary}
                        selectedId={camera?.id ?? ""}
                        onSelect={(c) => {
                          setCameraId(c?.id ?? "");
                          // run every module that this camera has switched on
                          setExtras(c ? c.modules.filter((m) => m !== primary) : []);
                        }}
                      />
                    </div>
                    <div className={`${innerCard} p-4`}>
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
                )}

                {/* ---------- Upload ---------- */}
                {source !== "live" && (
                  <div className="space-y-4">
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOver(true);
                      }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={handleDrop}
                    >
                      {!previewUrl ? (
                        <label
                          className={`relative flex min-h-[220px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed p-6 text-center transition ${
                            dragOver
                              ? "border-blue-400 bg-blue-500/10"
                              : "border-[#2a3b63] bg-[#0b1425]/50 hover:border-blue-500/50 hover:bg-[#0b1425]"
                          }`}
                        >
                          <span className="mb-3 grid h-12 w-12 place-items-center rounded-lg bg-[#16213a] text-slate-300">
                            {source === "image" ? <Upload className="h-5 w-5" /> : <Film className="h-5 w-5" />}
                          </span>
                          <h3 className="relative text-2xl font-semibold text-white">
                            {dragOver
                              ? "Drop to load"
                              : source === "image"
                                ? "Drop an image here"
                                : "Drop a video here"}
                          </h3>
                          <p className="relative mt-1.5 text-sm text-slate-400">or click to browse your files</p>
                          <p className="relative mt-1 text-xs text-slate-500">
                            {source === "image" ? "Up to 10 MB" : "Up to 100 MB"}
                          </p>
                          <input
                            type="file"
                            accept={source === "image" ? "image/*" : "video/*"}
                            onChange={handleFile}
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
                            {source === "image" ? <ImageIcon className="h-5 w-5" /> : <Film className="h-5 w-5" />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-white">{file?.name}</p>
                            {file && (
                              <p className="mt-0.5 text-xs text-slate-400">
                                {(file.size / (1024 * 1024)).toFixed(2)} MB · drop a file to replace
                              </p>
                            )}
                          </div>
                          <button
                            onClick={reset}
                            className="grid h-9 w-9 place-items-center rounded-md text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-400"
                            title="Remove file"
                            aria-label="Remove file"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {file && (
                      <button
                        onClick={analyze}
                        disabled={loading}
                        className={`${btnPrimary} w-full justify-center`}
                      >
                        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                        {loading ? "Analyzing (this can take a while)..." : "Analyze"}
                      </button>
                    )}
                  </div>
                )}

                {message && (
                  <div className="mt-4">
                    <Notice>{message}</Notice>
                  </div>
                )}
              </div>

              <SummaryPanel
                status={status}
                footnote={activeNames}
                rows={[
                  ["Source", sourceLabel],
                  ["Input", inputLabel],
                  ["Last run", source === "live" ? "--" : analysedAt || "--"],
                  ["Duration", seconds !== null && source !== "live" ? `${seconds.toFixed(1)} s` : "--"],
                  ["Result", resultLabel],
                ]}
              />
            </div>
          </aside>

          {/* ============================================================ */}
          {/* RIGHT: viewport + results                                     */}
          {/* ============================================================ */}
          <section className="flex flex-col gap-5 lg:col-span-7">
            <div className={`${glass} flex flex-1 flex-col overflow-hidden`}>
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1e2a47] px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-lg border border-blue-500/30 bg-blue-500/10 text-blue-400">
                    <SourceIcon className="h-4 w-4" />
                  </span>
                  <h2 className="text-2xl font-semibold text-white">{viewportTitle}</h2>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <StatusPill status={status} />
                </div>
              </div>

              {/* Live */}
              {source === "live" && (
                <div className="flex-1 bg-[#0b1425] p-5">
                  <div className={streamSkin}>
                    <MultiLiveStream
                      key={`${active.join(",")}-${camera?.id ?? "custom"}`}
                      modelIds={active}
                      url={camera ? withLogin(camera) : liveUrl}
                      cameraName={camera?.name}
                      onUrlChange={setLiveUrl}
                    />
                  </div>
                </div>
              )}

              {/* Image */}
              {source === "image" && (
                <Stage empty={!previewUrl}>
                  {previewUrl ? (
                    <div className="flex w-full items-center justify-center">
                      <OverlayImage src={previewUrl} boxes={imageBoxes} />
                    </div>
                  ) : (
                    <ViewportEmpty
                      icon={ImageIcon}
                      title="No image loaded"
                      text="Drop an image into the input studio to preview it here."
                    />
                  )}
                </Stage>
              )}

              {/* Video */}
              {source === "video" && (
                <Stage empty={!previewUrl}>
                  {previewUrl ? (
                    <div className="flex w-full items-center justify-center">
                      <OverlayVideo src={previewUrl} layers={videoLayers} />
                    </div>
                  ) : (
                    <ViewportEmpty
                      icon={Film}
                      title="No video loaded"
                      text="Drop a video into the input studio to preview it here."
                    />
                  )}
                </Stage>
              )}

              {/* Legend + footer */}
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-[#1e2a47] px-5 py-3.5 text-xs text-slate-400">
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                  {has("face") && (
                    <>
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full" style={{ background: COLORS.faceKnown }} />
                        Known face
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full" style={{ background: COLORS.faceUnknown }} />
                        Unknown face
                      </span>
                    </>
                  )}
                  {has("phone") && (
                    <>
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full" style={{ background: COLORS.phoneUse }} />
                        Phone in hand / at ear
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full" style={{ background: COLORS.phoneIdle }} />
                        Phone, not in hand
                      </span>
                    </>
                  )}
                </div>
                <span>
                  {analysedAt && source !== "live" ? `Last run ${analysedAt}` : "No analysis run yet"}
                </span>
              </div>
            </div>

            {/* Loading skeleton while an upload is being analysed */}
            {source !== "live" && loading && !hasResult && (
              <div className={`${glass} p-5`}>
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  {[0, 1, 2, 3].map((i) => (
                    <StatCard key={i} title="Analyzing" value="--" loading />
                  ))}
                </div>
              </div>
            )}

            {/* Empty results card */}
            {source !== "live" && !loading && !hasResult && (
              <div className={`${glass} p-5`}>
                <div className="rounded-xl border border-dashed border-[#243252]">
                  <EmptyState
                    icon={UserX}
                    title="No results yet"
                    text="Load a file and choose Analyze to see results here."
                  />
                </div>
              </div>
            )}

            {/* Results for uploads */}
            {source !== "live" && hasResult && (
              <div className={`${glass} space-y-5 p-5`}>
                {seconds !== null && (
                  <p className="text-sm text-slate-400">Finished in {seconds.toFixed(1)} s</p>
                )}

                {has("face") && !has("phone") && (faceImage || faceVideo) && (
                  <div>
                    <h2 className="mb-4 text-2xl font-semibold text-white">Face recognition</h2>

                    {faceImage &&
                      (faceImage.detections.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[#243252]">
                          <EmptyState icon={UserX} title="No faces were detected." />
                        </div>
                      ) : (
                        <ul className="space-y-4">
                          {faceImage.detections.map((d, i) => (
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
                                    {d.recognized ? (
                                      <UserCheck className="h-5 w-5" />
                                    ) : (
                                      <UserX className="h-5 w-5" />
                                    )}
                                  </span>
                                  <div>
                                    <p
                                      className={`text-xl font-medium ${
                                        d.recognized ? "text-emerald-400" : "text-amber-400"
                                      }`}
                                    >
                                      {d.name}
                                    </p>
                                    {d.employeeId && (
                                      <p className="mt-0.5 font-mono text-xs text-slate-400">{d.employeeId}</p>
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
                            </li>
                          ))}
                        </ul>
                      ))}

                    {faceVideo &&
                      (faceVideo.recognizedPeople.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[#243252]">
                          <EmptyState icon={UserX} title="No registered people were recognized." />
                        </div>
                      ) : (
                        <ul className="space-y-4">
                          {faceVideo.recognizedPeople.map((p) => (
                            <li
                              key={p.name}
                              className={`${innerCard} p-4 transition hover:border-blue-500/40 hover:bg-white/[0.04]`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-4">
                                <div className="flex items-center gap-3.5">
                                  <span className="grid h-11 w-11 place-items-center rounded-lg bg-emerald-500/10 text-emerald-400">
                                    <UserCheck className="h-5 w-5" />
                                  </span>
                                  <p className="text-xl font-medium text-emerald-400">{p.name}</p>
                                </div>
                                <Chip tone="emerald">{p.matchedFrames} frames matched</Chip>
                              </div>
                              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                                <Metric label="Best match" value={p.bestSimilarity} />
                                <div className="flex items-end justify-between gap-4 font-mono text-xs text-slate-400 sm:justify-end">
                                  <span>First seen {p.firstSeen.toFixed(1)} s</span>
                                  <span>Last seen {p.lastSeen.toFixed(1)} s</span>
                                </div>
                              </div>
                            </li>
                          ))}
                        </ul>
                      ))}
                  </div>
                )}

                {has("phone") && (phoneImage || phoneVideo) && (
                  <div>
                    <h2 className="mb-4 text-2xl font-semibold text-white">
                      {has("face") ? "Face + phone detection" : "Phone detection"}
                    </h2>

                    {phoneImage && (
                      <div className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
                        <StatCard title="Phones Detected" value={String(phoneImage.totalPhones)} icon={Smartphone} />
                        <StatCard title="Phones In Hand" value={String(phoneImage.phonesInHand ?? 0)} icon={Smartphone} />
                      </div>
                    )}

                    {phoneVideo && (
                      <div className="mb-4 grid grid-cols-2 gap-4 xl:grid-cols-4">
                        <StatCard
                          title="Frames With Phone In Hand"
                          value={`${phoneVideo.framesWithPhoneInHand ?? 0} of ${phoneVideo.framesAnalysed}`}
                        />
                        <StatCard
                          title="Phone In Hand Time"
                          value={`${(phoneVideo.phoneInHandSeconds ?? 0).toFixed(1)} s`}
                        />
                        <StatCard title="Phone Visible Time" value={`${phoneVideo.phoneSeconds.toFixed(1)} s`} />
                        <StatCard title="Max Phones In Frame" value={String(phoneVideo.maxPhonesInFrame)} />
                      </div>
                    )}

                    {imageMatch && (
                      <ResultTable rows={imageMatch.rows} fmt={() => analysedAt} fmtRange={() => "--"} />
                    )}

                    {videoMatch && (
                      <ResultTable rows={videoMatch.rows} fmt={(t) => `${t.toFixed(1)} s`} />
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </Workspace>
  );
}