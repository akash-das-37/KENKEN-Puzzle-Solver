import type { Cage, Cell } from '../types';
declare const cv: any;

export function detectCages(grayMat: any, size: number, cellW: number, cellH: number): { cages: Cage[], confidence: number } {
  const hEdges: boolean[][] = Array.from({ length: size - 1 }, () => Array(size).fill(false)); 
  const vEdges: boolean[][] = Array.from({ length: size }, () => Array(size - 1).fill(false)); 

  // Invert grayscale so dark lines become bright (255)
  let gridThresh = new cv.Mat();
  cv.threshold(grayMat, gridThresh, 128, 255, cv.THRESH_BINARY_INV);

  const hEdgeThickness: number[][] = Array.from({ length: size - 1 }, () => Array(size).fill(0));
  const vEdgeThickness: number[][] = Array.from({ length: size }, () => Array(size - 1).fill(0));
  let maxThickness = 0;

  const kH = Math.max(3, Math.min(10, Math.round(cellH * 0.08)));
  const kW = Math.max(3, Math.min(10, Math.round(cellW * 0.08)));

  // 1. Analyze horizontal edge thickness
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size; c++) {
      const y = Math.round((r + 1) * cellH);
      const xStart = Math.round(c * cellW + cellW * 0.20);
      const xEnd = Math.round((c + 1) * cellW - cellW * 0.20);
      const span = Math.max(1, xEnd - xStart);
      let darkPixels = 0;

      for (let x = xStart; x < xEnd; x++) {
        for (let dy = -kH; dy <= kH; dy++) {
          const cy = y + dy;
          if (cy >= 0 && cy < gridThresh.rows && x >= 0 && x < gridThresh.cols) {
            if (gridThresh.ucharPtr(cy, x)[0] > 128) darkPixels++;
          }
        }
      }

      const thickness = darkPixels / span;
      hEdgeThickness[r][c] = thickness;
      if (thickness > maxThickness) maxThickness = thickness;
    }
  }

  // 2. Analyze vertical edge thickness
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size - 1; c++) {
      const x = Math.round((c + 1) * cellW);
      const yStart = Math.round(r * cellH + cellH * 0.20);
      const yEnd = Math.round((r + 1) * cellH - cellH * 0.20);
      const span = Math.max(1, yEnd - yStart);
      let darkPixels = 0;

      for (let y = yStart; y < yEnd; y++) {
        for (let dx = -kW; dx <= kW; dx++) {
          const cx = x + dx;
          if (y >= 0 && y < gridThresh.rows && cx >= 0 && cx < gridThresh.cols) {
            if (gridThresh.ucharPtr(y, cx)[0] > 128) darkPixels++;
          }
        }
      }

      const thickness = darkPixels / span;
      vEdgeThickness[r][c] = thickness;
      if (thickness > maxThickness) maxThickness = thickness;
    }
  }
  
  gridThresh.delete();

  // 3. Adaptive cutoff: Thick cage borders have substantially higher dark pixel mass than thin lines
  const edgeCutoff = Math.max(1.8, maxThickness * 0.42);

  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size; c++) {
      if (hEdgeThickness[r][c] >= edgeCutoff) {
        hEdges[r][c] = true;
      }
    }
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size - 1; c++) {
      if (vEdgeThickness[r][c] >= edgeCutoff) {
        vEdges[r][c] = true;
      }
    }
  }

  // Group cells into cages
  const cellToCage = new Map<string, number>();
  let currentCageId = 1;
  const cages: Cage[] = [];

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!cellToCage.has(`${r},${c}`)) {
        const cageCells: Cell[] = [];
        const queue: Cell[] = [{ r, c }];
        cellToCage.set(`${r},${c}`, currentCageId);

        while (queue.length > 0) {
          const curr = queue.shift()!;
          cageCells.push(curr);

          if (curr.r > 0 && !hEdges[curr.r - 1][curr.c] && !cellToCage.has(`${curr.r - 1},${curr.c}`)) {
            cellToCage.set(`${curr.r - 1},${curr.c}`, currentCageId);
            queue.push({ r: curr.r - 1, c: curr.c });
          }
          if (curr.r < size - 1 && !hEdges[curr.r][curr.c] && !cellToCage.has(`${curr.r + 1},${curr.c}`)) {
            cellToCage.set(`${curr.r + 1},${curr.c}`, currentCageId);
            queue.push({ r: curr.r + 1, c: curr.c });
          }
          if (curr.c > 0 && !vEdges[curr.r][curr.c - 1] && !cellToCage.has(`${curr.r},${curr.c - 1}`)) {
            cellToCage.set(`${curr.r},${curr.c - 1}`, currentCageId);
            queue.push({ r: curr.r, c: curr.c - 1 });
          }
          if (curr.c < size - 1 && !vEdges[curr.r][curr.c] && !cellToCage.has(`${curr.r},${curr.c + 1}`)) {
            cellToCage.set(`${curr.r},${curr.c + 1}`, currentCageId);
            queue.push({ r: curr.r, c: curr.c + 1 });
          }
        }

        cages.push({
          id: currentCageId,
          target: null,
          operation: 'none',
          cells: cageCells.sort((a, b) => a.r - b.r || a.c - b.c)
        });
        currentCageId++;
      }
    }
  }

  // Confidence check: cages should ideally have 1 to 4 cells typically
  let avgSize = size * size / cages.length;
  let confidence = (avgSize >= 1 && avgSize <= 4) ? 90 : 50;
  
  if (cages.length === 1) confidence = 0; // Everything merged

  return { cages, confidence };
}
