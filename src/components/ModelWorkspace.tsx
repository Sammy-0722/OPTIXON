"use client";

import { useState } from "react";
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

type Source = "live" | "image" | "video";

const SOURCES: { id: Source; label: string }[] = [
  { id: "live", label: "▣ Live Camera" },
  { id: "image", label: "↑ Upload Image" },
  { id: "video", label: "▷ Upload Video" },
];

function Stat({ title, value }: { title: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-[#101b2e] p-4">
      <p className="text-[15px] uppercase text-slate-400">{title}</p>
      <h3 className="mt-2 text-xl font-bold text-white">{value}</h3>
    </div>
  );
}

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

  const [faceImage, setFaceImage] = useState<RecognizeResponse | null>(null);
  const [phoneImage, setPhoneImage] = useState<PhoneImageResponse | null>(null);
  const [faceVideo, setFaceVideo] = useState<VideoResponse | null>(null);
  const [phoneVideo, setPhoneVideo] = useState<PhoneVideoResponse | null>(null);
  const [cameraId, setCameraId] = useState("");
const allCameras = useCameras();
const camera = allCameras.find((c) => c.id === cameraId && c.modules.includes(primary)) ?? null;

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

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;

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

  const tabClass = (active: boolean) =>
    `rounded-md px-3 py-2 text-xl font-medium transition ${
      active
        ? "bg-[#253b5b] text-blue-400"
        : "text-slate-400 hover:bg-[#1b2940] hover:text-white"
    }`;

  const hasResult = faceImage || phoneImage || faceVideo || phoneVideo;

  return (
    <div className="min-h-screen bg-[#0b1425] p-4 text-white sm:p-6 lg:p-8">
      <div className="mb-6 border-b border-slate-800 pb-5">
        <h1 className="text-xl font-bold sm:text-4xl">{title}</h1>
        <p className="mt-1 text-x text-slate-400">{subtitle}</p>
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#111c30] p-4 sm:p-5">
        {/* Source tabs */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex gap-2 text-x">
            {SOURCES.map((s) => (
              <button
                key={s.id}
                onClick={() => switchSource(s.id)}
                className={tabClass(source === s.id)}
                suppressHydrationWarning
              >
                {s.label}
              </button>
            ))}
          </div>

          {/* Models running on this source */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xl text-slate-500">Models:</span>
            {MODELS.filter((m) => m.id === primary || others.some((o) => o.id === m.id)).map(
              (m) => {
                const locked = m.id === primary;
                const on = has(m.id);
                return (
                  <button
                    key={m.id}
                    disabled={locked}
                    onClick={() => toggleExtra(m.id)}
                    title={locked ? "This is the page's own model" : m.description}
                    className={`rounded-full border px-3 py-1.5 text-x transition ${
                      on
                        ? "border-blue-500/60 bg-blue-500/10 text-blue-300"
                        : "border-slate-700 text-slate-400 hover:text-white"
                    } ${locked ? "cursor-default" : ""}`}
                  >
                    {on ? "✓ " : "+ "}
                    {m.name}
                  </button>
                );
              }
            )}
          </div>
        </div>

       {source === "live" && (
  <>
    <CameraPicker
      model={primary}
      selectedId={camera?.id ?? ""}
      onSelect={(c) => {
        setCameraId(c?.id ?? "");
        // run every module that this camera has switched on
        setExtras(c ? c.modules.filter((m) => m !== primary) : []);
      }}
    />
    <MultiLiveStream
      key={`${active.join(",")}-${camera?.id ?? "custom"}`}
      modelIds={active}
      url={camera ? withLogin(camera) : liveUrl}
      cameraName={camera?.name}
      onUrlChange={setLiveUrl}
    />
  </>
)}

        {/* Image / video upload */}
        {source !== "live" && (
          <>
            <div className="rounded-lg border border-dashed border-cyan-500/50 bg-[#101b2e] p-5 sm:p-8">
              {!previewUrl ? (
                <label className="flex min-h-[220px] cursor-pointer flex-col items-center justify-center text-center">
                  <h3 className="text-2xl font-semibold">
                    {source === "image" ? "Upload an image" : "Upload a video"}
                  </h3>
                  <p className="mt-2 text-x text-slate-500">
                    {source === "image" ? "Maximum size: 10 MB" : "Maximum size: 100 MB"}
                  </p>
                  <input
                    type="file"
                    accept={source === "image" ? "image/*" : "video/*"}
                    onChange={handleFile}
                    className="hidden"
                  />
                  <span className="mt-5 rounded-md bg-blue-600 px-5 py-2.5 text-x font-semibold">
                    Browse Files
                  </span>
                </label>
              ) : (
                <div className="flex flex-col items-center">
                  {source === "image" ? (
                    <OverlayImage src={previewUrl} boxes={imageBoxes} />
                  ) : (
                    <OverlayVideo src={previewUrl} layers={videoLayers} />
                  )}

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
                      className="ml-3 text-slate-400 hover:text-red-400 font-[20px]"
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
                  className="rounded-md bg-blue-600 px-5 py-3 text-x font-semibold hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading ? "Analyzing (this can take a while)..." : "Analyze"}
                </button>
              </div>
            )}
          </>
        )}

        {/* Legend */}
        <div className="mt-5 flex flex-wrap gap-4 text-x text-slate-400">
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

        {/* Results for uploads */}
        {source !== "live" && hasResult && (
          <div className="mt-8 space-y-6">
            {seconds !== null && (
              <p className="text-xl text-slate-500">Finished in {seconds.toFixed(1)} s</p>
            )}

            {has("face") && !has("phone") && (faceImage || faceVideo) && (
              <div>
                <h2 className="mb-3 font-semibold">Face Recognition</h2>

                {faceImage && (
                  <div className="overflow-x-auto rounded-lg border border-slate-800">
                    <table className="w-full min-w-[500px] text-left text-x">
                      <thead className="bg-[#172338] text-slate-400">
                        <tr>
                          <th className="p-4 text-[18px]">Person</th>
                          <th className="p-4 text-[18px]">Match</th>
                          <th className="p-4 text-[18px]">Detection</th>
                        </tr>
                      </thead>
                      <tbody>
                        {faceImage.detections.length === 0 ? (
                          <tr>
                            <td colSpan={3} className="p-6 text-center text-slate-500">
                              No faces were detected.
                            </td>
                          </tr>
                        ) : (
                          faceImage.detections.map((d, i) => (
                            <tr key={i} className="border-t border-slate-800">
                              <td className="p-4">
                                <span className={d.recognized ? "text-emerald-400" : "text-amber-400"}>
                                  {d.name}
                                </span>
                                {d.employeeId && (
                                  <span className="block font-mono text-[10px] text-slate-500">
                                    {d.employeeId}
                                  </span>
                                )}
                              </td>
                              <td className="p-4">
                                {d.similarity !== null ? `${Math.round(d.similarity * 100)}%` : "--"}
                              </td>
                              <td className="p-4 text-slate-400">
                                {Math.round(d.detectionConfidence * 100)}%
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {faceVideo && (
                  <div className="overflow-x-auto rounded-lg border border-slate-800">
                    <table className="w-full min-w-[500px] text-left text-xs">
                      <thead className="bg-[#172338] text-slate-400">
                        <tr>
                          <th className="p-4 text-[17px]">Person</th>
                          <th className="p-4">First Seen</th>
                          <th className="p-4">Last Seen</th>
                          <th className="p-4">Best Match</th>
                        </tr>
                      </thead>
                      <tbody>
                        {faceVideo.recognizedPeople.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="p-6 text-center text-slate-500">
                              No registered people were recognized.
                            </td>
                          </tr>
                        ) : (
                          faceVideo.recognizedPeople.map((p) => (
                            <tr key={p.name} className="border-t border-slate-800">
                              <td className="p-4 text-emerald-400">{p.name}</td>
                              <td className="p-4 text-slate-400">{p.firstSeen.toFixed(1)} s</td>
                              <td className="p-4 text-slate-400">{p.lastSeen.toFixed(1)} s</td>
                              <td className="p-4">
                                {p.bestSimilarity !== null
                                  ? `${Math.round(p.bestSimilarity * 100)}%`
                                  : "--"}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {has("phone") && (phoneImage || phoneVideo) && (
  <div>
    <h2 className="mb-3 font-semibold text-[25px]">
      {has("face") ? "Face + Phone Detection" : "Phone Detection"}
    </h2>

    {phoneImage && (
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 ">
        <Stat title="Phones Detected" value={String(phoneImage.totalPhones)} />
        <Stat title="Phones In Hand" value={String(phoneImage.phonesInHand ?? 0)} />
      </div>
    )}

    {phoneVideo && (
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          title="Frames With Phone In Hand"
          value={`${phoneVideo.framesWithPhoneInHand ?? 0} of ${phoneVideo.framesAnalysed}`}
        />
        <Stat
          title="Phone In Hand Time"
          value={`${(phoneVideo.phoneInHandSeconds ?? 0).toFixed(1)} s`}
        />
        <Stat title="Phone Visible Time" value={`${phoneVideo.phoneSeconds.toFixed(1)} s`} />
        <Stat title="Max Phones In Frame" value={String(phoneVideo.maxPhonesInFrame)} />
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
      </div>
    </div>
  );
}