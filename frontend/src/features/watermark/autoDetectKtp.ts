import type { NormalizedPoint, QuadCorners } from '@/features/watermark/perspectiveCrop';
import { clampNormalizedPoint } from '@/features/watermark/perspectiveCrop';
import { clearCanvasMemory, type DecodedImage } from '@/features/watermark/renderWatermark';

const DETECT_MAX_DIM = 320;
const KTP_ASPECT = 85.6 / 53.98;

interface PixelPoint {
  x: number;
  y: number;
}

function orderCorners(points: PixelPoint[]): [PixelPoint, PixelPoint, PixelPoint, PixelPoint] {
  // TL: x+y terkecil, BR: x+y terbesar, TR: x-y terbesar, BL: x-y terkecil
  let tl = points[0];
  let br = points[0];
  let tr = points[0];
  let bl = points[0];

  for (const p of points) {
    const sum = p.x + p.y;
    const diff = p.x - p.y;
    if (sum < tl.x + tl.y) tl = p;
    if (sum > br.x + br.y) br = p;
    if (diff > tr.x - tr.y) tr = p;
    if (diff < bl.x - bl.y) bl = p;
  }

  return [tl, tr, br, bl];
}

function quadArea(q: [PixelPoint, PixelPoint, PixelPoint, PixelPoint]): number {
  let area = 0;
  for (let i = 0; i < 4; i += 1) {
    const a = q[i];
    const b = q[(i + 1) % 4];
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) * 0.5;
}

function isConvexQuad(q: [PixelPoint, PixelPoint, PixelPoint, PixelPoint]): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i += 1) {
    const a = q[i];
    const b = q[(i + 1) % 4];
    const c = q[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-4) return false;
    const curSign = cross > 0 ? 1 : -1;
    if (sign === 0) sign = curSign;
    else if (sign !== curSign) return false;
  }
  return true;
}

function computeConvexHull(points: PixelPoint[]): PixelPoint[] {
  if (points.length <= 3) return points;
  const sorted = [...points].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));

  const cross = (o: PixelPoint, a: PixelPoint, b: PixelPoint) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: PixelPoint[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }

  const upper: PixelPoint[] = [];
  for (let i = sorted.length - 1; i >= 0; i -= 1) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }

  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function perpendicularDistance(p: PixelPoint, a: PixelPoint, b: PixelPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return Math.hypot(p.x - a.x, p.y - a.y);
  return Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / len;
}

function scoreQuadCandidate(
  quad: [PixelPoint, PixelPoint, PixelPoint, PixelPoint],
  imgW: number,
  imgH: number,
): number {
  if (!isConvexQuad(quad)) return -1;
  const area = quadArea(quad);
  const imgArea = imgW * imgH;
  const areaRatio = area / imgArea;

  // Abaikan objek terlalu kecil atau seluruh tepi foto
  if (areaRatio < 0.12 || areaRatio > 0.96) return -1;

  const topW = Math.hypot(quad[1].x - quad[0].x, quad[1].y - quad[0].y);
  const botW = Math.hypot(quad[2].x - quad[3].x, quad[2].y - quad[3].y);
  const leftH = Math.hypot(quad[3].x - quad[0].x, quad[3].y - quad[0].y);
  const rightH = Math.hypot(quad[2].x - quad[1].x, quad[2].y - quad[1].y);

  const avgW = (topW + botW) * 0.5;
  const avgH = (leftH + rightH) * 0.5;
  if (avgW < 20 || avgH < 20) return -1;

  // Cek kemiripan rasio sisi berseberangan (perspektif wajar)
  const wBalance = Math.min(topW, botW) / Math.max(topW, botW);
  const hBalance = Math.min(leftH, rightH) / Math.max(leftH, rightH);
  if (wBalance < 0.5 || hBalance < 0.5) return -1;

  const aspect = Math.max(avgW, avgH) / Math.min(avgW, avgH);
  const aspectDist = Math.abs(aspect - KTP_ASPECT);
  const aspectScore = Math.max(0, 1 - aspectDist / 1.2);

  // Beri bobot kombinasi luas, rasio KTP, dan keseimbangan sisi
  return areaRatio * 0.5 + aspectScore * 0.35 + (wBalance + hBalance) * 0.075;
}

/**
 * Cari 4 titik sudut paling menyerupai kartu KTP / dokumen dari sekumpulan titik tepi
 * dengan memilih 4 sudut ekstrem pada convex hull lalu membandingkan dengan
 * pendekatan diagonal dan bounding ekstrem.
 */
