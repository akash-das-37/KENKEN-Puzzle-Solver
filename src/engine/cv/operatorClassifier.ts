import type { Operation } from '../types';

declare const cv: any;

export interface OperatorCandidate {
  operation: Operation;
  confidence: number;
  symbolType?: string;
  reason?: string;
}

export interface OperatorDetectionResult {
  operation: Operation;
  confidence: number;
  candidates: OperatorCandidate[];
  bbox?: { x: number; y: number; width: number; height: number };
  symbolType?: string;
  operatorRoiDataUrl?: string;
  isPostfix?: boolean;
}

/**
 * High-precision Computer Vision shape analyzer for KenKen operators (+, -, *, /).
 * Separates operator classification entirely from Tesseract OCR.
 */
export function detectOperatorShape(
  binaryMat: any, 
  numCells: number
): OperatorDetectionResult {
  if (!binaryMat || binaryMat.rows === 0 || binaryMat.cols === 0) {
    return {
      operation: 'none',
      confidence: 0,
      candidates: [{ operation: 'none', confidence: 100 }]
    };
  }

  // Single cell cages never have an operator in standard KenKen
  if (numCells === 1) {
    return {
      operation: 'none',
      confidence: 100,
      candidates: [{ operation: 'none', confidence: 100, reason: 'Single-cell cage' }]
    };
  }

  const width = binaryMat.cols;
  const height = binaryMat.rows;

  let fgMat = new cv.Mat();
  cv.bitwise_not(binaryMat, fgMat);

  // Connected components to find isolated glyph blobs
  let labels = new cv.Mat();
  let stats = new cv.Mat();
  let centroids = new cv.Mat();
  const numComponents = cv.connectedComponentsWithStats(fgMat, labels, stats, centroids);

  interface GlyphBlob {
    x: number;
    y: number;
    w: number;
    h: number;
    area: number;
    cx: number;
    cy: number;
  }

  const glyphs: GlyphBlob[] = [];
  const minArea = Math.max(8, (width * height) * 0.004);

  for (let i = 1; i < numComponents; i++) {
    const x = stats.intAt(i, cv.CC_STAT_LEFT);
    const y = stats.intAt(i, cv.CC_STAT_TOP);
    const w = stats.intAt(i, cv.CC_STAT_WIDTH);
    const h = stats.intAt(i, cv.CC_STAT_HEIGHT);
    const area = stats.intAt(i, cv.CC_STAT_AREA);
    const cx = centroids.doubleAt(i, 0);
    const cy = centroids.doubleAt(i, 1);

    // Ignore extreme border lines or tiny noise
    if (area >= minArea && w >= 3 && h >= 3 && x + w <= width - 2) {
      glyphs.push({ x, y, w, h, area, cx, cy });
    }
  }

  labels.delete();
  stats.delete();
  centroids.delete();

  if (glyphs.length === 0) {
    fgMat.delete();
    return {
      operation: numCells > 2 ? '*' : '+',
      confidence: 40,
      candidates: [
        { operation: '*', confidence: numCells > 2 ? 65 : 40, reason: 'Default multi-cell' },
        { operation: '+', confidence: numCells > 2 ? 55 : 45, reason: 'Default multi-cell' },
        { operation: '-', confidence: numCells === 2 ? 40 : 5 },
        { operation: '/', confidence: numCells === 2 ? 35 : 5 }
      ]
    };
  }

  // Sort glyphs left-to-right
  glyphs.sort((a, b) => a.x - b.x);

  let opBlob = glyphs[0];
  let isPostfix = false;
  let bestAnalysis: OperatorDetectionResult;

  if (glyphs.length >= 2) {
    const leftBlob = glyphs[0];
    const rightBlob = glyphs[glyphs.length - 1];

    const leftRoiRect = new cv.Rect(leftBlob.x, leftBlob.y, leftBlob.w, leftBlob.h);
    const leftRoi = fgMat.roi(leftRoiRect);
    const leftAnalysis = analyzeOperatorGlyph(leftRoi, leftBlob.w, leftBlob.h, leftBlob.area, numCells);
    leftRoi.delete();

    const rightRoiRect = new cv.Rect(rightBlob.x, rightBlob.y, rightBlob.w, rightBlob.h);
    const rightRoi = fgMat.roi(rightRoiRect);
    const rightAnalysis = analyzeOperatorGlyph(rightRoi, rightBlob.w, rightBlob.h, rightBlob.area, numCells);
    rightRoi.delete();

    // Postfix check: If right glyph has higher operator confidence (and >= 40), it's a postfix operator
    if (rightAnalysis.confidence > leftAnalysis.confidence && rightAnalysis.confidence >= 40) {
      opBlob = rightBlob;
      isPostfix = true;
      bestAnalysis = rightAnalysis;
    } else {
      opBlob = leftBlob;
      isPostfix = false;
      bestAnalysis = leftAnalysis;
    }
  } else {
    const opRoiRect = new cv.Rect(opBlob.x, opBlob.y, opBlob.w, opBlob.h);
    const opRoi = fgMat.roi(opRoiRect);
    bestAnalysis = analyzeOperatorGlyph(opRoi, opBlob.w, opBlob.h, opBlob.area, numCells);
    opRoi.delete();
  }

  // Generate preview dataUrl of chosen operator
  const finalOpRect = new cv.Rect(opBlob.x, opBlob.y, opBlob.w, opBlob.h);
  const finalOpRoi = fgMat.roi(finalOpRect);
  const opCanvas = document.createElement('canvas');
  cv.imshow(opCanvas, finalOpRoi);
  const operatorRoiDataUrl = opCanvas.toDataURL('image/png');
  finalOpRoi.delete();

  bestAnalysis.bbox = { x: opBlob.x, y: opBlob.y, width: opBlob.w, height: opBlob.h };
  bestAnalysis.operatorRoiDataUrl = operatorRoiDataUrl;
  bestAnalysis.isPostfix = isPostfix;

  fgMat.delete();

  return bestAnalysis;
}

