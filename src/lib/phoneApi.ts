import type { VideoFrame } from "./faceApi";

export type PhoneBox = {
  x: number;
  y: number;
  width: number;
  height: number;
  confidence: number;
  status?: "NotInHand" | "InHand" | "InUse";
  personIndex?: number | null;
};

export type PhoneImageResponse = {
  message: string;
  totalPhones: number;
  phonesInHand?: number;
  detections: PhoneBox[];
  imageBase64: string;
};

export type PhoneVideoSnapshot = {
  fileName?: string;
  url?: string;
  timestamp: number;
  confidence: number;
  phoneCount: number;
  imageBase64: string;
};

export type PhoneVideoResponse = {
  message: string;
  framesAnalysed: number;
  framesWithPhone: number;
  framesWithPhoneInHand?: number;
  phoneSeconds: number;
  phoneInHandSeconds?: number;
  maxPhonesInFrame: number;
  firstSeen: number | null;
  lastSeen: number | null;
  frames: VideoFrame[];
  snapshot: PhoneVideoSnapshot | null;
};

export interface PhoneSnapshot {
  fileName: string;
  url: string;
  capturedAt: string;
  phoneCount: number;
  imageBase64: string;
}

export type PhoneStreamResponse = {
  totalPhones: number;
  phonesInHand: number;
  detections: PhoneBox[];
  snapshot?: PhoneSnapshot | null;
  frameBase64?: string | null;
};

async function readError(response: Response): Promise<string> {
  const body = await response.text();
  try {
    const json = JSON.parse(body);
    return json.error ?? json.message ?? body;
  } catch {
    return body || `Request failed (${response.status})`;
  }
}

async function postFile<T>(
  path: string,
  field: "image" | "video",
  file: File
): Promise<T> {
  const formData = new FormData();
  formData.append(field, file);

  const response = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL}/api/PhoneDetection/${path}`,
    { method: "POST", body: formData }
  );

  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export const detectPhonesInImage = (file: File) =>
  postFile<PhoneImageResponse>("detect", "image", file);

export const detectPhonesInVideo = (file: File) =>
  postFile<PhoneVideoResponse>("detect-video", "video", file);

// ---- Live stream ----

type SnapshotListener = (snapshot: PhoneSnapshot) => void;
const snapshotListeners = new Set<SnapshotListener>();

// Called by the UI to receive every new phone snapshot. Returns an unsubscribe function.
export function onPhoneSnapshot(listener: SnapshotListener): () => void {
  snapshotListeners.add(listener);
  return () => snapshotListeners.delete(listener);
}

export async function detectPhonesInStream(
  url: string,
  includeFrame = true
): Promise<PhoneStreamResponse> {
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL}/api/PhoneDetection/detect-stream`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, includeFrame }),
    }
  );

  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

// Old name, kept so any existing import keeps working
export const detectPhoneStream = detectPhonesInStream;