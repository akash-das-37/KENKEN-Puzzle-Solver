import type { Cell, Operation } from '../types';

/**
 * Checks if target can be factored into cells.length numbers in 1..gridSize
 * without two cells in the same row/col having the same value.
 */
export function isProductFeasible(target: number, cells: Cell[], gridSize: number): boolean {
  if (target <= 0 || !Number.isInteger(target)) return false;
  const numCells = cells.length;
  if (numCells === 0) return false;

  const minProduct = 1;
  const maxProduct = Math.pow(gridSize, numCells);
  if (target < minProduct || target > maxProduct) return false;

  // Check prime factors: KenKen numbers in 1..gridSize cannot have prime factors > gridSize
  let temp = target;
  for (let d = 2; d <= gridSize; d++) {
    while (temp % d === 0) {
      temp /= d;
    }
  }
  if (temp > 1) {
    // Has a prime factor greater than gridSize (e.g. 7 or 11 in a 6x6 grid)
    return false;
  }

  // Find row/col sharing pairs within the cage
  const conflicts: [number, number][] = [];
  for (let i = 0; i < numCells; i++) {
    for (let j = i + 1; j < numCells; j++) {
      if (cells[i].r === cells[j].r || cells[i].c === cells[j].c) {
        conflicts.push([i, j]);
      }
    }
  }

  // Recursive search to find at least one valid factor combination
  const current: number[] = [];
  function search(idx: number, currentProd: number): boolean {
    if (idx === numCells) {
      return currentProd === target;
    }

    const remaining = numCells - idx;
    const maxRemainingProd = Math.pow(gridSize, remaining);
    if (currentProd * maxRemainingProd < target) return false;

    for (let val = 1; val <= gridSize; val++) {
      if (currentProd * val > target) break;
      if (target % (currentProd * val) !== 0) continue;

      let conflict = false;
      for (const [i1, i2] of conflicts) {
        if (i2 === idx && current[i1] === val) {
          conflict = true;
          break;
        }
      }
      if (conflict) continue;

      current.push(val);
      if (search(idx + 1, currentProd * val)) return true;
      current.pop();
    }
    return false;
  }

  return search(0, 1);
}

/**
 * Checks if target can be partitioned into cells.length numbers in 1..gridSize
 * without two cells in the same row/col having the same value.
 */
export function isSumFeasible(target: number, cells: Cell[], gridSize: number): boolean {
  if (target <= 0 || !Number.isInteger(target)) return false;
  const numCells = cells.length;
  if (numCells === 0) return false;

  const minSum = numCells * 1;
  const maxSum = numCells * gridSize;
  if (target < minSum || target > maxSum) return false;

  const conflicts: [number, number][] = [];
  for (let i = 0; i < numCells; i++) {
    for (let j = i + 1; j < numCells; j++) {
      if (cells[i].r === cells[j].r || cells[i].c === cells[j].c) {
        conflicts.push([i, j]);
      }
    }
  }

  const current: number[] = [];
  function search(idx: number, currentSum: number): boolean {
    if (idx === numCells) {
      return currentSum === target;
    }

    const remaining = numCells - idx;
    if (currentSum + remaining * 1 > target) return false;
    if (currentSum + remaining * gridSize < target) return false;

    for (let val = 1; val <= gridSize; val++) {
      let conflict = false;
      for (const [i1, i2] of conflicts) {
        if (i2 === idx && current[i1] === val) {
          conflict = true;
          break;
        }
      }
      if (conflict) continue;

      current.push(val);
      if (search(idx + 1, currentSum + val)) return true;
      current.pop();
    }
    return false;
  }

  return search(0, 0);
}

export function isDifferenceFeasible(target: number, cells: Cell[], gridSize: number): boolean {
  if (cells.length !== 2) return false;
  if (!Number.isInteger(target) || target < 1 || target >= gridSize) return false;
  return true;
}

export function isQuotientFeasible(target: number, cells: Cell[], gridSize: number): boolean {
  if (cells.length !== 2) return false;
  if (!Number.isInteger(target) || target < 2 || target > gridSize) return false;
  // Check if any pair (a, b) in 1..gridSize gives max/min === target
  for (let b = 1; b <= Math.floor(gridSize / target); b++) {
    const a = b * target;
    if (a <= gridSize) return true;
  }
  return false;
}