/**
 * Geometric stroke & projection analysis on candidate operator glyph.
 */
function analyzeOperatorGlyph(
  roi: any, 
  w: number, 
  h: number, 
  _area: number,
  numCells: number
): OperatorDetectionResult {
  const aspectRatio = w / h;
  const candidates: OperatorCandidate[] = [];

  // --- 1. MULTIPLICATION '×' / 'x' / '*' (Two crossing diagonals) ---
  let multScore = 0;
  if (w >= 4 && h >= 4) {
    let diag1Hits = 0;
    let diag2Hits = 0;
    const numSamples = Math.min(w, h);

    for (let i = 0; i < numSamples; i++) {
      const x1 = Math.floor((i / numSamples) * (w - 1));
      const y1 = Math.floor((i / numSamples) * (h - 1));
      const x2 = Math.floor(((numSamples - 1 - i) / numSamples) * (w - 1));
      const y2 = y1;

      // Check 3x3 window around diagonals
      let hit1 = false;
      let hit2 = false;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const cy1 = Math.min(Math.max(0, y1 + dy), h - 1);
          const cx1 = Math.min(Math.max(0, x1 + dx), w - 1);
          if (roi.ucharPtr(cy1, cx1)[0] > 128) hit1 = true;

          const cy2 = Math.min(Math.max(0, y2 + dy), h - 1);
          const cx2 = Math.min(Math.max(0, x2 + dx), w - 1);
          if (roi.ucharPtr(cy2, cx2)[0] > 128) hit2 = true;
        }
      }
      if (hit1) diag1Hits++;
      if (hit2) diag2Hits++;
    }

    const diagRatio = (diag1Hits + diag2Hits) / (2 * numSamples);
    if (aspectRatio >= 0.65 && aspectRatio <= 1.45 && diagRatio > 0.55) {
      multScore = Math.min(98, Math.round(diagRatio * 110));
    } else {
      multScore = Math.round(diagRatio * 75);
    }
  }
  // If cage has > 2 cells, multiplication is very common in KenKen
  if (numCells > 2 && multScore >= 50) multScore = Math.min(99, multScore + 10);
  candidates.push({ operation: '*', confidence: multScore, symbolType: 'multiplication_cross', reason: 'Diagonal stroke crossing' });

  // --- 2. PLUS '+' (Horizontal + Vertical Center Intersection) ---
  let plusScore = 0;
  if (w >= 4 && h >= 4) {
    const midX = Math.floor(w / 2);
    const midY = Math.floor(h / 2);

    let hStroke = 0;
    for (let x = 0; x < w; x++) {
      for (let dy = -1; dy <= 1; dy++) {
        const y = Math.min(Math.max(0, midY + dy), h - 1);
        if (roi.ucharPtr(y, x)[0] > 128) { hStroke++; break; }
      }
    }

    let vStroke = 0;
    for (let y = 0; y < h; y++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = Math.min(Math.max(0, midX + dx), w - 1);
        if (roi.ucharPtr(y, x)[0] > 128) { vStroke++; break; }
      }
    }

    const hRatio = hStroke / w;
    const vRatio = vStroke / h;

    // Corner density check (A '+' has empty corners, unlike '0' or '8')
    let cornerPixels = 0;
    const cw = Math.max(1, Math.floor(w * 0.25));
    const ch = Math.max(1, Math.floor(h * 0.25));
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        if (roi.ucharPtr(y, x)[0] > 128) cornerPixels++;
        if (roi.ucharPtr(y, w - 1 - x)[0] > 128) cornerPixels++;
        if (roi.ucharPtr(h - 1 - y, x)[0] > 128) cornerPixels++;
        if (roi.ucharPtr(h - 1 - y, w - 1 - x)[0] > 128) cornerPixels++;
      }
    }
    const cornerRatio = cornerPixels / (4 * cw * ch || 1);

    if (aspectRatio >= 0.7 && aspectRatio <= 1.35 && hRatio > 0.65 && vRatio > 0.65 && cornerRatio < 0.35) {
      plusScore = Math.min(98, Math.round(((hRatio + vRatio) / 2) * 105));
    } else {
      plusScore = Math.round(((hRatio + vRatio) / 2) * 60);
    }
  }
  candidates.push({ operation: '+', confidence: plusScore, symbolType: 'plus_cross', reason: 'Horizontal & vertical center intersection' });

  // --- 3. MINUS '-' (Horizontal stroke only) ---
  let minusScore = 0;
  if (aspectRatio >= 1.4 && h < w * 0.75) {
    const midY = Math.floor(h / 2);
    let rowDensity = 0;
    for (let x = 0; x < w; x++) {
      if (roi.ucharPtr(midY, x)[0] > 128) rowDensity++;
    }
    if (rowDensity / w > 0.6) {
      minusScore = Math.min(95, Math.round((rowDensity / w) * 100));
    }
  }
  if (numCells > 2) minusScore = Math.min(10, minusScore); // Disqualify for >2 cells
  candidates.push({ operation: '-', confidence: minusScore, symbolType: 'horizontal_minus', reason: 'Horizontal centerline density' });

  // --- 4. DIVISION '÷' / '/' (Strict dot-bar-dot or 2-cell slash) ---
  let divScore = 0;
  if (numCells === 2 && w >= 4 && h >= 4) {
    // Check slash diagonal
    let slashHits = 0;
    const numSamples = Math.min(w, h);
    for (let i = 0; i < numSamples; i++) {
      const x = Math.floor(((numSamples - 1 - i) / numSamples) * (w - 1));
      const y = Math.floor((i / numSamples) * (h - 1));
      if (roi.ucharPtr(y, x)[0] > 128) slashHits++;
    }
    const slashRatio = slashHits / numSamples;
    if (slashRatio > 0.75 && aspectRatio >= 0.4 && aspectRatio <= 1.1) {
      divScore = Math.round(slashRatio * 85);
    }
  } else {
    // If >2 cells, division is NEVER possible in standard KenKen!
    divScore = 0;
  }
  candidates.push({ operation: '/', confidence: divScore, symbolType: 'division', reason: numCells === 2 ? 'Slash geometry' : 'Disqualified (>2 cells)' });

  // Sort candidates by confidence descending
  candidates.sort((a, b) => b.confidence - a.confidence);

  const best = candidates[0];
  const primaryOp = (best && best.confidence > 25) ? best.operation : (numCells > 2 ? '*' : '+');

  return {
    operation: primaryOp,
    confidence: best ? best.confidence : 50,
    candidates,
    symbolType: best?.symbolType
  };
}
