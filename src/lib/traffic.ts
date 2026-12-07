export type TrafficMode = "lane" | "speed" | "full";

export type TrafficSettings = {
  mode: TrafficMode;
  laneCalibration: string;
  speedCalibration: string;
  speedLimit: number;
  confidence: number;
  plateFormat: string;
  hideLaneColors: boolean;
  hideSpeedZone: boolean;
  hideOutsideLanes: boolean;
  hidePlates: boolean;
};

// What the server calls the module: CameraRecord.Modules must contain this for the traffic worker to start
export const TRAFFIC_BACKEND_ID = "traffic";

// Finds Traffic Management in the MODELS list whatever its id is ("traffic", "traffic-management", ...)
export function findTrafficId(models: readonly { id: string; name: string }[]): string {
  return models.find((m) => /traffic/i.test(m.id) || /traffic/i.test(m.name))?.id ?? TRAFFIC_BACKEND_ID;
}

export const DEFAULT_TRAFFIC: TrafficSettings = {
  mode: "lane",
  laneCalibration: "",
  speedCalibration: "",
  speedLimit: 60,
  confidence: 0.3,
  plateFormat: "auto",
  hideLaneColors: false,
  hideSpeedZone: false,
  hideOutsideLanes: false,
  hidePlates: false,
};

export const MODE_LABEL: Record<TrafficMode, string> = {
  lane: "Lane Detection + Plates",
  speed: "Speed Detection + Plates",
  full: "Full: Lane + Speed + Plates",
};

export const MODE_HELP: Record<TrafficMode, string> = {
  lane: "Detects road lanes and boundaries, tracks vehicles, identifies lane crossings, reads number plates, and logs lane violations.",
  speed: "Tracks vehicles through the calibrated speed zone, estimates their speed, reads number plates, and logs vehicles over the speed limit.",
  full: "Runs lane detection and speed estimation together, reads number plates, and logs both lane and speed violations.",
};

// The real choices are the OCR profiles from the server (GET api/TrafficCalibration/plate-profiles); "auto" is always there.
export const PLATE_FORMATS = ["auto"];

export const needsLane = (m: TrafficMode) => m === "lane" || m === "full";
export const needsSpeed = (m: TrafficMode) => m === "speed" || m === "full";

// Returns an error message, or "" when the settings are complete
export function validateTraffic(t: TrafficSettings): string {
  if (needsLane(t.mode) && !t.laneCalibration) return "Traffic Management: choose or upload a lane calibration file.";
  if (needsSpeed(t.mode) && !t.speedCalibration) return "Traffic Management: choose or upload a speed calibration file.";
  return "";
}