import type { Operation, Cage } from '../types';

export interface ParsedLabelResult {
  target: number | null;
  operation: Operation;
  confidence: number;
  rawString: string;
  isValid: boolean;
  validationReason?: string;
}

/**
 * Normalizes and parses raw text or combined operator + digits into a valid KenKen cage label.
 * Handles both prefix and postfix operators ('×12', '12×', '-2', '2-', '+7', '7+').
 */
export function parseKenKenLabel(
  detectedOp: Operation,
  numericDigits: string,
  cage: Cage,
  gridSize: number
): ParsedLabelResult {
  const numCells = cage.cells.length;

  // Single cell cages in KenKen MUST have operation 'none' and target between 1 and gridSize
  if (numCells === 1) {
    const parsedNum = parseInt(numericDigits.replace(/[^\d]/g, ''), 10);
    if (!isNaN(parsedNum) && parsedNum >= 1 && parsedNum <= gridSize) {
      return {
        target: parsedNum,
        operation: 'none',
        confidence: 98,
        rawString: `${parsedNum}`,
        isValid: true
      };
    } else if (!isNaN(parsedNum)) {
      // Digit out of bounds for single cell in this grid
      return {
        target: null,
        operation: 'none',
        confidence: 0,
        rawString: numericDigits,
        isValid: false,
        validationReason: `Single cell target ${parsedNum} is out of bounds (1..${gridSize})`
      };
    } else {
      return {
        target: null,
        operation: 'none',
        confidence: 0,
        rawString: numericDigits,
        isValid: false,
        validationReason: 'Empty or unreadable single cell'
      };
    }
  }

  // Multi-cell cages:
  const cleanDigits = numericDigits.replace(/[^\d]/g, '');
  const parsedTarget = cleanDigits.length > 0 ? parseInt(cleanDigits, 10) : null;

  let operation: Operation = detectedOp;

  // If no operator was detected geometrically, check if numeric text contained an operator symbol
  if (operation === 'none') {
    const raw = numericDigits.toUpperCase();
    if (raw.includes('+')) operation = '+';
    else if (raw.includes('-') || raw.includes('−') || raw.includes('–')) operation = '-';
    else if (raw.includes('*') || raw.includes('X') || raw.includes('×')) operation = '*';
    else if (raw.includes('/') || raw.includes('÷')) operation = '/';
  }

  if (parsedTarget === null) {
    return {
      target: null,
      operation: operation !== 'none' ? operation : 'none',
      confidence: 0,
      rawString: `${operation !== 'none' ? operation : ''}${numericDigits}`,
      isValid: false,
      validationReason: 'No digits detected'
    };
  }

  // Mathematical bounds validation
  const validation = validateCageMath(parsedTarget, operation, numCells, gridSize);

  return {
    target: validation.valid ? parsedTarget : null,
    operation: validation.valid ? operation : 'none',
    confidence: validation.valid ? (operation !== 'none' ? 95 : 75) : 0,
    rawString: `${operation !== 'none' ? operation : ''}${parsedTarget}`,
    isValid: validation.valid,
    validationReason: validation.reason
  };
}

/**
 * Validates whether a target and operation are mathematically possible for an N-cell cage in an SxS KenKen puzzle.
 */
export function validateCageMath(
  target: number,
  operation: Operation,
  numCells: number,
  gridSize: number
): { valid: boolean; reason?: string } {
  if (target <= 0) {
    return { valid: false, reason: 'Target must be a positive integer' };
  }

  if (numCells === 1) {
    if (target < 1 || target > gridSize) {
      return { valid: false, reason: `Single cell target ${target} out of range 1..${gridSize}` };
    }
    return { valid: true };
  }

  if (operation === '+') {
    const minSum = numCells * 1;
    const maxSum = numCells * gridSize;
    if (target < minSum || target > maxSum) {
      return { valid: false, reason: `Addition target ${target} impossible for ${numCells} cells (range: ${minSum}..${maxSum})` };
    }
    return { valid: true };
  }

  if (operation === '*') {
    const minProduct = 1;
    // In an SxS grid, maximum possible product of N cells is gridSize^N
    const maxProduct = Math.pow(gridSize, numCells);
    if (target < minProduct || target > maxProduct) {
      return { valid: false, reason: `Multiplication target ${target} impossible for ${numCells} cells (max: ${maxProduct})` };
    }
    return { valid: true };
  }

  if (operation === '-') {
    // In standard KenKen, subtraction cages are almost always 2 cells: a - b = target
    // Max difference in an SxS grid is (gridSize - 1)
    if (numCells === 2 && (target < 1 || target >= gridSize)) {
      return { valid: false, reason: `Subtraction target ${target} out of bounds for 2 cells (max: ${gridSize - 1})` };
    }
    return { valid: true };
  }

  if (operation === '/') {
    // In standard KenKen, division cages are almost always 2 cells: a / b = target
    // Max quotient in an SxS grid is gridSize (e.g. 6 / 1 = 6)
    if (numCells === 2 && (target < 2 || target > gridSize)) {
      return { valid: false, reason: `Division target ${target} out of bounds (range: 2..${gridSize})` };
    }
    return { valid: true };
  }

  // If no operation is present on a multi-cell cage, check plausible product or sum
  if (operation === 'none' && numCells > 1) {
    const maxProd = Math.pow(gridSize, numCells);
    if (target > maxProd) {
      return { valid: false, reason: `Target ${target} is too large for ${numCells} cells without operator` };
    }
    return { valid: true };
  }

  return { valid: true };
}
