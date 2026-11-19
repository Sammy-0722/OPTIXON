"use client";

import { useEffect, useRef } from "react";

export type OverlayBox = {
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  color: string;
};

export type OverlayFrame = { timestamp: number; boxes: OverlayBox[] };

function paint(
  canvas: HTMLCanvasElement,
  media: HTMLImageElement | HTMLVideoElement,
  boxes: OverlayBox[]
) {
  const naturalWidth =
    media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth;
  const naturalHeight =
    media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight;
  const width = media.clientWidth;
  const height = media.clientHeight;

  // Resizing a canvas clears it, so only do it when the size really changed
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, width, height);
  if (!naturalWidth || !naturalHeight) return;

  const sx = width / naturalWidth;
  const sy = height / naturalHeight;

  ctx.lineWidth = 2;
  ctx.font = "12px sans-serif";
  ctx.textBaseline = "top";

  for (const b of boxes) {
    const x = b.x * sx;
    const y = b.y * sy;

    ctx.strokeStyle = b.color;
    ctx.strokeRect(x, y, b.width * sx, b.height * sy);

    const labelWidth = ctx.measureText(b.label).width + 8;
    const labelY = Math.max(0, y - 16);
    ctx.fillStyle = b.color;
    ctx.fillRect(x, labelY, labelWidth, 16);
    ctx.fillStyle = "#0b1425";
    ctx.fillText(b.label, x + 4, labelY + 2);
  }
}

export function OverlayImage({ src, boxes }: { src: string; boxes: OverlayBox[] }) {
  const imageRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const redraw = () => {
    if (imageRef.current && canvasRef.current)
      paint(canvasRef.current, imageRef.current, boxes);
  };

  useEffect(() => {
    redraw();
    window.addEventListener("resize", redraw);
    return () => window.removeEventListener("resize", redraw);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boxes, src]);

  return (
    <div className="relative inline-block">
      <img
        ref={imageRef}
        src={src}
        alt="Analysed image"
        onLoad={redraw}
        className="block max-h-[480px] max-w-full rounded-lg"
      />
      <canvas ref={canvasRef} className="pointer-events-none absolute left-0 top-0" />
    </div>
  );
}

// Each layer is one service (faces, phones...). For every layer the most recent
// sampled frame is drawn, as long as it is less than 0.75 s old.
export function OverlayVideo({
  src,
  layers,
}: {
  src: string;
  layers: OverlayFrame[][];
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const layersRef = useRef(layers);

  useEffect(() => {
    layersRef.current = layers;
  }, [layers]);

  useEffect(() => {
    let raf = 0;

    const tick = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (video && canvas) {
        const t = video.currentTime;
        const boxes: OverlayBox[] = [];

        for (const layer of layersRef.current) {
          let current: OverlayFrame | null = null;
          for (const frame of layer) {
            if (frame.timestamp <= t + 0.05) current = frame;
            else break;
          }
          if (current && t - current.timestamp <= 0.75) boxes.push(...current.boxes);
        }

        paint(canvas, video, boxes);
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="relative inline-block">
      <video
        ref={videoRef}
        src={src}
        controls
        className="block max-h-[480px] max-w-full rounded-lg"
      />
      <canvas ref={canvasRef} className="pointer-events-none absolute left-0 top-0" />
    </div>
  );
}