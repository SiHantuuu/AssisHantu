export type WatermarkMode = 'tiled' | 'single';
export type WatermarkColor = 'white' | 'black' | 'red';

export interface WatermarkOptions {
  text: string;
  includeDate: boolean;
  mode: WatermarkMode;
  color: WatermarkColor;
  opacity: number; // 10 - 100
  fontScale: number; // 60 - 160 (%)
}

export interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  dispose: () => void;
}

const COLOR_MAP: Record<
  WatermarkColor,
  {
    fillRgb: string;
    strokeRgb: string;
    strokeAlphaMultiplier: number;
  }
> = {
  white: {
    fillRgb: '255, 255, 255',
    strokeRgb: '0, 0, 0',
    strokeAlphaMultiplier: 0.9,
  },
  black: {
    fillRgb: '17, 17, 17',
    strokeRgb: '255, 255, 255',
    strokeAlphaMultiplier: 0.9,
  },
  red: {
    fillRgb: '220, 38, 38',
    strokeRgb: '255, 255, 255',
    strokeAlphaMultiplier: 0.78,
  },
};

export function formatDateDDMMYYYY(date: Date = new Date()): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
}

export function buildWatermarkText(
  rawText: string,
  includeDate: boolean,
  dateStr: string = formatDateDDMMYYYY(),
): string {
  const trimmed = rawText.trim();
  if (!trimmed && !includeDate) return '';
  if (!trimmed) return dateStr;
  if (!includeDate) return trimmed;
  return `${trimmed} - ${dateStr}`;
}

export function slugifyText(input: string): string {
  const slug = input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug;
}

export function buildOutputFilename(
  rawText: string,
  dateStr: string = formatDateDDMMYYYY(),
): string {
  const slug = slugifyText(rawText.trim());
  if (slug) {
    return `ktp-watermark-${slug}-${dateStr}.jpg`;
  }
  return `ktp-watermark-${dateStr}.jpg`;
}

function loadImageWithObjectUrl(file: File): Promise<DecodedImage> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      URL.revokeObjectURL(objectUrl);
      if (!width || !height) {
        reject(new Error('Dimensi gambar tidak valid.'));
        return;
      }
      resolve({
        source: img,
        width,
        height,
        dispose: () => {
          img.src = '';
        },
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Gagal membaca file gambar.'));
    };
    img.src = objectUrl;
  });
}

export async function decodeImageFile(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: 'from-image',
      });
      if (bitmap.width > 0 && bitmap.height > 0) {
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          dispose: () => {
            bitmap.close();
          },
        };
      }
      bitmap.close();
    } catch {
      // Fallback ke elemen Image jika browser tidak mendukung opsi imageOrientation
    }
  }
  return loadImageWithObjectUrl(file);
}

export function renderWatermarkToCanvas(
  canvas: HTMLCanvasElement,
  image: DecodedImage,
  options: WatermarkOptions,
  dateStr: string = formatDateDDMMYYYY(),
): void {
  const { width, height } = image;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung rendering canvas 2D.');
  }

  // Isi latar putih agar gambar transparan (PNG/WebP) tetap bersih saat diekspor ke JPG
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image.source, 0, 0, width, height);
  ctx.restore();

  const label = buildWatermarkText(options.text, options.includeDate, dateStr);
  if (!label) {
    return;
  }

  const minDim = Math.min(width, height);
  const scaleFactor = Math.max(0.4, Math.min(2, options.fontScale / 100));
  const alpha = Math.max(0.05, Math.min(1, options.opacity / 100));
  const colorSpec = COLOR_MAP[options.color];

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  const fontFamily =
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

  if (options.mode === 'single') {
    let fontSize = Math.max(16, Math.round(minDim * 0.075 * scaleFactor));
    ctx.font = `700 ${fontSize}px ${fontFamily}`;

    const maxWidth = width * 0.88;
    const measured = ctx.measureText(label).width;
    if (measured > maxWidth && measured > 0) {
      fontSize = Math.max(12, Math.floor((fontSize * maxWidth) / measured));
      ctx.font = `700 ${fontSize}px ${fontFamily}`;
    }

    ctx.lineWidth = Math.max(1.5, Math.round(fontSize * 0.09));
    ctx.strokeStyle = `rgba(${colorSpec.strokeRgb}, ${Math.min(0.88, alpha * colorSpec.strokeAlphaMultiplier)})`;
    ctx.fillStyle = `rgba(${colorSpec.fillRgb}, ${alpha})`;

    const cx = width / 2;
    const cy = height / 2;
    ctx.strokeText(label, cx, cy);
    ctx.fillText(label, cx, cy);
  } else {
    const fontSize = Math.max(14, Math.round(minDim * 0.052 * scaleFactor));
    ctx.font = `700 ${fontSize}px ${fontFamily}`;

    const textWidth = ctx.measureText(label).width;
    const stepX = Math.max(textWidth + fontSize * 1.4, fontSize * 6);
    const stepY = Math.max(fontSize * 3.1, minDim * 0.14);

    ctx.lineWidth = Math.max(1.25, Math.round(fontSize * 0.08));
    ctx.strokeStyle = `rgba(${colorSpec.strokeRgb}, ${Math.min(0.85, alpha * colorSpec.strokeAlphaMultiplier)})`;
    ctx.fillStyle = `rgba(${colorSpec.fillRgb}, ${alpha})`;

    const angleRad = (-28 * Math.PI) / 180;
    const diag = Math.hypot(width, height);
    const halfSpan = diag / 2 + stepX;

    ctx.translate(width / 2, height / 2);
    ctx.rotate(angleRad);

    let rowIndex = 0;
    for (let y = -halfSpan; y <= halfSpan; y += stepY) {
      const rowOffset = rowIndex % 2 === 1 ? stepX / 2 : 0;
      for (let x = -halfSpan - rowOffset; x <= halfSpan; x += stepX) {
        ctx.strokeText(label, x, y);
        ctx.fillText(label, x, y);
      }
      rowIndex += 1;
    }
  }

  ctx.restore();
}

export function clearCanvasMemory(canvas: HTMLCanvasElement | null): void {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  canvas.width = 0;
  canvas.height = 0;
}

export function canvasToJpegBlob(
  canvas: HTMLCanvasElement,
  quality: number = 0.92,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Gagal membuat file JPG dari canvas.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality,
    );
  });
}
