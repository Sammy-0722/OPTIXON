"use client";

import { useEffect, useState } from "react";
import type { ModelId } from "./models";
import {TrafficSettings} from "./traffic";

export type Camera = {
  traffic?: TrafficSettings;
  id: string;
  name: string;
  location: string;
  url: string;
  username: string;
  password: string;
  modules: ModelId[];
  status: "unknown" | "online" | "offline";
  width?: number;
  height?: number;
  checkedAt?: string;
  error?: string;
};

// The Cameras page saves here; the model pages only read from it
export const CAMERAS_KEY = "optixon.cameras";

// RTSP logins go inside the link: rtsp://user:pass@host/path
export function withLogin(c: Pick<Camera, "url" | "username" | "password">) {
  const url = c.url.trim();
  if (!c.username || !/^rtsp:\/\//i.test(url) || url.includes("@")) return url;
  return url.replace(
    /^rtsp:\/\//i,
    `rtsp://${encodeURIComponent(c.username)}:${encodeURIComponent(c.password)}@`
  );
}

// Read-only list of configured cameras. Updates when another tab changes them.
export function useCameras(): Camera[] {
  const [cameras, setCameras] = useState<Camera[]>([]);

  useEffect(() => {
    const read = () => {
      try {
        const raw = localStorage.getItem(CAMERAS_KEY);
        setCameras(raw ? JSON.parse(raw) : []);
      } catch {
        setCameras([]);
      }
    };

    read();
    const onStorage = (e: StorageEvent) => {
      if (e.key === CAMERAS_KEY) read();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return cameras;
}