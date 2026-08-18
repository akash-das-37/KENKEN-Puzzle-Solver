import type { Puzzle, Cage, SolverResult, SolverStep, Cell } from './types';
import { validatePuzzleForSolving } from './cv/puzzleValidator';

/**
 * Validates whether a completed array of values satisfies the cage arithmetic.
 */
export function evaluateCageValues(cage: Cage, values: number[]): boolean {
  if (values.length !== cage.cells.length) return false;

  const target = cage.target;
  if (target === null || target === undefined) return false;

  if (cage.cells.length === 1 || cage.operation === 'none') {
    return values[0] === target;
  }

  if (cage.operation === '+') {
    const sum = values.reduce((a, b) => a + b, 0);
    return sum === target;
  }

  if (cage.operation === '*') {
    const prod = values.reduce((a, b) => a * b, 1);
    return prod === target;
  }

  if (cage.operation === '-') {
    if (values.length !== 2) return false;
    return Math.abs(values[0] - values[1]) === target;
  }

  if (cage.operation === '/') {
    if (values.length !== 2) return false;
    const a = values[0];
    const b = values[1];
    const max = Math.max(a, b);
    const min = Math.min(a, b);
    return min > 0 && max % min === 0 && Math.floor(max / min) === target;
  }

  return false;
}

/**
 * Generates all valid permutations for a cage given the puzzle size.
 * Also prunes any permutation where two cells in the same cage share a row/col with the same value.
 */
export function generateValidCagePermutations(cage: Cage, size: number): number[][] {
  if (cage.target === null || typeof cage.target !== 'number') return [];
  const targetVal: number = cage.target;
  const numCells = cage.cells.length;

  // Check which pairs of cells in this cage share a row or column
  const conflicts: [number, number][] = [];
  for (let i = 0; i < numCells; i++) {
    for (let j = i + 1; j < numCells; j++) {
      if (cage.cells[i].r === cage.cells[j].r || cage.cells[i].c === cage.cells[j].c) {
        conflicts.push([i, j]);
      }
    }
  }

  const validPermutations: number[][] = [];
  const current: number[] = [];

  function generate(cellIndex: number) {
    if (cellIndex === numCells) {
      if (evaluateCageValues(cage, current)) {
        validPermutations.push([...current]);
      }
      return;
    }

    for (let val = 1; val <= size; val++) {
      // Check if this value violates a row/col conflict with an already assigned cell in this cage
      let hasConflict = false;
      for (const [idx1, idx2] of conflicts) {
        if (idx2 === cellIndex && current[idx1] === val) {
          hasConflict = true;
          break;
        }
      }
      if (hasConflict) continue;

      // Partial sum/product pruning
      if (cage.operation === '+') {
        const currentSum = current.reduce((a, b) => a + b, 0) + val;
        const remaining = numCells - 1 - cellIndex;
        if (currentSum + remaining * 1 > targetVal) continue;
        if (currentSum + remaining * size < targetVal) continue;
      } else if (cage.operation === '*') {
        const currentProd = current.reduce((a, b) => a * b, 1) * val;
        if (currentProd > targetVal || targetVal % currentProd !== 0) continue;
      }

      current.push(val);
      generate(cellIndex + 1);
      current.pop();
    }
  }

  generate(0);
  return validPermutations;
}

/**
 * Independent Solution Validator: Double-checks all Latin Square and cage arithmetic rules.
 */
