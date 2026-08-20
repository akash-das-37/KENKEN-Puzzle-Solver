import type { Puzzle, Cell } from '../types';

export type ValidationErrorType = 
  | 'INVALID_SIZE'
  | 'MISSING_CELLS'
  | 'OVERLAPPING_CELLS'
  | 'OUT_OF_BOUNDS'
  | 'DISCONNECTED_CAGE'
  | 'MISSING_TARGET'
  | 'INVALID_TARGET_VALUE'
  | 'MISSING_OPERATION'
  | 'INVALID_OPERATION'
  | 'INVALID_CAGE_SIZE';

export interface ValidationError {
  cageId?: number;
  type: ValidationErrorType;
  message: string;
}

export interface ValidationCheckItem {
  label: string;
  passed: boolean;
  details?: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  summary: {
    size: number;
    totalCells: number;
    totalCages: number;
    incompleteCagesCount: number;
    checklist: ValidationCheckItem[];
  };
}

/**
 * Validates orthogonal connectivity of a cage's cells using Breadth-First Search (BFS).
 */
function isCageConnected(cells: Cell[]): boolean {
  if (cells.length <= 1) return true;

  const cellSet = new Set(cells.map(c => `${c.r},${c.c}`));
  const visited = new Set<string>();
  const queue: Cell[] = [cells[0]];
  visited.add(`${cells[0].r},${cells[0].c}`);

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const neighbors: Cell[] = [
      { r: curr.r - 1, c: curr.c },
      { r: curr.r + 1, c: curr.c },
      { r: curr.r, c: curr.c - 1 },
      { r: curr.r, c: curr.c + 1 }
    ];

    for (const n of neighbors) {
      const key = `${n.r},${n.c}`;
      if (cellSet.has(key) && !visited.has(key)) {
        visited.add(key);
        queue.push(n);
      }
    }
  }

  return visited.size === cells.length;
}

/**
 * Comprehensive puzzle validator strictly verifying:
 * - Grid dimensions (4x4, 5x5, 6x6)
 * - Complete cell coverage without overlaps
 * - Cage orthogonal connectivity
 * - Non-null, mathematically plausible targets
 * - Valid operations for multi-cell cages
 */
