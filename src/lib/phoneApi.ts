import type { VideoFrame } from "./faceApi";

export type PhoneBox = {
  x: number;
  y: number;
  width: number;
  height: number;
  confidence: number;
};

export type PhoneImageResponse = {
  message: string;
  totalPhones: number;
  detections: PhoneBox[];
  imageBase64: string;
};

export type PhoneVideoResponse = {
  message: string;
  framesAnalysed: number;
  framesWithPhone: number;
  phoneSeconds: number;
  maxPhonesInFrame: number;
  firstSeen: number | null;
  lastSeen: number | null;
  frames: VideoFrame[];
  snapshot: {
    timestamp: number;
    confidence: number;
    phoneCount: number;
    imageBase64: string;
  } | null;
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