# 🧠 KenKen Engine Architecture

This document provides a technical deep-dive into the two core subsystems of the application:
1. **The In-Browser Computer Vision & OCR Ensemble Pipeline** (`src/engine/cv/`)
2. **The Exact Constraint Satisfaction & MRV Solver** (`src/engine/kenkenSolver.ts`)

---

## 1. Computer Vision & Recognition Subsystem

The CV engine processes raw user images through a 4-stage pipeline that eliminates image noise and resolves ambiguous character readings.

```
Raw Image ──> [Region Detector] ──> [Grid Geometry] ──> [Cage Detector] ──> [Label Ensemble]
                                                                                   │
                               ┌───────────────────────────────────────────────────┘
                               ▼
        ┌─────────────────────────────────────────────┐
        │ 1. Dilated HSV Green Line Masking           │
        │ 2. Morphological Long-Line Filtering        │
        │ 3. 4x Bicubic Interpolation                 │
        │ 4. 4 Parallel Binarization Variants         │
        └──────────────┬──────────────────────────────┘
                       │
         ┌─────────────┴─────────────┐
         ▼                           ▼
  [Operator CV]               [Digit Ensemble]
  • Diagonal Cross (×)        • Tesseract PSM 7 / 8
  • Center Cross (+)          • Strictly '0-9'
  • Horizontal Bar (-)        • Multi-variant voting
  • Strict 2-Cell Slash (÷)   • Blanked Operator ROI
         │                           │
         └─────────────┬─────────────┘
                       ▼
         [Mathematical Feasibility Filter]
         • Factorization into {1..N}
         • Integer partition bound checks
         • Auto-correction (e.g. ×1120 -> ×120)
```

### Module Breakdown

| Module | File | Purpose |
| :--- | :--- | :--- |
| **Puzzle Region Detector** | `puzzleRegionDetector.ts` | Detects puzzle outer quad contour, applies 4-point perspective warp, and normalizes aspect ratio. |
| **Grid Geometry Detector** | `gridGeometryDetector.ts` | Runs Hough Line Transform and clusters parallel lines to classify grid size ($4 \times 4$, $5 \times 5$, $6 \times 6$). |
| **Cage Detector** | `cageDetector.ts` | Evaluates gradient profiles across cell borders and runs Disjoint-Set BFS to group connected cells into cages. |
| **Line Removal** | `lineRemoval.ts` | Erases long horizontal ($w \gg h$) and vertical ($h \gg w$) lines using morphological rectangular structuring elements. |
| **Label Preprocessor** | `labelPreprocessor.ts` | Dilates green cage lines in HSV ($H \in [30, 95]$), scales 4× via `cv.INTER_CUBIC`, and produces 4 binarization variants. |
| **Operator Classifier** | `operatorClassifier.ts` | Classifies operator glyph shapes using geometric crossing checks without calling OCR. |
| **Digit Recognizer** | `digitRecognizer.ts` | Runs Tesseract.js with `tessedit_char_whitelist: '0123456789'` across `PSM 7` and `PSM 8`. |
| **Mathematical Feasibility** | `mathFeasibility.ts` | Validates products, sums, differences, quotients against Latin Square constraints. |
| **Global Label Resolver** | `globalLabelResolver.ts` | Evaluates ambiguous candidate combinations against the full puzzle solver to auto-promote consistent assignments. |

---

## 2. Operator Geometric Stroke Analysis

Instead of relying on general-purpose OCR for arithmetic symbols, `operatorClassifier.ts` evaluates geometric stroke properties:

### 1. Multiplication `×` / `x` / `*`
- Scans two diagonal vectors ($/$ and $\backslash$) connecting opposite corners.
- Calculates diagonal hit ratio $\text{Ratio} = \frac{\text{diag}_1 + \text{diag}_2}{2 \times N}$.
- Validates that aspect ratio $\in [0.65, 1.45]$.
- **Effect:** Completely prevents `×2592` from being mistaken for `÷2592`.

### 2. Plus `+`
- Detects horizontal centerline density and vertical centerline density intersecting at $(\frac{w}{2}, \frac{h}{2})$.
- Measures 4-corner pixel density to differentiate `+` from closed glyphs like `0` or `8`.

### 3. Minus `-`
- Validates high horizontal centerline density ($> 60\%$) with low vertical density and aspect ratio $\ge 1.4$.
- Penalizes minus if cage has $> 2$ cells.

### 4. Division `÷` / `/`
- Strictly requires cage to have **exactly 2 cells**.
- Detects diagonal slash or horizontal center bar with top/bottom dots.

---

## 3. Mathematical Feasibility & Self-Correction

`mathFeasibility.ts` checks number-theoretical feasibility for every candidate pair $(op, target)$:

```typescript
isProductFeasible(target: number, cells: Cell[], gridSize: number): boolean
```
1. **Prime Factor Test:** If $target$ contains any prime factor $p > gridSize$, the candidate is immediately rejected (e.g. $1120 = 2^5 \cdot 5 \cdot 7 \implies 7 > 6$, rejected).
2. **Row/Column Alignment:** Detects cells within the cage that share a row or column and ensures they receive distinct values.
3. **Partition Search:** Performs a pruned recursive backtrack to verify at least one valid factor combination exists in $\{1..\text{gridSize}\}$.

---

## 4. The KenKen Constraint Solver

`kenkenSolver.ts` models KenKen as a Constraint Satisfaction Problem (CSP):

1. **Pre-Computed Cage Permutations:** For every cage, all valid value permutations satisfying the cage's operator and target are pre-generated and stored as a candidate list.
2. **Minimum Remaining Values (MRV):** Backtracking prioritizes the cell with the smallest domain size (fewest valid candidate numbers).
3. **Forward Checking:** As values are placed:
   - Row and column bitmasks prune domains for all peers in the same row/column.
   - Cage permutation sets prune partially filled cages.
4. **Validation Double-Check:** Once a grid is completed, `validateSolution()` independently re-verifies all Latin square rows/columns and cage arithmetic.
