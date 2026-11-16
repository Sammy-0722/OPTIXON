
export interface Person {
  id: number;
  name: string;
  email: string;
  registeredAt: string;
  status: "Active" | "Inactive";
  imageUrl?: string;
}

export interface RecognitionResult {
  id: number;
  personName: string | null;
  confidence: number;
  status: "Recognized" | "Unknown";
  detectedAt: string;
}
