import type { DecodedImage } from '@/features/watermark/renderWatermark';
import { clearCanvasMemory } from '@/features/watermark/renderWatermark';

export interface NormalizedPoint {
  x: number; // 0..1 relatif terhadap lebar gambar
  y: number; // 0..1 relatif terhadap tinggi gambar
}

// Urutan wajib: kiri-atas, kanan-atas, kanan-bawah, kiri-bawah
export type QuadCorners = [
  NormalizedPoint,
  NormalizedPoint,
  NormalizedPoint,
  NormalizedPoint,
];

export type CropAspectPreset = 'ktp' | 'auto';

// Rasio standar kartu KTP / ID-1 (85.60 mm x 53.98 mm)
const KTP_ASPECT_RATIO = 85.6 / 53.98;
const MAX_WARP_DIMENSION = 1800;

export const DEFAULT_CORNERS: QuadCorners = [
  { x: 0.08, y: 0.14 },
  { x: 0.92, y: 0.14 },
  { x: 0.92, y: 0.86 },
  { x: 0.08, y: 0.86 },
];

export function clampNormalizedPoint(point: NormalizedPoint): NormalizedPoint {
  return {
    x: Math.max(0, Math.min(1, point.x)),
    y: Math.max(0, Math.min(1, point.y)),
  };
}

function distance(a: NormalizedPoint, b: NormalizedPoint): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function solveLinearSystem8x8(matrix: number[][], rhs: number[]): number[] | null {
  const n = 8;
  const a = matrix.map((row, i) => [...row, rhs[i]]);

  for (let col = 0; col < n; col += 1) {
    let pivotRow = col;
    let maxAbs = Math.abs(a[col][col]);
    for (let row = col + 1; row < n; row += 1) {
      const val = Math.abs(a[row][col]);
      if (val > maxAbs) {
        maxAbs = val;
        pivotRow = row;
      }
    }

    if (maxAbs < 1e-10) {
      return null;
    }

    if (pivotRow !== col) {
      const tmp = a[col];
      a[col] = a[pivotRow];
      a[pivotRow] = tmp;
    }

    const pivot = a[col][col];
    for (let j = col; j <= n; j += 1) {
      a[col][j] /= pivot;
    }

    for (let row = 0; row < n; row += 1) {
      if (row === col) continue;
      const factor = a[row][col];
      for (let j = col; j <= n; j += 1) {
        a[row][j] -= factor * a[col][j];
      }
    }
  }

  return a.map((row) => row[n]);
}

/**
 * Hitung matriks homography dari koordinat persegi panjang tujuan (dst)
 * ke koordinat quad sumber (src) agar setiap piksel output dapat di-sample langsung.
 */
function computeHomographyDstToSrc(
  dstW: number,
  dstH: number,
  src: QuadCorners,
): number[] | null {
  const dst: QuadCorners = [
    { x: 0, y: 0 },
    { x: dstW, y: 0 },
    { x: dstW, y: dstH },
    { x: 0, y: dstH },
  ];

  const matrix: number[][] = [];
  const rhs: number[] = [];

  for (let i = 0; i < 4; i += 1) {
    const u = dst[i].x;
    const v = dst[i].y;
    const x = src[i].x;
    const y = src[i].y;

    matrix.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    rhs.push(x);

    matrix.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    rhs.push(y);
  }

  const h = solveLinearSystem8x8(matrix, rhs);
  if (!h) return null;
  return [...h, 1];
}

function getSourceImageData(image: DecodedImage): {
  canvas: HTMLCanvasElement;
  data: ImageData;
} {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Browser tidak mendukung canvas 2D.');
  }
  ctx.drawImage(image.source, 0, 0, image.width, image.height);
  const data = ctx.getImageData(0, 0, image.width, image.height);
  return { canvas, data };
}

