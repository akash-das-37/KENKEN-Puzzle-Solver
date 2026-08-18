declare const cv: any;

/**
 * Removes long straight grid lines and border artifacts using morphological filters
 * while preserving small digit strokes and operator glyphs (+, -, *, /).
 */
export function removeGridAndBorderLines(binaryMat: any): any {
  // Foreground is black (0) in binaryMat, background is white (255)
  let fgMat = new cv.Mat();
  cv.bitwise_not(binaryMat, fgMat);

  const w = binaryMat.cols;
  const h = binaryMat.rows;

  // 1. Detect horizontal lines (width >> height, e.g. spanning > 55% of ROI width)
  const hKernelSize = Math.max(15, Math.floor(w * 0.45));
  let hKernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(hKernelSize, 1));
  let hLines = new cv.Mat();
  cv.morphologyEx(fgMat, hLines, cv.MORPH_OPEN, hKernel);
  hKernel.delete();

  // 2. Detect vertical lines (height >> width, e.g. spanning > 55% of ROI height)
  const vKernelSize = Math.max(15, Math.floor(h * 0.45));
  let vKernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(1, vKernelSize));
  let vLines = new cv.Mat();
  cv.morphologyEx(fgMat, vLines, cv.MORPH_OPEN, vKernel);
  vKernel.delete();

  // Combine detected long lines
  let allLines = new cv.Mat();
  cv.bitwise_or(hLines, vLines, allLines);
  hLines.delete();
  vLines.delete();

  // Dilate lines slightly to cover anti-aliasing
  let dilateKernel = cv.Mat.ones(2, 2, cv.CV_8U);
  cv.dilate(allLines, allLines, dilateKernel);
  dilateKernel.delete();

  // Erase detected long lines from foreground
  let cleanedFg = new cv.Mat();
  cv.subtract(fgMat, allLines, cleanedFg);
  allLines.delete();
  fgMat.delete();

  // Invert back: Text is black (0), background is white (255)
  let cleanedBinary = new cv.Mat();
  cv.bitwise_not(cleanedFg, cleanedBinary);
  cleanedFg.delete();

  return cleanedBinary;
}
