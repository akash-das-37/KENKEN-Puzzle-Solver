import type { Puzzle } from './types';
import { detectPuzzleRegion } from './cv/puzzleRegionDetector';
import { detectGridGeometry } from './cv/gridGeometryDetector';
import { detectCages } from './cv/cageDetector';
import { detectOCRLabels } from './cv/ocrLabelDetector';

declare const cv: any;

async function waitForOpenCV(): Promise<void> {
  return new Promise((resolve, reject) => {
    let attempts = 0;
    const check = () => {
      if (typeof cv !== 'undefined' && cv.Mat) {
        resolve();
      } else if (attempts > 100) { 
        reject(new Error('OpenCV failed to load. Please check your internet connection and refresh the page.'));
      } else {
        attempts++;
        setTimeout(check, 100);
      }
    };
    check();
  });
}

export async function processImage(
  imageElement: HTMLImageElement | HTMLCanvasElement, 
  forceSize?: number, 
  onProgress?: (msg: string) => void
): Promise<Puzzle> {
  onProgress?.('Waiting for OpenCV to load...');
  await waitForOpenCV();

  onProgress?.('Initializing local computer vision...');
  let src = cv.imread(imageElement);
  
  // 1. Isolate the puzzle region
  onProgress?.('Detecting puzzle boundary...');
  const region = detectPuzzleRegion(src);
  
  // 2. Detect Grid Geometry
  onProgress?.('Calculating grid geometry (Hough lines)...');
  const geometry = detectGridGeometry(region.grayMat, region.threshMat);
  
  const finalSize = forceSize || geometry.size;
  const cellW = region.puzzleMat.cols / finalSize;
  const cellH = region.puzzleMat.rows / finalSize;
  
  // 3. Detect Cages
  onProgress?.('Segmenting cage boundaries...');
  const { cages, confidence: cagesConfidence } = detectCages(region.grayMat, finalSize, cellW, cellH);
  
  // 4. Candidate-based OCR & Operator Recognition (using color puzzleMat for HSV green removal)
  onProgress?.('Recognizing operators & numbers with mathematical self-correction...');
  const scores = await detectOCRLabels(cages, region.puzzleMat, cellW, cellH, finalSize);

  // Clean up OpenCV memory
  region.puzzleMat.delete();
  region.grayMat.delete();
  region.threshMat.delete();
  src.delete();

  // 5. Final Multi-factor Confidence
  const overallConfidence = Math.round(
    (geometry.confidence * 0.25) + 
    (cagesConfidence * 0.25) + 
    (scores.operators * 0.25) + 
    (scores.numbers * 0.25)
  );

  return {
    size: finalSize,
    cages,
    confidence: {
      grid: geometry.confidence,
      cages: cagesConfidence,
      operators: scores.operators,
      numbers: scores.numbers,
      labels: scores.labels,
      overall: overallConfidence
    }
  };
}
