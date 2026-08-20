declare const cv: any;

export interface GridGeometry {
  size: number;
  confidence: number;
  cellW: number;
  cellH: number;
}

export function detectGridGeometry(grayMat: any, threshMat: any): GridGeometry {
  const width = grayMat.cols;
  const height = grayMat.rows;
  
  // Use Hough Lines to find all vertical and horizontal lines
  let lines = new cv.Mat();
  cv.HoughLinesP(threshMat, lines, 1, Math.PI / 180, 50, width / 3, 10);
  
  const verticalXs: number[] = [];
  const horizontalYs: number[] = [];

  for (let i = 0; i < lines.rows; ++i) {
    let x1 = lines.data32S[i * 4];
    let y1 = lines.data32S[i * 4 + 1];
    let x2 = lines.data32S[i * 4 + 2];
    let y2 = lines.data32S[i * 4 + 3];
    
    const angle = Math.abs(Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI);
    
    if (angle > 80 && angle < 100) {
      // vertical line
      verticalXs.push((x1 + x2) / 2);
    } else if (angle < 10 || angle > 170) {
      // horizontal line
      horizontalYs.push((y1 + y2) / 2);
    }
  }
  lines.delete();

  // Helper to cluster lines that are very close to each other
  const clusterLines = (points: number[], maxDist: number) => {
    points.sort((a, b) => a - b);
    const clusters: number[] = [];
    if (points.length === 0) return clusters;
    
    let currentClusterSum = points[0];
    let currentClusterCount = 1;
    
    for (let i = 1; i < points.length; i++) {
      if (points[i] - (currentClusterSum / currentClusterCount) < maxDist) {
        currentClusterSum += points[i];
        currentClusterCount++;
      } else {
        clusters.push(currentClusterSum / currentClusterCount);
        currentClusterSum = points[i];
        currentClusterCount = 1;
      }
    }
    clusters.push(currentClusterSum / currentClusterCount);
    return clusters;
  };

  // We expect grid lines to be spaced by cell width/height, max dist to cluster is cell / 3
  // Since we don't know cell width, we guess based on 6x6 max.
  const clusterDist = Math.min(width, height) / 8; 

  const vClusters = clusterLines(verticalXs, clusterDist);
  const hClusters = clusterLines(horizontalYs, clusterDist);

  let numCols = vClusters.length - 1;
  let numRows = hClusters.length - 1;

  let size = 4;
  let confidence = 50;

  // Support grid sizes 3x3 up to 9x9
  if (numCols === numRows && numCols >= 3 && numCols <= 9) {
    size = numCols;
    confidence = 95;
  } else if (numCols >= 3 && numCols <= 9 && (numRows < 3 || numRows > 9)) {
    size = numCols;
    confidence = 80;
  } else if (numRows >= 3 && numRows <= 9 && (numCols < 3 || numCols > 9)) {
    size = numRows;
    confidence = 80;
  } else {
    // Fallback heuristic: Try to find common spacing
    const spacing = vClusters.length >= 2 ? (vClusters[vClusters.length - 1] - vClusters[0]) / (vClusters.length - 1) : width / 4;
    const estCols = Math.round(width / spacing);
    if (estCols >= 3 && estCols <= 9) {
       size = estCols;
       confidence = 75;
    } else {
       // Deep fallback
       size = (numCols === 3 || numRows === 3) ? 3 : 4;
       confidence = 45;
    }
  }

  const cellW = width / size;
  const cellH = height / size;

  return { size, confidence, cellW, cellH };
}
