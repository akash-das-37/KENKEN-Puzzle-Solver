import { removeGridAndBorderLines } from './lineRemoval';

declare const cv: any;

export interface PreprocessingVariant {
  name: string;
  binaryMat: any; // Black text (0) on White background (255)
  dataUrl: string;
}

export interface LabelCropResult {
  cropWidthPercent: number;
  cropHeightPercent: number;
  originalCropDataUrl: string;
  variants: PreprocessingVariant[];
  cleanGrayMat: any;
  hasContent: boolean;
  isBrightBackground: boolean;
}

/**
 * Preprocesses a cage label with multi-crop extraction and 5 distinct image processing variants:
 * - Dilated HSV Green removal
 * - Morphological grid line removal
 * - 4x Cubic Upscaling
 * - Otsu, Adaptive, Contrast Stretched, and Sharpened variants
 */
export function preprocessLabelCrop(
  colorMat: any,
  cellR: number,
  cellC: number,
  cellW: number,
  cellH: number,
  cropWPercent: number = 0.75,
  cropHPercent: number = 0.42
): LabelCropResult {
  const imgW = colorMat.cols;
  const imgH = colorMat.rows;

  const startX = Math.round(cellC * cellW + cellW * 0.02);
  const startY = Math.round(cellR * cellH + cellH * 0.02);
  const roiW = Math.round(cellW * cropWPercent);
  const roiH = Math.round(cellH * cropHPercent);

  const clampedX = Math.max(0, Math.min(startX, imgW - 1));
  const clampedY = Math.max(0, Math.min(startY, imgH - 1));
  const clampedW = Math.max(1, Math.min(roiW, imgW - clampedX));
  const clampedH = Math.max(1, Math.min(roiH, imgH - clampedY));

  const roiRect = new cv.Rect(clampedX, clampedY, clampedW, clampedH);
  const colorRoi = colorMat.roi(roiRect);

  // Generate original preview dataUrl
  const origCanvas = document.createElement('canvas');
  cv.imshow(origCanvas, colorRoi);
  const originalCropDataUrl = origCanvas.toDataURL('image/png');

  // 1. Dilated HSV Green Masking
  let hsvRoi = new cv.Mat();
  cv.cvtColor(colorRoi, hsvRoi, cv.COLOR_RGBA2RGB);
  let hsv = new cv.Mat();
  cv.cvtColor(hsvRoi, hsv, cv.COLOR_RGB2HSV);
  hsvRoi.delete();

  let lowGreen = new cv.Mat(hsv.rows, hsv.cols, hsv.type(), [30, 30, 30, 0]);
  let highGreen = new cv.Mat(hsv.rows, hsv.cols, hsv.type(), [95, 255, 255, 255]);
  let greenMask = new cv.Mat();
  cv.inRange(hsv, lowGreen, highGreen, greenMask);
  lowGreen.delete();
  highGreen.delete();
  hsv.delete();

  let dilateKernel = cv.Mat.ones(3, 3, cv.CV_8U);
  cv.dilate(greenMask, greenMask, dilateKernel);
  dilateKernel.delete();

  // 2. Grayscale & Background Replacement
  let grayRoi = new cv.Mat();
  cv.cvtColor(colorRoi, grayRoi, cv.COLOR_RGBA2GRAY);
  colorRoi.delete();

  let totalLuma = 0;
  let nonGreenCount = 0;
  for (let r = 0; r < grayRoi.rows; r++) {
    for (let c = 0; c < grayRoi.cols; c++) {
      if (greenMask.ucharPtr(r, c)[0] === 0) {
        totalLuma += grayRoi.ucharPtr(r, c)[0];
        nonGreenCount++;
      }
    }
  }
  const avgBgLuma = nonGreenCount > 0 ? Math.round(totalLuma / nonGreenCount) : 30;

  for (let r = 0; r < grayRoi.rows; r++) {
    for (let c = 0; c < grayRoi.cols; c++) {
      if (greenMask.ucharPtr(r, c)[0] > 0) {
        grayRoi.ucharPtr(r, c)[0] = avgBgLuma;
      }
    }
  }
  greenMask.delete();

  // 3. 4x Upscaling with INTER_CUBIC
  let scaledGray = new cv.Mat();
  cv.resize(grayRoi, scaledGray, new cv.Size(0, 0), 4, 4, cv.INTER_CUBIC);
  grayRoi.delete();

  const isBrightBackground = avgBgLuma > 128;
  const variants: PreprocessingVariant[] = [];

  // Helper to convert Mat to dataUrl
  const matToDataUrl = (mat: any): string => {
    const canvas = document.createElement('canvas');
    cv.imshow(canvas, mat);
    return canvas.toDataURL('image/png');
  };

  // --- Variant A: Otsu Thresholding + Line Removal ---
  let otsuMat = new cv.Mat();
  if (isBrightBackground) {
    cv.threshold(scaledGray, otsuMat, 0, 255, cv.THRESH_BINARY | cv.THRESH_OTSU);
  } else {
    cv.threshold(scaledGray, otsuMat, 0, 255, cv.THRESH_BINARY_INV | cv.THRESH_OTSU);
  }
  let cleanOtsu = removeGridAndBorderLines(otsuMat);
  otsuMat.delete();
  variants.push({
    name: 'Otsu + Line Removal',
    binaryMat: cleanOtsu,
    dataUrl: matToDataUrl(cleanOtsu)
  });

  // --- Variant B: Adaptive Gaussian Thresholding ---
  let adaptMat = new cv.Mat();
  const adaptType = isBrightBackground ? cv.THRESH_BINARY : cv.THRESH_BINARY_INV;
  cv.adaptiveThreshold(scaledGray, adaptMat, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, adaptType, 17, 4);
  let cleanAdapt = removeGridAndBorderLines(adaptMat);
  adaptMat.delete();
  variants.push({
    name: 'Adaptive Gaussian',
    binaryMat: cleanAdapt,
    dataUrl: matToDataUrl(cleanAdapt)
  });

  // --- Variant C: Contrast Stretched Threshold ---
  let stretched = new cv.Mat();
  cv.normalize(scaledGray, stretched, 0, 255, cv.NORM_MINMAX);
  let stretchThresh = new cv.Mat();
  if (isBrightBackground) {
    cv.threshold(stretched, stretchThresh, 120, 255, cv.THRESH_BINARY);
  } else {
    cv.threshold(stretched, stretchThresh, 120, 255, cv.THRESH_BINARY_INV);
  }
  stretched.delete();
  let cleanStretch = removeGridAndBorderLines(stretchThresh);
  stretchThresh.delete();
  variants.push({
    name: 'Contrast Stretched',
    binaryMat: cleanStretch,
    dataUrl: matToDataUrl(cleanStretch)
  });

  // --- Variant D: Sharpened + Threshold ---
  let blur = new cv.Mat();
  cv.GaussianBlur(scaledGray, blur, new cv.Size(0, 0), 3);
  let sharp = new cv.Mat();
  cv.addWeighted(scaledGray, 1.5, blur, -0.5, 0, sharp);
  blur.delete();
  let sharpThresh = new cv.Mat();
  if (isBrightBackground) {
    cv.threshold(sharp, sharpThresh, 0, 255, cv.THRESH_BINARY | cv.THRESH_OTSU);
  } else {
    cv.threshold(sharp, sharpThresh, 0, 255, cv.THRESH_BINARY_INV | cv.THRESH_OTSU);
  }
  sharp.delete();
  let cleanSharp = removeGridAndBorderLines(sharpThresh);
  sharpThresh.delete();
  variants.push({
    name: 'Sharpened Otsu',
    binaryMat: cleanSharp,
    dataUrl: matToDataUrl(cleanSharp)
  });

  // Check if primary binary mat contains character pixels
  let fgPixels = 0;
  const primaryMat = variants[0].binaryMat;
  for (let r = 0; r < primaryMat.rows; r++) {
    for (let c = 0; c < primaryMat.cols; c++) {
      if (primaryMat.ucharPtr(r, c)[0] === 0) fgPixels++;
    }
  }

  return {
    cropWidthPercent: cropWPercent,
    cropHeightPercent: cropHPercent,
    originalCropDataUrl,
    variants,
    cleanGrayMat: scaledGray,
    hasContent: fgPixels > 25,
    isBrightBackground
  };
}