export function validatePuzzleForSolving(puzzle: Puzzle): ValidationResult {
  const errors: ValidationError[] = [];
  const size = puzzle.size;

  // 1. Grid Size Check (supports 3x3 up to 9x9)
  const isSizeValid = size >= 3 && size <= 9;
  if (!isSizeValid) {
    errors.push({
      type: 'INVALID_SIZE',
      message: `Invalid puzzle size: ${size}×${size}. Must be between 3×3 and 9×9.`
    });
  }

  // 2. Cell Coverage & Bounds Checks
  const cellTracker = new Map<string, number>(); // 'r,c' -> cageId
  let outOfBoundsCount = 0;
  let overlappingCellsCount = 0;

  for (const cage of puzzle.cages) {
    for (const cell of cage.cells) {
      const key = `${cell.r},${cell.c}`;
      if (cell.r < 0 || cell.r >= size || cell.c < 0 || cell.c >= size) {
        outOfBoundsCount++;
        errors.push({
          cageId: cage.id,
          type: 'OUT_OF_BOUNDS',
          message: `Cell (${cell.r + 1}, ${cell.c + 1}) in Cage #${cage.id} is out of grid bounds.`
        });
      }

      if (cellTracker.has(key)) {
        overlappingCellsCount++;
        errors.push({
          cageId: cage.id,
          type: 'OVERLAPPING_CELLS',
          message: `Cell (${cell.r + 1}, ${cell.c + 1}) is shared by Cage #${cellTracker.get(key)} and Cage #${cage.id}.`
        });
      } else {
        cellTracker.set(key, cage.id);
      }
    }
  }

  const expectedTotalCells = size * size;
  const missingCellsCount = expectedTotalCells - cellTracker.size;
  if (missingCellsCount > 0) {
    errors.push({
      type: 'MISSING_CELLS',
      message: `${missingCellsCount} cell(s) are unassigned to any cage.`
    });
  }

  // 3. Cage Connectivity & Label Checks
  let disconnectedCages = 0;
  let missingTargets = 0;
  let invalidTargets = 0;
  let invalidOperations = 0;

  for (const cage of puzzle.cages) {
    const numCells = cage.cells.length;

    if (numCells === 0) {
      errors.push({
        cageId: cage.id,
        type: 'MISSING_CELLS',
        message: `Cage #${cage.id} contains 0 cells.`
      });
      continue;
    }

    // Connectivity
    if (!isCageConnected(cage.cells)) {
      disconnectedCages++;
      errors.push({
        cageId: cage.id,
        type: 'DISCONNECTED_CAGE',
        message: `Cage #${cage.id} contains disconnected/non-adjacent cells.`
      });
    }

    // Target Check
    if (cage.target === null || cage.target === undefined) {
      missingTargets++;
      errors.push({
        cageId: cage.id,
        type: 'MISSING_TARGET',
        message: `Cage #${cage.id} is missing its target number.`
      });
      continue;
    }

    if (typeof cage.target !== 'number' || isNaN(cage.target) || cage.target <= 0) {
      invalidTargets++;
      errors.push({
        cageId: cage.id,
        type: 'INVALID_TARGET_VALUE',
        message: `Cage #${cage.id} target must be a positive integer (found ${cage.target}).`
      });
      continue;
    }

    // Single-cell Cage validation
    if (numCells === 1) {
      if (cage.target < 1 || cage.target > size) {
        invalidTargets++;
        errors.push({
          cageId: cage.id,
          type: 'INVALID_TARGET_VALUE',
          message: `Single cell Cage #${cage.id} target ${cage.target} must be between 1 and ${size}.`
        });
      }
      // Single cell cage should have operation 'none'
      continue;
    }

    // Multi-cell Cage validation
    if (cage.operation === 'none') {
      invalidOperations++;
      errors.push({
        cageId: cage.id,
        type: 'MISSING_OPERATION',
        message: `Multi-cell Cage #${cage.id} (${numCells} cells) must have an operation (+, -, ×, ÷).`
      });
    } else if (cage.operation === '+') {
      const minSum = numCells * 1;
      const maxSum = numCells * size;
      if (cage.target < minSum || cage.target > maxSum) {
        invalidTargets++;
        errors.push({
          cageId: cage.id,
          type: 'INVALID_TARGET_VALUE',
          message: `Addition Cage #${cage.id} target ${cage.target} impossible for ${numCells} cells (range: ${minSum}..${maxSum}).`
        });
      }
    } else if (cage.operation === '*') {
      const maxProd = Math.pow(size, numCells);
      if (cage.target < 1 || cage.target > maxProd) {
        invalidTargets++;
        errors.push({
          cageId: cage.id,
          type: 'INVALID_TARGET_VALUE',
          message: `Multiplication Cage #${cage.id} target ${cage.target} is out of range for ${numCells} cells (max: ${maxProd}).`
        });
      }
    } else if (cage.operation === '-') {
      if (numCells !== 2) {
        invalidOperations++;
        errors.push({
          cageId: cage.id,
          type: 'INVALID_CAGE_SIZE',
          message: `Subtraction Cage #${cage.id} must contain exactly 2 cells (found ${numCells}).`
        });
      } else if (cage.target < 1 || cage.target >= size) {
        invalidTargets++;
        errors.push({
          cageId: cage.id,
          type: 'INVALID_TARGET_VALUE',
          message: `Subtraction Cage #${cage.id} target ${cage.target} must be between 1 and ${size - 1}.`
        });
      }
    } else if (cage.operation === '/') {
      if (numCells !== 2) {
        invalidOperations++;
        errors.push({
          cageId: cage.id,
          type: 'INVALID_CAGE_SIZE',
          message: `Division Cage #${cage.id} must contain exactly 2 cells (found ${numCells}).`
        });
      } else if (cage.target < 2 || cage.target > size) {
        invalidTargets++;
        errors.push({
          cageId: cage.id,
          type: 'INVALID_TARGET_VALUE',
          message: `Division Cage #${cage.id} target ${cage.target} must be between 2 and ${size}.`
        });
      }
    }
  }

  // 4. Build Checklist Summary
  const checklist: ValidationCheckItem[] = [
    {
      label: `Grid Size: ${size}×${size}`,
      passed: isSizeValid,
      details: isSizeValid ? 'Valid dimensions' : 'Size must be between 3×3 and 9×9'
    },
    {
      label: `Cells Coverage: ${cellTracker.size} / ${expectedTotalCells}`,
      passed: missingCellsCount === 0 && overlappingCellsCount === 0 && outOfBoundsCount === 0,
      details: missingCellsCount === 0 ? 'All cells assigned' : `${missingCellsCount} cell(s) missing`
    },
    {
      label: `Cages: ${puzzle.cages.length} cages total`,
      passed: puzzle.cages.length > 0 && disconnectedCages === 0,
      details: disconnectedCages === 0 ? 'All cages orthogonally connected' : `${disconnectedCages} disconnected cage(s)`
    },
    {
      label: 'Cage Target Numbers',
      passed: missingTargets === 0 && invalidTargets === 0,
      details: missingTargets === 0 ? 'All targets specified & valid' : `${missingTargets} missing target(s)`
    },
    {
      label: 'Cage Operations (+, -, ×, ÷)',
      passed: invalidOperations === 0,
      details: invalidOperations === 0 ? 'All operations valid' : `${invalidOperations} invalid operation(s)`
    }
  ];

  const incompleteCagesCount = missingTargets + invalidTargets + invalidOperations + disconnectedCages;

  return {
    valid: errors.length === 0,
    errors,
    summary: {
      size,
      totalCells: expectedTotalCells,
      totalCages: puzzle.cages.length,
      incompleteCagesCount,
      checklist
    }
  };
}

// Backward compatibility helper
export function validatePuzzle(puzzle: Puzzle): { valid: boolean; errors: string[] } {
  const result = validatePuzzleForSolving(puzzle);
  return {
    valid: result.valid,
    errors: result.errors.map(e => e.message)
  };
}
