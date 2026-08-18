import type { Cage, Operation, LabelCandidate, CageRecognition, LabelStatus } from '../types';
import { isCageMathFeasible, generatePlausibleDigitVariants } from './mathFeasibility';
import type { OperatorCandidate } from './operatorClassifier';

export interface CandidateGenerationInput {
  cage: Cage;
  gridSize: number;
  rawText: string;
  rawDigits: string;
  detectedOperatorCandidates: OperatorCandidate[];
  roiDataUrl?: string;
}

/**
 * Generates, ranks, and filters candidate (operation, target) interpretations for a cage label.
 * Mathematically eliminates impossible OCR errors (e.g. ×1120 -> ×120, ÷2592 -> ×2592).
 */
export function generateAndRankCageCandidates(input: CandidateGenerationInput): CageRecognition {
  const { cage, gridSize, rawText, rawDigits, detectedOperatorCandidates, roiDataUrl } = input;
  const numCells = cage.cells.length;

  // Single cell cage: always operation 'none', target in 1..gridSize
  if (numCells === 1) {
    const digitVariants = generatePlausibleDigitVariants(rawDigits);
    const validDigits = digitVariants.filter(d => d >= 1 && d <= gridSize);

    const candidates: LabelCandidate[] = validDigits.map((d, idx) => ({
      target: d,
      operation: 'none',
      score: idx === 0 ? 98 : 70,
      reason: `Single-cell value ${d}`,
      source: 'ocr'
    }));

    if (candidates.length > 0) {
      return {
        rawText,
        targetCandidates: candidates.map(c => c.target),
        operatorCandidates: [{ operation: 'none', confidence: 100 }],
        candidates,
        confidence: candidates[0].score,
        status: candidates.length === 1 ? 'CONFIRMED' : 'LIKELY',
        source: 'ocr',
        roiDataUrl
      };
    } else {
      return {
        rawText,
        targetCandidates: [],
        operatorCandidates: [{ operation: 'none', confidence: 100 }],
        candidates: [],
        confidence: 0,
        status: 'MISSING',
        source: 'ocr',
        roiDataUrl
      };
    }
  }

  // Multi-cell cage:
  // 1. Generate digit variants
  const digitVariants = generatePlausibleDigitVariants(rawDigits);
  if (digitVariants.length === 0 && rawDigits.length > 0) {
    const num = parseInt(rawDigits.replace(/[^\d]/g, ''), 10);
    if (!isNaN(num) && num > 0) digitVariants.push(num);
  }

  // 2. Generate operator variants
  const opCandidatesMap = new Map<Operation, number>();
  for (const opCand of detectedOperatorCandidates) {
    opCandidatesMap.set(opCand.operation, opCand.confidence);
  }

  // Ensure standard operators are considered if cage size matches
  if (!opCandidatesMap.has('*')) opCandidatesMap.set('*', numCells > 2 ? 65 : 40);
  if (!opCandidatesMap.has('+')) opCandidatesMap.set('+', numCells > 2 ? 60 : 40);
  if (numCells === 2) {
    if (!opCandidatesMap.has('-')) opCandidatesMap.set('-', 45);
    if (!opCandidatesMap.has('/')) opCandidatesMap.set('/', 45);
  }

  // 3. Generate combinatorial pairs and test KenKen mathematical feasibility
  const candidateList: LabelCandidate[] = [];

  for (const [op, opConf] of opCandidatesMap.entries()) {
    // If cage > 2 cells, division and subtraction are structurally invalid in standard KenKen
    if (numCells > 2 && (op === '-' || op === '/')) continue;

    for (const target of digitVariants) {
      const mathCheck = isCageMathFeasible(target, op, cage.cells, gridSize);

      if (mathCheck.feasible) {
        // Combined score: Operator confidence (40%) + Math feasibility score (40%) + Digit precision (20%)
        const exactMatchBonus = (rawDigits === `${target}`) ? 15 : 0;
        const combinedScore = Math.min(100, Math.round(
          (opConf * 0.40) + (mathCheck.score * 0.40) + exactMatchBonus + 10
        ));

        candidateList.push({
          target,
          operation: op,
          score: combinedScore,
          reason: mathCheck.reason || 'Mathematically feasible',
          source: (rawDigits === `${target}`) ? 'ocr' : 'math_resolved'
        });
      }
    }
  }

  // Deduplicate and sort by score descending
  const uniqueMap = new Map<string, LabelCandidate>();
  for (const c of candidateList) {
    const key = `${c.operation}:${c.target}`;
    if (!uniqueMap.has(key) || uniqueMap.get(key)!.score < c.score) {
      uniqueMap.set(key, c);
    }
  }

  const sortedCandidates = Array.from(uniqueMap.values()).sort((a, b) => b.score - a.score);

  // Determine status
  let status: LabelStatus = 'UNCERTAIN';
  let topConfidence = 0;

  if (sortedCandidates.length === 0) {
    status = 'MISSING';
    topConfidence = 0;
  } else if (sortedCandidates.length === 1 && sortedCandidates[0].score >= 80) {
    status = 'CONFIRMED';
    topConfidence = sortedCandidates[0].score;
  } else if (sortedCandidates[0].score >= 85 && (sortedCandidates.length === 1 || sortedCandidates[0].score - sortedCandidates[1].score >= 20)) {
    status = 'CONFIRMED';
    topConfidence = sortedCandidates[0].score;
  } else if (sortedCandidates[0].score >= 65) {
    status = 'LIKELY';
    topConfidence = sortedCandidates[0].score;
  } else {
    status = 'UNCERTAIN';
    topConfidence = sortedCandidates[0].score;
  }

  return {
    rawText,
    targetCandidates: sortedCandidates.map(c => c.target),
    operatorCandidates: detectedOperatorCandidates,
    candidates: sortedCandidates,
    confidence: topConfidence,
    status,
    source: sortedCandidates[0]?.source as any || 'ocr',
    roiDataUrl
  };
}