export function warpPerspectiveFromImage(
  image: DecodedImage,
  corners: QuadCorners,
  aspectPreset: CropAspectPreset,
): DecodedImage {
  const srcPx: QuadCorners = [
    { x: corners[0].x * image.width, y: corners[0].y * image.height },
    { x: corners[1].x * image.width, y: corners[1].y * image.height },
    { x: corners[2].x * image.width, y: corners[2].y * image.height },
    { x: corners[3].x * image.width, y: corners[3].y * image.height },
  ];

  const topWidth = distance(srcPx[0], srcPx[1]);
  const bottomWidth = distance(srcPx[3], srcPx[2]);
  const leftHeight = distance(srcPx[0], srcPx[3]);
  const rightHeight = distance(srcPx[1], srcPx[2]);

  const rawW = Math.max(topWidth, bottomWidth);
  const rawH = Math.max(leftHeight, rightHeight);

  if (rawW < 40 || rawH < 40) {
    throw new Error('Area potongan terlalu kecil. Geser sudut lebih lebar.');
  }

  let outW = Math.round(rawW);
  let outH = Math.round(rawH);

  if (aspectPreset === 'ktp') {
    const isPortrait = rawH > rawW;
    const ratio = isPortrait ? 1 / KTP_ASPECT_RATIO : KTP_ASPECT_RATIO;
    if (outW >= outH) {
      outH = Math.round(outW / ratio);
    } else {
      outW = Math.round(outH * ratio);
    }
  }

  // Batasi dimensi maks agar transformasi perspektif tetap cepat di HP
  const maxSide = Math.max(outW, outH);
  if (maxSide > MAX_WARP_DIMENSION) {
    const factor = MAX_WARP_DIMENSION / maxSide;
    outW = Math.max(64, Math.round(outW * factor));
    outH = Math.max(64, Math.round(outH * factor));
  }

  const h = computeHomographyDstToSrc(outW - 1, outH - 1, srcPx);
  if (!h) {
    throw new Error('Posisi 4 sudut tidak valid. Pastikan tidak saling menyilang.');
  }

  const { canvas: srcCanvas, data: srcImageData } = getSourceImageData(image);
  const srcBuf = srcImageData.data;
  const srcW = image.width;
  const srcH = image.height;
  const maxX = srcW - 1;
  const maxY = srcH - 1;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    clearCanvasMemory(srcCanvas);
    throw new Error('Gagal membuat canvas hasil potongan.');
  }

  const outImageData = outCtx.createImageData(outW, outH);
  const outBuf = outImageData.data;

  const h0 = h[0];
  const h1 = h[1];
  const h2 = h[2];
  const h3 = h[3];
  const h4 = h[4];
  const h5 = h[5];
  const h6 = h[6];
  const h7 = h[7];
  const h8 = h[8];

  for (let y = 0; y < outH; y += 1) {
    const rowOffset = y * outW * 4;
    for (let x = 0; x < outW; x += 1) {
      const denom = h6 * x + h7 * y + h8;
      if (Math.abs(denom) < 1e-8) continue;

      const sx = (h0 * x + h1 * y + h2) / denom;
      const sy = (h3 * x + h4 * y + h5) / denom;

      const dstIdx = rowOffset + x * 4;

      if (sx < 0 || sy < 0 || sx > maxX || sy > maxY) {
        outBuf[dstIdx] = 255;
        outBuf[dstIdx + 1] = 255;
        outBuf[dstIdx + 2] = 255;
        outBuf[dstIdx + 3] = 255;
        continue;
      }

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = x0 < maxX ? x0 + 1 : maxX;
      const y1 = y0 < maxY ? y0 + 1 : maxY;

      const dx = sx - x0;
      const dy = sy - y0;
      const w00 = (1 - dx) * (1 - dy);
      const w10 = dx * (1 - dy);
      const w01 = (1 - dx) * dy;
      const w11 = dx * dy;

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;

      outBuf[dstIdx] = Math.round(
        srcBuf[i00] * w00 + srcBuf[i10] * w10 + srcBuf[i01] * w01 + srcBuf[i11] * w11,
      );
      outBuf[dstIdx + 1] = Math.round(
        srcBuf[i00 + 1] * w00 +
          srcBuf[i10 + 1] * w10 +
          srcBuf[i01 + 1] * w01 +
          srcBuf[i11 + 1] * w11,
      );
      outBuf[dstIdx + 2] = Math.round(
        srcBuf[i00 + 2] * w00 +
          srcBuf[i10 + 2] * w10 +
          srcBuf[i01 + 2] * w01 +
          srcBuf[i11 + 2] * w11,
      );
      outBuf[dstIdx + 3] = 255;
    }
  }

  outCtx.putImageData(outImageData, 0, 0);
  clearCanvasMemory(srcCanvas);

  return {
    source: outCanvas,
    width: outW,
    height: outH,
    dispose: () => {
      clearCanvasMemory(outCanvas);
    },
  };
}

export function rotateDecodedImage90(image: DecodedImage): DecodedImage {
  const outCanvas = document.createElement('canvas');
  outCanvas.width = image.height;
  outCanvas.height = image.width;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Gagal memutar gambar di canvas.');
  }

  ctx.save();
  ctx.translate(outCanvas.width / 2, outCanvas.height / 2);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(image.source, -image.width / 2, -image.height / 2, image.width, image.height);
  ctx.restore();

  return {
    source: outCanvas,
    width: outCanvas.width,
    height: outCanvas.height,
    dispose: () => {
      clearCanvasMemory(outCanvas);
    },
  };
}