function approximateQuadFromHull(
  hull: PixelPoint[],
  w: number,
  h: number,
): [PixelPoint, PixelPoint, PixelPoint, PixelPoint] | null {
  if (hull.length < 4) return null;

  // Kandidat 1: 4 titik ekstrem berdasarkan x+y dan x-y
  const extremal = orderCorners(hull);

  // Kandidat 2: cari 4 titik paling jauh secara bertahap (maks jarak diagonal)
  let pA = hull[0];
  let pB = hull[0];
  let maxDist = -1;
  for (let i = 0; i < hull.length; i += 1) {
    for (let j = i + 1; j < hull.length; j += 1) {
      const d = Math.hypot(hull[i].x - hull[j].x, hull[i].y - hull[j].y);
      if (d > maxDist) {
        maxDist = d;
        pA = hull[i];
        pB = hull[j];
      }
    }
  }

  let pC = pA;
  let maxLeft = -1;
  let pD = pA;
  let maxRight = -1;
  for (const p of hull) {
    const cross = (pB.x - pA.x) * (p.y - pA.y) - (pB.y - pA.y) * (p.x - pA.x);
    const d = perpendicularDistance(p, pA, pB);
    if (cross > 0 && d > maxLeft) {
      maxLeft = d;
      pC = p;
    } else if (cross < 0 && d > maxRight) {
      maxRight = d;
      pD = p;
    }
  }

  const diagQuad = orderCorners([pA, pB, pC, pD]);

  const candidates = [extremal, diagQuad];
  let best: [PixelPoint, PixelPoint, PixelPoint, PixelPoint] | null = null;
  let bestScore = -1;

  for (const c of candidates) {
    const s = scoreQuadCandidate(c, w, h);
    if (s > bestScore) {
      bestScore = s;
      best = c;
    }
  }

  return bestScore >= 0.32 ? best : null;
}

function otsuThreshold(hist: Int32Array, total: number): number {
  let sum = 0;
  for (let i = 0; i < 256; i += 1) sum += i * hist[i];

  let sumB = 0;
  let wB = 0;
  let varMax = 0;
  let threshold = 128;

  for (let t = 0; t < 256; t += 1) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;

    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > varMax) {
      varMax = between;
      threshold = t;
    }
  }
  return threshold;
}

/**
 * Deteksi 4 titik sudut KTP / dokumen langsung di browser (100% client-side).
 * Mengembalikan null jika tepi dokumen tidak cukup kontras untuk dideteksi otomatis.
 */