/**
 * Checks overall mathematical feasibility of (operation, target) on a cage.
 */
export function isCageMathFeasible(
  target: number | null,
  operation: Operation,
  cells: Cell[],
  gridSize: number
): { feasible: boolean; score: number; reason?: string } {
  if (target === null || target <= 0) {
    return { feasible: false, score: 0, reason: 'Target is missing or non-positive' };
  }

  const numCells = cells.length;

  if (numCells === 1) {
    if (target >= 1 && target <= gridSize) {
      return { feasible: true, score: 100 };
    }
    return { feasible: false, score: 0, reason: `Single-cell target ${target} out of range 1..${gridSize}` };
  }

  if (operation === '*') {
    const feasible = isProductFeasible(target, cells, gridSize);
    return {
      feasible,
      score: feasible ? 95 : 0,
      reason: feasible ? undefined : `Target ${target} cannot be factored into ${numCells} digits (1..${gridSize})`
    };
  }

  if (operation === '+') {
    const feasible = isSumFeasible(target, cells, gridSize);
    return {
      feasible,
      score: feasible ? 95 : 0,
      reason: feasible ? undefined : `Target ${target} cannot be partitioned into ${numCells} digits (1..${gridSize})`
    };
  }

  if (operation === '-') {
    const feasible = isDifferenceFeasible(target, cells, gridSize);
    return {
      feasible,
      score: feasible ? 90 : 0,
      reason: feasible ? undefined : `Subtraction target ${target} is invalid for ${numCells} cells`
    };
  }

  if (operation === '/') {
    const feasible = isQuotientFeasible(target, cells, gridSize);
    return {
      feasible,
      score: feasible ? 90 : 0,
      reason: feasible ? undefined : `Division target ${target} is invalid for ${numCells} cells`
    };
  }

  // Multi-cell with 'none' operation
  if (operation === 'none' && numCells > 1) {
    return { feasible: false, score: 10, reason: 'Multi-cell cage requires an operator' };
  }

  return { feasible: true, score: 50 };
}

/**
 * Generates plausible candidate numbers from noisy OCR text.
 * Handles common OCR artifacts like false leading/trailing '1' from grid lines or border noise.
 */
export function generatePlausibleDigitVariants(rawDigits: string): number[] {
  const clean = rawDigits.replace(/[^\d]/g, '');
  if (clean.length === 0) return [];

  const candidates = new Set<number>();

  const primary = parseInt(clean, 10);
  if (!isNaN(primary) && primary > 0) {
    candidates.add(primary);
  }

  // If clean starts with '1' and has length >= 2 (e.g. '1120' -> '120', '14' -> '4')
  if (clean.startsWith('1') && clean.length >= 2) {
    const strippedLeading = parseInt(clean.substring(1), 10);
    if (!isNaN(strippedLeading) && strippedLeading > 0) {
      candidates.add(strippedLeading);
    }
  }

  // If clean ends with '1' and has length >= 2 (e.g. '1201' -> '120')
  if (clean.endsWith('1') && clean.length >= 2) {
    const strippedTrailing = parseInt(clean.substring(0, clean.length - 1), 10);
    if (!isNaN(strippedTrailing) && strippedTrailing > 0) {
      candidates.add(strippedTrailing);
    }
  }

  // If clean starts with '11' (e.g. '1120' -> '120')
  if (clean.startsWith('11') && clean.length >= 3) {
    const strippedTwo = parseInt(clean.substring(2), 10);
    if (!isNaN(strippedTwo) && strippedTwo > 0) {
      candidates.add(strippedTwo);
    }
  }

  // Substrings of length >= 1 for ambiguous readings
  if (clean.length >= 3) {
    for (let len = 1; len <= clean.length; len++) {
      for (let start = 0; start <= clean.length - len; start++) {
        const sub = parseInt(clean.substring(start, start + len), 10);
        if (!isNaN(sub) && sub > 0) {
          candidates.add(sub);
        }
      }
    }
  }

  return Array.from(candidates);
}
