"use client";

import { useEffect, useRef } from "react";
import { VideoFrame } from "../lib/faceApi";

type Props = {
  src: string;
  frames?: VideoFrame[];
};

// How long a sampled frame's boxes stay on screen. The backend samples every
// 0.5 s, so a little over that keeps boxes visible until the next sample.
const HOLD_SECONDS = 0.75;
const NO_FRAMES: VideoFrame[] = [];

export default function OverlayPlayer({ src, frames = NO_FRAMES }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;

    const draw = () => {
      // Match the canvas to the size the video is shown at.
      const w = video.clientWidth;
      const h = video.clientHeight;
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      ctx.clearRect(0, 0, w, h);

      if (!video.videoWidth || frames.length === 0) return;

      // Latest sampled frame at or before the current playback time.
      const t = video.currentTime;
      let current: VideoFrame | undefined;
      for (const f of frames) {
        if (f.timestamp <= t) current = f;
        else break;
      }
      if (!current || t - current.timestamp > HOLD_SECONDS) return;

      // Backend boxes are in original video pixels. object-contain can
      // letterbox the video inside its box, so scale uniformly and offset.
      const scale = Math.min(w / video.videoWidth, h / video.videoHeight);
      const offX = (w - video.videoWidth * scale) / 2;
      const offY = (h - video.videoHeight * scale) / 2;

      ctx.lineWidth = 2;
      ctx.font = "12px sans-serif";

      for (const d of current.detections) {
        const x = d.x * scale + offX;
        const y = d.y * scale + offY;
        const color = d.recognized ? "#34d399" : "#fbbf24";
        const label = d.recognized
          ? `${d.name} ${Math.round((d.similarity ?? 0) * 100)}%`
          : "Unknown";

        ctx.strokeStyle = color;
        ctx.strokeRect(x, y, d.width * scale, d.height * scale);

        const labelWidth = ctx.measureText(label).width + 8;
        const labelY = Math.max(0, y - 18);
        ctx.fillStyle = color;
        ctx.fillRect(x, labelY, labelWidth, 18);
        ctx.fillStyle = "#000";
        ctx.fillText(label, x + 4, labelY + 13);
      }
    };

    const loop = () => {
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => cancelAnimationFrame(raf);
  }, [frames]);

  return (
    <div className="relative inline-block max-w-full">
      <video
        ref={videoRef}
        src={src}
        controls
        className="block h-[480px] w-auto max-w-full rounded-lg bg-black object-contain"
      />
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute left-0 top-0 h-full w-full"
      />
    </div>
  );
}