
export type VideoSnapshot = {
  timestamp: number;
  confidence: number;
  faceCount?: number;
  recognizedCount?: number;
  imageBase64: string;
};





export type Detection = {
  name: string;
  recognized: boolean;
    employeeId?: string | null; 
  similarity: number | null;
  detectionConfidence: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type RecognizeResponse = {
  message: string;
  totalFaces: number;
  detections: Detection[];
  imageBase64: string;
};

export type VideoPerson = {
  name: string;
  firstSeen: number;
  lastSeen: number;
  matchedFrames: number;
  bestSimilarity: number | null;
};

export type VideoFrame = {
  timestamp: number;
  detections: {
    name: string;
    recognized: boolean;
    similarity: number | null;
    confidence: number;
    x: number;
    y: number;
    width: number;
    height: number;
  }[];
};

// export type VideoSnapshot = {
//   timestamp: number;
//   confidence: number;
//   imageBase64: string;
// };

export type VideoResponse = {
  message: string;
  totalRecognizedPeople: number;
  recognizedPeople: VideoPerson[];
  frames: VideoFrame[];
  snapshot: VideoSnapshot | null;
};

// Turns an error response into readable text. The backend sends either a
// plain string or { message, error }.
async function readError(response: Response): Promise<string> {
  const body = await response.text();
  try {
    const json = JSON.parse(body);
    return json.error ?? json.message ?? body;
  } catch {
    return body || `Request failed (${response.status})`;
  }
}

// Sends one file to the API. `field` must match the C# parameter name.
async function postFile<T>(
  path: string,
  field: "image" | "video",
  file: File
): Promise<T> {
  const formData = new FormData();
  formData.append(field, file);

  const response = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL}/api/FaceRecognition/${path}`,
    { method: "POST", body: formData } // no Content-Type header
  );

  if (!response.ok) throw new Error(await readError(response));

  return response.json();
}

export const recognizeImage = (file: File) =>
  postFile<RecognizeResponse>("recognize", "image", file);

export const recognizeVideo = (file: File) =>
  postFile<VideoResponse>("recognize-video", "video", file);



// Field names match RegisterFaceRequest: Name and Images (repeated per file).
export type RegisterResponse = {
  message: string;
  name: string;
  totalImages: number;
  totalEmbeddingsSaved: number;
};

export type Person = {
  id: number;
  employeeId: string;
  name: string;
  embeddingCount: number;
};

const BASE = process.env.NEXT_PUBLIC_API_URL;

// Field names match RegisterFaceRequest: EmployeeId, Name, Images (repeated per file).
export async function registerPerson(
  employeeId: string,
  name: string,
  files: File[]
): Promise<RegisterResponse> {
  const formData = new FormData();
  formData.append("EmployeeId", employeeId);
  formData.append("Name", name);
  files.forEach((file) => formData.append("Images", file));

  const response = await fetch(`${BASE}/api/FaceRecognition/register`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function getPeople(): Promise<Person[]> {
  const response = await fetch(`${BASE}/api/FaceRecognition/people`);
  if (!response.ok) throw new Error(await readError(response));
  return response.json();
}

export async function addPersonImage(
  employeeId: string,
  name: string,
  file: File
): Promise<void> {
  const formData = new FormData();
  formData.append("name", name);
  formData.append("image", file);

  const response = await fetch(
    `${BASE}/api/FaceRecognition/people/${encodeURIComponent(employeeId)}/images`,
    { method: "POST", body: formData }
  );
  if (!response.ok) throw new Error(await readError(response));
}

export async function deletePerson(employeeId: string): Promise<void> {
  const response = await fetch(
    `${BASE}/api/FaceRecognition/people/${encodeURIComponent(employeeId)}`,
    { method: "DELETE" }
  );
  if (!response.ok) throw new Error(await readError(response));
}
export const recognizeStream = async (url: string): Promise<RecognizeResponse> => {
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL}/api/FaceRecognition/recognize-stream`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    }
  );

  if (!response.ok) throw new Error(await readError(response));
  return response.json();
};
export const recognizeUrl = async (url: string): Promise<RecognizeResponse> => {
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL}/api/FaceRecognition/recognize-url`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    }
  );

  if (!response.ok) throw new Error(await readError(response));
  return response.json();
};
export type HourlyCount={
  hour :string;
  recognized:number;
  unknown:number;
};
export type RecentSighting={
  id:number;
  employeeId:string;
  name:string;
  source:string;
  similarity:number;
  seenAt:string;
};
export type DashboardSummary={
  registeredPeople:number;
  newPeopleThisWeek:number;
  recognized24h:number;
  unknown24h:number;
  uniquePeople24h:number;
  averageSimilarity:number;
  hourly:HourlyCount[];
  recent:RecentSighting[];
};
export async function getDashboardSummary():Promise<DashboardSummary>{
const response =await fetch(
  `${process.env.NEXT_PUBLIC_API_URL}/api/Dashboard/summary`,{cache:"no-store"}
);
if(!response.ok) throw new Error(await readError(response));
return response.json();
}
export const sightingImageUrl = (id:number)=>`${process.env.NEXT_PUBLIC_API_URL}/api/FaceRecognition/sightings/${id}/image`;