export function detectDocumentCorners(image: DecodedImage): QuadCorners | null {
  const maxSide = Math.max(image.width, image.height);
  const scale = maxSide > DETECT_MAX_DIM ? DETECT_MAX_DIM / maxSide : 1;
  const w = Math.max(48, Math.round(image.width * scale));
  const h = Math.max(48, Math.round(image.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(image.source, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h).data;
  clearCanvasMemory(canvas);

  // 1. Grayscale & histogram
  const gray = new Float32Array(w * h);
  const hist = new Int32Array(256);
  for (let i = 0; i < w * h; i += 1) {
    const p = i * 4;
    const g = 0.299 * imgData[p] + 0.587 * imgData[p + 1] + 0.114 * imgData[p + 2];
    gray[i] = g;
    hist[Math.min(255, Math.max(0, Math.round(g)))] += 1;
  }

  // 2. Box blur 3x3 ringan untuk mengurangi noise tekstur meja
  const smooth = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      let sum = 0;
      for (let ky = -1; ky <= 1; ky += 1) {
        const row = (y + ky) * w;
        sum += gray[row + x - 1] + gray[row + x] + gray[row + x + 1];
      }
      smooth[y * w + x] = sum / 9;
    }
  }

  // Strategi A: Segmentasi terang (efektif untuk KTP di atas meja gelap/kayu)
  const threshold = otsuThreshold(hist, w * h);
  const brightMask = new Uint8Array(w * h);
  const darkMask = new Uint8Array(w * h);
  let brightCount = 0;
  let darkCount = 0;

  for (let i = 0; i < w * h; i += 1) {
    if (smooth[i] >= threshold) {
      brightMask[i] = 1;
      brightCount += 1;
    } else {
      darkMask[i] = 1;
      darkCount += 1;
    }
  }

  const bestMaskCandidate = (mask: Uint8Array, fgCount: number): QuadCorners | null => {
    const fgRatio = fgCount / (w * h);
    if (fgRatio < 0.1 || fgRatio > 0.92) return null;

    // Cari komponen terhubung terbesar yang bukan didominasi pinggir luar foto
    const visited = new Uint8Array(w * h);
    let bestComponentBoundary: PixelPoint[] = [];
    let bestScore = -1;
    const queue = new Int32Array(w * h);

    for (let y = 2; y < h - 2; y += 2) {
      for (let x = 2; x < w - 2; x += 2) {
        const startIdx = y * w + x;
        if (mask[startIdx] === 0 || visited[startIdx]) continue;

        let qHead = 0;
        let qTail = 0;
        queue[qTail++] = startIdx;
        visited[startIdx] = 1;

        let compSize = 0;
        let borderTouches = 0;
        const boundary: PixelPoint[] = [];

        while (qHead < qTail) {
          const idx = queue[qHead++];
          const cx = idx % w;
          const cy = (idx - cx) / w;
          compSize += 1;

          if (cx <= 1 || cy <= 1 || cx >= w - 2 || cy >= h - 2) {
            borderTouches += 1;
          }

          let isEdge = false;
          const neighbors = [idx - 1, idx + 1, idx - w, idx + w];
          for (const nIdx of neighbors) {
            if (nIdx < 0 || nIdx >= w * h) continue;
            if (mask[nIdx] === 0) {
              isEdge = true;
            } else if (!visited[nIdx]) {
              visited[nIdx] = 1;
              queue[qTail++] = nIdx;
            }
          }

          if (isEdge && (boundary.length < 4000 || compSize % 4 === 0)) {
            boundary.push({ x: cx, y: cy });
          }
        }

        const sizeRatio = compSize / (w * h);
        if (sizeRatio < 0.12 || sizeRatio > 0.92) continue;
        // Lewati background yang menyentuh hampir semua pinggir frame
        if (borderTouches > (w + h) * 0.9) continue;

        const score = sizeRatio - borderTouches / ((w + h) * 3);
        if (score > bestScore && boundary.length >= 20) {
          bestScore = score;
          bestComponentBoundary = boundary;
        }
      }
    }

    if (bestComponentBoundary.length < 20) return null;
    const hull = computeConvexHull(bestComponentBoundary);
    const quad = approximateQuadFromHull(hull, w, h);
    if (!quad) return null;

    const toNorm = (p: PixelPoint): NormalizedPoint =>
      clampNormalizedPoint({ x: p.x / w, y: p.y / h });
    return [toNorm(quad[0]), toNorm(quad[1]), toNorm(quad[2]), toNorm(quad[3])];
  };

  // Utamakan objek terang dulu (kartu KTP cenderung lebih terang dari meja)
  const fromBright = bestMaskCandidate(brightMask, brightCount);
  if (fromBright) return fromBright;

  // Fallback objek gelap (mis. KTP di atas kertas putih polos)
  const fromDark = bestMaskCandidate(darkMask, darkCount);
  if (fromDark) return fromDark;

  // Strategi B: Deteksi tepi Sobel sebagai fallback jika pencahayaan tidak merata
  const gradMag = new Float32Array(w * h);
  let sumGrad = 0;
  for (let y = 2; y < h - 2; y += 1) {
    for (let x = 2; x < w - 2; x += 1) {
      const tl = smooth[(y - 1) * w + (x - 1)];
      const tc = smooth[(y - 1) * w + x];
      const tr = smooth[(y - 1) * w + (x + 1)];
      const ml = smooth[y * w + (x - 1)];
      const mr = smooth[y * w + (x + 1)];
      const bl = smooth[(y + 1) * w + (x - 1)];
      const bc = smooth[(y + 1) * w + x];
      const br = smooth[(y + 1) * w + (x + 1)];

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const mag = Math.hypot(gx, gy);
      gradMag[y * w + x] = mag;
      sumGrad += mag;
    }
  }

  const avgGrad = sumGrad / ((w - 4) * (h - 4));
  const edgeThreshold = Math.max(45, avgGrad * 2.4);
  const edgePoints: PixelPoint[] = [];

  for (let y = 3; y < h - 3; y += 2) {
    for (let x = 3; x < w - 3; x += 2) {
      if (gradMag[y * w + x] >= edgeThreshold) {
        edgePoints.push({ x, y });
      }
    }
  }

  if (edgePoints.length < 30) return null;
  const edgeHull = computeConvexHull(edgePoints);
  const edgeQuad = approximateQuadFromHull(edgeHull, w, h);
  if (!edgeQuad) return null;

  const toNorm = (p: PixelPoint): NormalizedPoint =>
    clampNormalizedPoint({ x: p.x / w, y: p.y / h });
  return [toNorm(edgeQuad[0]), toNorm(edgeQuad[1]), toNorm(edgeQuad[2]), toNorm(edgeQuad[3])];
}
