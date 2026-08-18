declare const cv: any;

export interface RegionResult {
  puzzleMat: any;
  grayMat: any;
  threshMat: any;
  rect: { x: number; y: number; width: number; height: number };
  confidence: number;
}

export function detectPuzzleRegion(src: any): RegionResult {
  let gray = new cv.Mat();
  cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY, 0);
  
  let thresh = new cv.Mat();
  // Using Canny edge detection
  cv.Canny(gray, thresh, 50, 150, 3, false);
  
  // Dilate to connect broken lines
  let M = cv.Mat.ones(3, 3, cv.CV_8U);
  cv.dilate(thresh, thresh, M, new cv.Point(-1, -1), 1, cv.BORDER_CONSTANT, cv.morphologyDefaultBorderValue());

  let contours = new cv.MatVector();
  let hierarchy = new cv.Mat();
  cv.findContours(thresh, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
  
  let maxArea = 0;
  let maxContourIndex = -1;
  for (let i = 0; i < contours.size(); ++i) {
    let cnt = contours.get(i);
    let area = cv.contourArea(cnt);
    if (area > maxArea) {
      maxArea = area;
      maxContourIndex = i;
    }
  }

  if (maxContourIndex === -1 || maxArea < 1000) {
    gray.delete(); thresh.delete(); contours.delete(); hierarchy.delete(); M.delete();
    throw new Error("Could not detect the puzzle grid.");
  }

  let cnt = contours.get(maxContourIndex);
  
  // Here we would ideally use approxPolyDP and getPerspectiveTransform to warp the image.
  // For robustness without assuming perfect squares, we'll start with boundingRect.
  // If we wanted to handle rotation perfectly:
  // let rotatedRect = cv.minAreaRect(cnt); ...
  
  let rect = cv.boundingRect(cnt);
  let puzzleMat = src.roi(rect);
  let grayMat = gray.roi(rect);
  let threshMat = thresh.roi(rect);
  
  // A perfect square board gives us high confidence
  const aspectRatio = rect.width / rect.height;
  const confidence = (aspectRatio >= 0.9 && aspectRatio <= 1.1) ? 98 : 70;

  contours.delete(); hierarchy.delete(); M.delete();
  gray.delete(); thresh.delete();

  return { puzzleMat, grayMat, threshMat, rect, confidence };
}
