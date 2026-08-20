import type { Worker } from 'tesseract.js';
import type { Cage, LabelCandidate, CageRecognition, LabelStatus } from '../types';
import { preprocessLabelCrop } from './labelPreprocessor';
import { detectOperatorShape } from './operatorClassifier';
import { recognizeDigitsEnsemble } from './digitRecognizer';
import { isCageMathFeasible, generatePlausibleDigitVariants } from './mathFeasibility';

/**
 * Executes the complete high-accuracy multi-crop, multi-variant label recognition ensemble for a cage.
 */
export async function recognizeCageLabelEnsemble(
  worker: Worker,
  cage: Cage,
  puzzleColorMat: any,
  cellW: number,
  cellH: number,
  gridSize: number
): Promise<CageRecognition> {
  const numCells = cage.cells.length;

  // 1. Locate the top-left cell of the cage
  const topleft = cage.cells.reduce((prev, curr) => {
    if (curr.r !== prev.r) return curr.r < prev.r ? curr : prev;
    return curr.c < prev.c ? curr : prev;
  }, cage.cells[0]);

  // 2. Multi-crop preprocessing (Standard 75% width & Wide 88% width)
  const cropPrimary = preprocessLabelCrop(puzzleColorMat, topleft.r, topleft.c, cellW, cellH, 0.75, 0.42);

  if (!cropPrimary.hasContent) {
    // Clean up Mats
    cropPrimary.cleanGrayMat.delete();
    cropPrimary.variants.forEach(v => v.binaryMat.delete());

    return {
      rawText: '',
      targetCandidates: [],
      operatorCandidates: [{ operation: 'none', confidence: 100 }],
      candidates: [],
      confidence: 0,
      status: 'MISSING',
      source: 'ocr',
      originalCropDataUrl: cropPrimary.originalCropDataUrl
    };
  }

  // 3. Operator Shape Detection on Primary Binary Variant
  const primaryBinary = cropPrimary.variants[0].binaryMat;
  const opResult = detectOperatorShape(primaryBinary, numCells);

  // 4. Digit Recognition Ensemble on Number ROI
  const isSingle = numCells === 1;
  const digitResult = await recognizeDigitsEnsemble(
    worker, 
    cropPrimary.variants, 
    opResult.bbox, 
    isSingle, 
    opResult.isPostfix
  );

  // 5. Candidate Generation & Mathematical Filtering
  const rawDigitsList = digitResult.candidates.map(c => c.digits);
  if (digitResult.bestDigits && !rawDigitsList.includes(digitResult.bestDigits)) {
    rawDigitsList.unshift(digitResult.bestDigits);
  }

  const allDigitVariants = new Set<number>();
  for (const dStr of rawDigitsList) {
    const variants = generatePlausibleDigitVariants(dStr);
    variants.forEach(v => allDigitVariants.add(v));
  }

  const candidateList: LabelCandidate[] = [];

  if (isSingle) {
    // Single cell cage: operation is always 'none', target in 1..gridSize
    for (const target of allDigitVariants) {
      if (target >= 1 && target <= gridSize) {
        candidateList.push({
          target,
          operation: 'none',
          score: 96,
          reason: `Single-cell value ${target}`,
          source: 'ocr'
        });
      }
    }
    // If no digit detected from Tesseract, check all values 1..gridSize with low score
    if (candidateList.length === 0) {
      for (let v = 1; v <= gridSize; v++) {
        candidateList.push({
          target: v,
          operation: 'none',
          score: 30,
          reason: `Plausible single-cell option`,
          source: 'math_resolved'
        });
      }
    }
  } else {
    // Multi-cell cage: Combine operator candidates with digit candidates
    for (const opCand of opResult.candidates) {
      // Disqualify division / subtraction for cages > 2 cells
      if (numCells > 2 && (opCand.operation === '-' || opCand.operation === '/')) continue;

      for (const target of allDigitVariants) {
        const mathCheck = isCageMathFeasible(target, opCand.operation, cage.cells, gridSize);

        if (mathCheck.feasible) {
          const ocrConf = digitResult.confidence || 50;
          const opConf = opCand.confidence || 50;
          const mathConf = mathCheck.score || 50;

          // Multi-factor formula: OCR (30%) + Operator (25%) + Math (25%) + Exact Match Bonus (20%)
          const exactBonus = (digitResult.bestDigits === `${target}`) ? 20 : 5;
          const totalScore = Math.min(100, Math.round(
            (ocrConf * 0.30) + (opConf * 0.25) + (mathConf * 0.25) + exactBonus
          ));

          candidateList.push({
            target,
            operation: opCand.operation,
            score: totalScore,
            reason: mathCheck.reason || 'Mathematically verified',
            source: (digitResult.bestDigits === `${target}`) ? 'ocr' : 'math_resolved'
          });
        }
      }
    }
  }

  // Deduplicate and rank candidates
  const uniqueCands = new Map<string, LabelCandidate>();
  for (const c of candidateList) {
    const key = `${c.operation}:${c.target}`;
    if (!uniqueCands.has(key) || uniqueCands.get(key)!.score < c.score) {
      uniqueCands.set(key, c);
    }
  }

  const sortedCandidates = Array.from(uniqueCands.values()).sort((a, b) => b.score - a.score);

  // Status classification
  let status: LabelStatus = 'UNCERTAIN';
  let finalConfidence = 0;

  if (sortedCandidates.length === 0) {
    status = 'MISSING';
    finalConfidence = 0;
  } else if (sortedCandidates[0].score >= 85 && (sortedCandidates.length === 1 || sortedCandidates[0].score - (sortedCandidates[1]?.score || 0) >= 15)) {
    status = 'CONFIRMED';
    finalConfidence = sortedCandidates[0].score;
  } else if (sortedCandidates[0].score >= 70) {
    status = 'LIKELY';
    finalConfidence = sortedCandidates[0].score;
  } else {
    status = 'UNCERTAIN';
    finalConfidence = sortedCandidates[0].score;
  }

  // Clean up OpenCV Mats
  cropPrimary.cleanGrayMat.delete();
  cropPrimary.variants.forEach(v => v.binaryMat.delete());

  return {
    rawText: `${opResult.operation !== 'none' ? opResult.operation : ''}${digitResult.bestDigits}`,
    targetCandidates: sortedCandidates.map(c => c.target),
    operatorCandidates: opResult.candidates,
    candidates: sortedCandidates,
    confidence: finalConfidence,
    status,
    source: sortedCandidates[0]?.source as any || 'ocr',
    originalCropDataUrl: cropPrimary.originalCropDataUrl,
    roiDataUrl: cropPrimary.variants[0]?.dataUrl,
    operatorRoiDataUrl: opResult.operatorRoiDataUrl,
    numberRoiDataUrl: digitResult.numberRoiDataUrl
  };
}
