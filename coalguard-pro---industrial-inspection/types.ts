export enum DetectionStatus {
  IDLE = 'IDLE',
  ANALYZING = 'ANALYZING',
  CONTAMINANT_DETECTED = 'CONTAMINANT_DETECTED',
  CLEAN_COAL = 'CLEAN_COAL',
  STATIC_SCENE = 'STATIC_SCENE',
  ERROR = 'ERROR',
  COOLDOWN = 'COOLDOWN'
}

export interface AnalysisResult {
  status: DetectionStatus;
  message: string;
  timestamp: number;
  description?: string;
  confidence?: number; // 0 to 100
}

export interface WebcamRef {
  getScreenshot: () => string | null;
}