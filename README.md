# 🧩 KenKen Solver

An intelligent, 100% local, in-browser **KenKen Puzzle Recognition & Mathematical Solver** powered by OpenCV.js, Tesseract.js, React 19, and TypeScript.

🔗 **Live Demo:** [https://kenken-solver.vercel.app](https://kenken-solver.vercel.app)  
📦 **Repository:** [https://github.com/akash-das-37/KENKEN-Puzzle-Solver](https://github.com/akash-das-37/KENKEN-Puzzle-Solver)

---

## 🌟 Key Highlights

- **🔒 100% In-Browser & Local:** Zero cloud AI, zero external APIs, zero server dependency. All computer vision, optical character recognition, and constraint-satisfaction solving run entirely inside the client's browser.
- **👁️ Separated Operator CV & Digit Ensemble:** Operators (`+`, `-`, `×`, `÷`) are classified using geometric stroke and crossing analysis in OpenCV. Digits are extracted using a multi-pass Tesseract.js ensemble strictly whitelisted to `0123456789`.
- **🧠 Self-Correcting Mathematical Filter:** Incorporates KenKen number theory (prime factorization, integer partitions, row/col duplicate constraints) to automatically eliminate OCR noise (e.g. self-correcting `×1120` $\rightarrow$ `×120` and `÷2592` $\rightarrow$ `×2592`).
- **⚡ Fast 1-Click Verification UI:** Displays live confidence ratings, enlarged original crop previews, and one-click candidate selection pills.
- **🎯 Exact MRV Backtracking Solver:** Employs Minimum Remaining Values (MRV) heuristic with pre-computed cage permutations, bitmask domain pruning, and Latin square constraint propagation.

---

## 🏗️ Architecture & Workflow

```
                             USER IMAGE UPLOAD / CAMERA
                                         │
                                         ▼
                     ┌───────────────────────────────────────┐
                     │     1. PUZZLE REGION DETECTION       │
                     │  • Contour detection & Perspective    │
                     │  • Aspect ratio normalization         │
                     └───────────────────┬───────────────────┘
                                         │
                                         ▼
                     ┌───────────────────────────────────────┐
                     │      2. GRID GEOMETRY EXTRACTION      │
                     │  • Hough Line Transform & Clustering  │
                     │  • Dimension detection (4x4, 5x5, 6x6)│
                     └───────────────────┬───────────────────┘
                                         │
                                         ▼
                     ┌───────────────────────────────────────┐
                     │       3. CAGE BORDER SEGMENTATION     │
                     │  • Cell-border intensity thresholding │
                     │  • Disjoint-Set / BFS cage grouping   │
                     └───────────────────┬───────────────────┘
                                         │
                                         ▼
                     ┌───────────────────────────────────────┐
                     │    4. LABEL ROI ENSEMBLE PIPELINE     │
                     │  • Dilated HSV Green Line Removal     │
                     │  • Morphological Line Filtering       │
                     │  • 4x Bicubic Upscaling & 4 Variants  │
                     └─────────┬───────────────────┬─────────┘
                               │                   │
                ┌──────────────┴────┐         ┌────┴──────────────┐
                │   OPERATOR CV     │         │   DIGIT ENSEMBLE  │
                │ Shape, Diagonals, │         │ Tesseract PSM 7/8 │
                │ Center-crossings  │         │ Whitelist: 0-9    │
                └──────────────┬────┘         └────┬──────────────┘
                               │                   │
                               └─────────┬─────────┘
                                         │
                                         ▼
                     ┌───────────────────────────────────────┐
                     │     5. MATHEMATICAL FEASIBILITY       │
                     │  • Prime factor domain bounds         │
                     │  • Multi-cell division disqualifier   │
                     │  • Candidate ranking & auto-resolve   │
                     └───────────────────┬───────────────────┘
                                         │
                                         ▼
                     ┌───────────────────────────────────────┐
                     │     6. INTERACTIVE VERIFICATION UI    │
                     │  • Live 5-factor confidence ratings   │
                     │  • 1-Click Candidate Picker + Enter   │
                     │  • Manual edit override locking       │
                     └───────────────────┬───────────────────┘
                                         │
                                         ▼
                     ┌───────────────────────────────────────┐
                     │       7. MRV BACKTRACKING SOLVER      │
                     │  • Pre-computed cage permutations     │
                     │  • Forward checking & conflict checks │
                     │  • Verified Latin Square Solution     │
                     └───────────────────────────────────────┘
```

---

## 🔬 How It Works (Step-by-Step)

### 1. Grid & Cage Segmentation
1. **Puzzle Cropping:** OpenCV.js finds the largest rectangular contour in the input image and warps it to a square matrix.
2. **Hough Line Analysis:** Detects horizontal and vertical grid lines, automatically classifying the puzzle dimension ($4 \times 4$, $5 \times 5$, or $6 \times 6$).
3. **Cage Grouping:** Analyzes boundary edges between neighboring cells to group orthogonally connected cells into discrete mathematical cages.

### 2. Specialized Label Preprocessing
- **Dilated HSV Green Removal:** Neon green cage borders are isolated in HSV color space ($H \in [30, 95]$) and dilated by 3px before grayscale conversion.
- **Morphological Line Stripping:** Horizontal ($w \gg h$) and vertical ($h \gg w$) structuring elements erase cell boundary lines without touching character strokes.
- **Multi-Variant Binarization:** Creates 4 parallel image variants (Otsu, Adaptive Gaussian, Contrast Stretched, Sharpened) on 4× bicubic upscaled crops.

### 3. Independent Operator & Digit Recognition
- **Operator Classification (`operatorClassifier.ts`):** Evaluates diagonal stroke crossings ($/$ and $\backslash$) for `×`, perpendicular center intersections for `+`, single horizontal bars for `-`, and 2-cell slashes for `÷`.
- **Digit OCR (`digitRecognizer.ts`):** Blanks out the operator glyph region and feeds clean numeric images into Tesseract.js across `PSM 7` (single line) and `PSM 8` (single word).

### 4. KenKen Mathematical Filtering (`mathFeasibility.ts`)
- **Product Factorization:** Ensures candidate target $T$ can factor into $K$ integers in $\{1..\text{size}\}$ without duplicate values in the same row/column.
- **Operator Incompatibility Elimination:** Automatically rejects subtraction (`-`) or division (`÷`) for cages containing $>2$ cells.
- **Candidate Self-Correction:** Automatically mutates noisy OCR strings (e.g. `×1120` $\rightarrow$ `×120`) and selects the top mathematically plausible interpretation.

### 5. High-Speed Solver Engine (`kenkenSolver.ts`)
- Pre-generates all valid permutations for each cage.
- Applies MRV (Minimum Remaining Values) heuristic to select the most constrained cell first.
- Propagates row and column Latin Square constraints to find the unique solution in milliseconds.

---

## 📂 Project Structure

```
kenken-solver/
├── public/                  # Static assets & icons
├── src/
│   ├── components/
│   │   └── KenKenGrid.tsx   # Interactive puzzle grid & 1-click candidate editor
│   ├── engine/
│   │   ├── cv/
│   │   │   ├── cageDetector.ts         # Cell border and cage segmentation
│   │   │   ├── digitRecognizer.ts      # Multi-variant Tesseract digit ensemble
│   │   │   ├── globalLabelResolver.ts  # Constraint satisfaction auto-resolver
│   │   │   ├── gridGeometryDetector.ts # Hough line grid detection
│   │   │   ├── labelCandidateEngine.ts # Candidate ranking & scoring
│   │   │   ├── labelEnsemble.ts        # Pipeline orchestrator per cage
│   │   │   ├── labelPreprocessor.ts    # HSV green removal & 4x scaling
│   │   │   ├── lineRemoval.ts          # Morphological grid line removal
│   │   │   ├── mathFeasibility.ts      # KenKen factorization & partition rules
│   │   │   ├── operatorClassifier.ts   # Geometric CV operator stroke analysis
│   │   │   ├── puzzleRegionDetector.ts # Perspective warp & puzzle crop
│   │   │   └── puzzleValidator.ts      # BFS connectivity & coverage checks
│   │   ├── gridUtils.ts                # Edge & cage conversion utilities
│   │   ├── imageProcessor.ts           # Main 4-stage CV coordinator
│   │   ├── kenkenSolver.ts             # MRV backtracking solver engine
│   │   └── types.ts                    # TypeScript domain definitions
│   ├── App.tsx                         # Main SPA controller & views
│   ├── App.css                         # UI styles & dark theme
│   ├── index.css                       # Global design system tokens
│   └── main.tsx                        # React application bootstrap
├── index.html                          # HTML entry point with OpenCV.js CDN
├── package.json                        # Dependencies & build scripts
├── tsconfig.json                       # TypeScript compiler configuration
├── vercel.json                         # Vercel SPA deployment configuration
└── vite.config.ts                      # Vite build configuration
```

---

## 🚀 Getting Started

### Prerequisites
- Node.js (v18.0 or higher)
- npm or pnpm

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/akash-das-37/KENKEN-Puzzle-Solver.git
   cd KENKEN-Puzzle-Solver
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:5173](http://localhost:5173) in your browser.

4. **Build for production:**
   ```bash
   npm run build
   ```

---

## ⌨️ Shortcuts & UX

- **1-Click Candidate Selection:** Click any cage label to open the review modal and choose from mathematically ranked suggestions.
- <kbd>Enter</kbd>: Instantly saves the entered target number and closes the editor.
- <kbd>Escape</kbd>: Cancels and dismisses the review modal.
- **✨ Auto-Resolve:** Automatically tests ambiguous candidate interpretations against global Latin square rules to resolve remaining cages.
- **Debug View:** Real-time inspector displaying original crop images, preprocessed binary maps, isolated operator ROIs, and raw OCR candidate scores.

---

## 📄 License

MIT License — open for educational and personal use.
