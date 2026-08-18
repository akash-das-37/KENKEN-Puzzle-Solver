import type { Cage, Cell } from './types';

export function cagesToEdges(size: number, cages: Cage[]) {
  const hEdges: boolean[][] = Array.from({ length: size - 1 }, () => Array(size).fill(true)); 
  const vEdges: boolean[][] = Array.from({ length: size }, () => Array(size - 1).fill(true)); 

  const cellToCage = new Map<string, number>();
  cages.forEach(cage => {
    cage.cells.forEach(c => {
      cellToCage.set(`${c.r},${c.c}`, cage.id);
    });
  });

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const currentCage = cellToCage.get(`${r},${c}`);
      
      // Check right (vertical edge)
      if (c < size - 1) {
        const rightCage = cellToCage.get(`${r},${c+1}`);
        if (currentCage === rightCage) {
          vEdges[r][c] = false; // No border if same cage
        }
      }
      
      // Check down (horizontal edge)
      if (r < size - 1) {
        const downCage = cellToCage.get(`${r+1},${c}`);
        if (currentCage === downCage) {
          hEdges[r][c] = false; // No border if same cage
        }
      }
    }
  }

  return { hEdges, vEdges };
}

export function edgesToCages(size: number, hEdges: boolean[][], vEdges: boolean[][], oldCages: Cage[]): Cage[] {
  const cellToCage = new Map<string, number>();
  let currentCageId = 1;
  const newCages: Cage[] = [];

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!cellToCage.has(`${r},${c}`)) {
        const cageCells: Cell[] = [];
        const queue: Cell[] = [{ r, c }];
        cellToCage.set(`${r},${c}`, currentCageId);

        while (queue.length > 0) {
          const curr = queue.shift()!;
          cageCells.push(curr);

          // Up
          if (curr.r > 0 && !hEdges[curr.r - 1][curr.c] && !cellToCage.has(`${curr.r - 1},${curr.c}`)) {
            cellToCage.set(`${curr.r - 1},${curr.c}`, currentCageId);
            queue.push({ r: curr.r - 1, c: curr.c });
          }
          // Down
          if (curr.r < size - 1 && !hEdges[curr.r][curr.c] && !cellToCage.has(`${curr.r + 1},${curr.c}`)) {
            cellToCage.set(`${curr.r + 1},${curr.c}`, currentCageId);
            queue.push({ r: curr.r + 1, c: curr.c });
          }
          // Left
          if (curr.c > 0 && !vEdges[curr.r][curr.c - 1] && !cellToCage.has(`${curr.r},${curr.c - 1}`)) {
            cellToCage.set(`${curr.r},${curr.c - 1}`, currentCageId);
            queue.push({ r: curr.r, c: curr.c - 1 });
          }
          // Right
          if (curr.c < size - 1 && !vEdges[curr.r][curr.c] && !cellToCage.has(`${curr.r},${curr.c + 1}`)) {
            cellToCage.set(`${curr.r},${curr.c + 1}`, currentCageId);
            queue.push({ r: curr.r, c: curr.c + 1 });
          }
        }

        // Try to inherit target/operation from old cages based on overlap
        let bestOldCage: Cage | null = null;
        let maxOverlap = 0;
        
        for (const old of oldCages) {
           let overlap = 0;
           for (const oc of old.cells) {
              if (cageCells.some(nc => nc.r === oc.r && nc.c === oc.c)) {
                 overlap++;
              }
           }
           if (overlap > maxOverlap) {
              maxOverlap = overlap;
              bestOldCage = old;
           }
        }

        newCages.push({
          id: currentCageId,
          target: bestOldCage ? bestOldCage.target : 0,
          operation: bestOldCage ? bestOldCage.operation : 'none',
          cells: cageCells.sort((a,b) => a.r - b.r || a.c - b.c)
        });
        currentCageId++;
      }
    }
  }

  return newCages;
}
