export type Operation = '+' | '-' | '*' | '/' | 'none';

export interface Cell {
  r: number;
  c: number;
}

export type LabelStatus = 
  | 'CONFIRMED' 
  | 'LIKELY' 
  | 'UNCERTAIN' 
  | 'MISSING' 
  | 'INVALID' 
  | 'MANUALLY_CORRECTED';

export interface LabelCandidate {
  target: number;
  operation: Operation;
  score: number; // 0 to 100
  reason?: string;
  source?: string;
}

export interface CageRecognition {
  rawText: string;
  targetCandidates: number[];
  operatorCandidates: { operation: Operation; confidence: number }[];
  candidates: LabelCandidate[];
  confidence: number;
  status: LabelStatus;
  source: 'ocr' | 'math_resolved' | 'manual';
  roiDataUrl?: string;
  originalCropDataUrl?: string;
  operatorRoiDataUrl?: string;
  numberRoiDataUrl?: string;
}

export interface Cage {
  id: number;
  target: number | null;
  operation: Operation;
  cells: Cell[];
  recognition?: CageRecognition;
  manuallyEdited?: boolean;
  locked?: boolean;
}

export interface RecognitionConfidence {
  grid: number;
  cages: number;
  operators: number;
  numbers: number;
  labels: number;
  overall: number;
}

export interface Puzzle {
  size: number;
  cages: Cage[];
  confidence?: RecognitionConfidence;
}

export interface SolverStep {
  type: 'assumption' | 'deduction' | 'backtrack' | 'solution';
  message: string;
  grid: (number | null)[][];
  cell?: Cell;
  values?: number[];
}

export type SolverStatus = 'solved' | 'multiple_solutions' | 'no_solution' | 'incomplete' | 'invalid' | 'error';

export interface SolverDiagnostic {
  conflictingCageId?: number;
  conflictingCage?: Cage;
  reason: string;
  suggestedAction?: string;
  testedCombinations?: number;
}

export interface SolverResult {
  status: SolverStatus;
  solutions: number[][][];
  steps: SolverStep[];
  diagnostic?: SolverDiagnostic;
  error?: string;
}
