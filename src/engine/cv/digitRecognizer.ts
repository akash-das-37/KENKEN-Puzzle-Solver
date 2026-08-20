import type { Worker } from 'tesseract.js';
import type { PreprocessingVariant } from './labelPreprocessor';

declare const cv: any;

export interface RecognizedDigitCandidate {
  digits: string;
  confidence: number;
  sourceVariant: string;
  psmMode: string;
}

export interface DigitRecognitionResult {
  bestDigits: string;
  confidence: number;
  candidates: RecognizedDigitCandidate[];
  numberRoiDataUrl?: string;
}

/**
 * Recognizes digits from multi-variant preprocessed images with Tesseract PSM ensemble.
 * Completely isolates the number ROI from operator glyphs.
 */
export async function recognizeDigitsEnsemble(
  worker: Worker,
  variants: PreprocessingVariant[],
  operatorBbox?: { x: number; y: number; width: number; height: number },
  isSingleCell: boolean = false,
  isPostfix: boolean = false
): Promise<DigitRecognitionResult> {
  const candidateMap = new Map<string, { totalConf: number; count: number; maxConf: number; variant: string; psm: string }>();

  let primaryNumberDataUrl = '';

  for (let vIdx = 0; vIdx < Math.min(variants.length, 3); vIdx++) {
    const variant = variants[vIdx];
    let numMat = variant.binaryMat.clone();

    // Blank out operator glyph area
    if (!isSingleCell && operatorBbox && operatorBbox.width > 0) {
      if (isPostfix) {
        // Operator is on the right: blank right side
        const blankStartX = Math.max(0, operatorBbox.x - 3);
        for (let r = 0; r < numMat.rows; r++) {
          for (let c = blankStartX; c < numMat.cols; c++) {
            numMat.ucharPtr(r, c)[0] = 255;
          }
        }
      } else {
        // Operator is on the left: blank left side
        const blankEndX = Math.min(numMat.cols, operatorBbox.x + operatorBbox.width + 3);
        for (let r = 0; r < numMat.rows; r++) {
          for (let c = 0; c < blankEndX; c++) {
            numMat.ucharPtr(r, c)[0] = 255;
          }
        }
      }
    }

    const canvas = document.createElement('canvas');
    cv.imshow(canvas, numMat);
    const numDataUrl = canvas.toDataURL('image/png');
    if (vIdx === 0) primaryNumberDataUrl = numDataUrl;

    // Test both masked ROI and unmasked original variant for maximum resilience
    const imagesToTest = [numDataUrl];
    if (variant.dataUrl && variant.dataUrl !== numDataUrl) {
      imagesToTest.push(variant.dataUrl);
    }

    for (const testUrl of imagesToTest) {
      for (const psm of ['7', '8']) {
        try {
          await worker.setParameters({
            tessedit_char_whitelist: '0123456789',
            tessedit_pageseg_mode: psm as any
          });

          const res = await worker.recognize(testUrl);
          const digits = res.data.text.replace(/[^\d]/g, '').trim();
          const conf = Math.max(10, Math.round(res.data.confidence || 50));

          if (digits.length > 0) {
            const entry = candidateMap.get(digits) || { totalConf: 0, count: 0, maxConf: 0, variant: variant.name, psm };
            entry.totalConf += conf;
            entry.count += 1;
            entry.maxConf = Math.max(entry.maxConf, conf);
            candidateMap.set(digits, entry);
          }
        } catch (err) {
          console.warn(`[Tesseract Error] Variant ${variant.name}, PSM ${psm}:`, err);
        }
      }
    }

    numMat.delete();
  }

  const candidateList: RecognizedDigitCandidate[] = [];
  for (const [digits, data] of candidateMap.entries()) {
    // Weighted score: max confidence + bonus for multiple variant agreement
    const ensembleScore = Math.min(100, Math.round(data.maxConf + (data.count - 1) * 8));
    candidateList.push({
      digits,
      confidence: ensembleScore,
      sourceVariant: data.variant,
      psmMode: data.psm
    });
  }

  candidateList.sort((a, b) => b.confidence - a.confidence);

  return {
    bestDigits: candidateList[0]?.digits || '',
    confidence: candidateList[0]?.confidence || 0,
    candidates: candidateList,
    numberRoiDataUrl: primaryNumberDataUrl
  };
}
