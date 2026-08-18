import type { Cage, Cell } from '../types';
declare const cv: any;

export function detectCages(grayMat: any, size: number, cellW: number, cellH: number): { cages: Cage[], confidence: number } {
  const hEdges: boolean[][] = Array.from({ length: size - 1 }, () => Array(size).fill(false)); 
  const vEdges: boolean[][] = Array.from({ length: size }, () => Array(size - 1).fill(false)); 

  // Threshold gridGray to find bright lines (cage borders)
  let gridThresh = new cv.Mat();
  cv.threshold(grayMat, gridThresh, 80, 255, cv.THRESH_BINARY);

  // Analyze horizontal edges
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size; c++) {
      const y = Math.round((r + 1) * cellH);
      const xStart = Math.round(c * cellW + cellW * 0.15);
      const xEnd = Math.round((c + 1) * cellW - cellW * 0.15);
      let edgePixels = 0;
      for (let x = xStart; x < xEnd; x++) {
        for (let dy = -2; dy <= 2; dy++) {
          if (y + dy >= 0 && y + dy < gridThresh.rows && x >= 0 && x < gridThresh.cols) {
             if (gridThresh.ucharPtr(y + dy, x)[0] > 128) edgePixels++;
          }
        }
      }
      if (edgePixels > (xEnd - xStart) * 0.3) { // Lowered threshold slightly for robustness
        hEdges[r][c] = true;
      }
    }
  }

  // Analyze vertical edges
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size - 1; c++) {
      const x = Math.round((c + 1) * cellW);
      const yStart = Math.round(r * cellH + cellH * 0.15);
      const yEnd = Math.round((r + 1) * cellH - cellH * 0.15);
      let edgePixels = 0;
      for (let y = yStart; y < yEnd; y++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (y >= 0 && y < gridThresh.rows && x + dx >= 0 && x + dx < gridThresh.cols) {
            if (gridThresh.ucharPtr(y, x + dx)[0] > 128) edgePixels++;
          }
        }
      }
      if (edgePixels > (yEnd - yStart) * 0.3) {
        vEdges[r][c] = true;
      }
    }
  }
  
  gridThresh.delete();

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
