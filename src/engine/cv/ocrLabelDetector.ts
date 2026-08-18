import type { Cage } from '../types';
import Tesseract from 'tesseract.js';
import { recognizeCageLabelEnsemble } from './labelEnsemble';

export interface LabelDetectionScores {
  operators: number;
  numbers: number;
  labels: number;
}

export const lastDebugOCRResults: any[] = [];

/**
 * Runs high-accuracy label recognition ensemble across all cages.
 */
export async function detectOCRLabels(
  cages: Cage[], 
  puzzleColorMat: any, 
  cellW: number, 
  cellH: number, 
  gridSize: number
): Promise<LabelDetectionScores> {
  lastDebugOCRResults.length = 0;

  // Initialize dedicated digit worker
  const worker = await Tesseract.createWorker('eng');
  await worker.setParameters({
    tessedit_char_whitelist: '0123456789',
    tessedit_pageseg_mode: '7' as any
  });

  let totalOpConf = 0;
  let totalNumConf = 0;
  let successCount = 0;

  for (const cage of cages) {
    if (cage.locked || cage.manuallyEdited) {
      successCount++;
      totalOpConf += 100;
      totalNumConf += 100;
      continue;
    }

    const recognition = await recognizeCageLabelEnsemble(
      worker,
      cage,
      puzzleColorMat,
      cellW,
      cellH,
      gridSize
    );

    cage.recognition = recognition;

    if (recognition.candidates.length > 0) {
      const topCand = recognition.candidates[0];
      cage.target = topCand.target;
      cage.operation = topCand.operation;
      successCount++;
    } else {
      cage.target = null;
      cage.operation = 'none';
    }

    const topOpConf = recognition.operatorCandidates?.[0]?.confidence || 50;
    totalOpConf += topOpConf;
    totalNumConf += recognition.confidence || 50;

    lastDebugOCRResults.push({
      cageId: cage.id,
      cells: cage.cells,
      rawText: recognition.rawText,
      parsedTarget: cage.target,
      parsedOperation: cage.operation,
      status: recognition.status,
      confidence: recognition.confidence,
      candidates: recognition.candidates,
      originalCropDataUrl: recognition.originalCropDataUrl,
      roiDataUrl: recognition.roiDataUrl,
      operatorRoiDataUrl: recognition.operatorRoiDataUrl,
      numberRoiDataUrl: recognition.numberRoiDataUrl
    });
  }

  await worker.terminate();

  const totalCages = cages.length || 1;
  const opScore = Math.round(totalOpConf / totalCages);
  const numScore = Math.round(totalNumConf / totalCages);
  const labelScore = Math.round((successCount / totalCages) * 100);

  return {
    operators: opScore,
    numbers: numScore,
    labels: labelScore
  };
}