export function validateSolution(solution: number[][], puzzle: Puzzle): { valid: boolean; errors: string[] } {
  const size = puzzle.size;
  const errors: string[] = [];

  if (!solution || solution.length !== size) {
    return { valid: false, errors: ['Solution dimensions do not match puzzle size.'] };
  }

  // 1. Check all values 1..size and unique in each row
  for (let r = 0; r < size; r++) {
    const row = solution[r];
    if (!row || row.length !== size) {
      errors.push(`Row ${r + 1} has invalid length.`);
      continue;
    }
    const seen = new Set<number>();
    for (let c = 0; c < size; c++) {
      const val = row[c];
      if (typeof val !== 'number' || val < 1 || val > size || !Number.isInteger(val)) {
        errors.push(`Cell (${r + 1}, ${c + 1}) contains invalid value: ${val}`);
      }
      if (seen.has(val)) {
        errors.push(`Duplicate value ${val} in Row ${r + 1}.`);
      }
      seen.add(val);
    }
  }

  // 2. Check unique in each column
  for (let c = 0; c < size; c++) {
    const seen = new Set<number>();
    for (let r = 0; r < size; r++) {
      const val = solution[r][c];
      if (seen.has(val)) {
        errors.push(`Duplicate value ${val} in Column ${c + 1}.`);
      }
      seen.add(val);
    }
  }

  // 3. Check every cage
  for (const cage of puzzle.cages) {
    const values = cage.cells.map(cell => solution[cell.r][cell.c]);
    if (!evaluateCageValues(cage, values)) {
      const opStr = cage.operation !== 'none' ? cage.operation : '';
      errors.push(`Cage #${cage.id} target (${opStr}${cage.target}) not satisfied by values [${values.join(', ')}].`);
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Solves a KenKen puzzle using pre-computed cage permutations, MRV heuristic, and forward constraint propagation.
 */
export function solveKenKen(puzzle: Puzzle, recordSteps: boolean = false): SolverResult {
  const size = puzzle.size;
  const steps: SolverStep[] = [];

  // Step 1: Pre-solve validation check
  const preCheck = validatePuzzleForSolving(puzzle);
  if (!preCheck.valid) {
    const missingTarget = preCheck.errors.some(e => e.type === 'MISSING_TARGET');
    return {
      status: missingTarget ? 'incomplete' : 'invalid',
      solutions: [],
      steps: [],
      error: preCheck.errors[0]?.message || 'Puzzle validation failed before solving.'
    };
  }

  // Step 2: Generate valid combinations per cage and check for immediate single-cage contradictions
  const cagePermutations = new Map<number, number[][]>();

  for (const cage of puzzle.cages) {
    const perms = generateValidCagePermutations(cage, size);
    if (perms.length === 0) {
      const opStr = cage.operation !== 'none' ? cage.operation : '';
      return {
        status: 'no_solution',
        solutions: [],
        steps: [],
        diagnostic: {
          conflictingCageId: cage.id,
          conflictingCage: cage,
          reason: `Cage #${cage.id} (Target: ${opStr}${cage.target}, ${cage.cells.length} cells) has NO valid value combinations in a ${size}×${size} grid.`,
          suggestedAction: `Check Cage #${cage.id}'s target or operation in the verification screen.`
        },
        error: `Contradiction in Cage #${cage.id}: No combinations of digits 1–${size} can satisfy target ${opStr}${cage.target}.`
      };
    }
    cagePermutations.set(cage.id, perms);
  }

  // Step 3: Backtracking Solver with Row/Col masks & Cage Forward Checking
  const grid: number[][] = Array.from({ length: size }, () => Array(size).fill(0));
  const rowUsed: boolean[][] = Array.from({ length: size }, () => Array(size + 1).fill(false));
  const colUsed: boolean[][] = Array.from({ length: size }, () => Array(size + 1).fill(false));

  // Map cell coordinate to its cage
  const cellToCage = new Map<string, { cage: Cage; indexInCage: number }>();
  for (const cage of puzzle.cages) {
    cage.cells.forEach((cell, idx) => {
      cellToCage.set(`${cell.r},${cell.c}`, { cage, indexInCage: idx });
    });
  }

  const solutions: number[][][] = [];

  // Identify cell order using MRV (Cages with fewest valid permutations first)
  const sortedCages = [...puzzle.cages].sort((a, b) => {
    const lenA = cagePermutations.get(a.id)?.length || 999;
    const lenB = cagePermutations.get(b.id)?.length || 999;
    return lenA - lenB;
  });

  const cellsToSolve: Cell[] = [];
  for (const cage of sortedCages) {
    for (const cell of cage.cells) {
      cellsToSolve.push(cell);
    }
  }

  function solveCell(index: number) {
    if (solutions.length >= 2) return; // Stop after finding at most 2 solutions to check uniqueness

    if (index === cellsToSolve.length) {
      // Full grid completed! Validate independently
      const candidate = grid.map(row => [...row]);
      const validCheck = validateSolution(candidate, puzzle);
      if (validCheck.valid) {
        solutions.push(candidate);
        if (recordSteps) {
          steps.push({
            type: 'solution',
            message: 'Valid KenKen solution confirmed!',
            grid: candidate
          });
        }
      }
      return;
    }

    const { r, c } = cellsToSolve[index];
    const cageInfo = cellToCage.get(`${r},${c}`)!;
    const cage = cageInfo.cage;

    // Check valid values for this cell from remaining cage permutations
    const possibleVals = new Set<number>();
    const allCagePerms = cagePermutations.get(cage.id) || [];

    for (const perm of allCagePerms) {
      // Check if this perm is compatible with currently filled cells in this cage
      let compatible = true;
      for (let i = 0; i < cage.cells.length; i++) {
        const cell = cage.cells[i];
        if (grid[cell.r][cell.c] !== 0 && grid[cell.r][cell.c] !== perm[i]) {
          compatible = false;
          break;
        }
      }
      if (compatible) {
        possibleVals.add(perm[cageInfo.indexInCage]);
      }
    }

    for (const val of possibleVals) {
      if (rowUsed[r][val] || colUsed[c][val]) continue;

      // Assign value
      grid[r][c] = val;
      rowUsed[r][val] = true;
      colUsed[c][val] = true;

      if (recordSteps && index % 4 === 0) {
        steps.push({
          type: 'assumption',
          message: `Assigning ${val} to R${r + 1}C${c + 1}`,
          cell: { r, c },
          grid: grid.map(row => row.map(v => v === 0 ? null : v))
        });
      }

      solveCell(index + 1);

      // Backtrack
      grid[r][c] = 0;
      rowUsed[r][val] = false;
      colUsed[c][val] = false;
    }
  }

  solveCell(0);

  // Step 4: Format result
  if (solutions.length === 1) {
    return {
      status: 'solved',
      solutions,
      steps
    };
  }

  if (solutions.length > 1) {
    return {
      status: 'multiple_solutions',
      solutions,
      steps,
      diagnostic: {
        reason: `Found ${solutions.length} valid solutions. The puzzle has multiple solutions.`
      }
    };
  }

  // Zero solutions: Provide diagnostic contradiction
  return {
    status: 'no_solution',
    solutions: [],
    steps,
    diagnostic: {
      reason: 'No combination of digits 1–' + size + ' simultaneously satisfies all Latin Square row/col uniqueness and cage arithmetic constraints.',
      suggestedAction: 'Double-check if any cage target was misread or if a cage border is missing.'
    },
    error: 'No valid solution found. The puzzle constraints are mutually contradictory.'
  };
}
