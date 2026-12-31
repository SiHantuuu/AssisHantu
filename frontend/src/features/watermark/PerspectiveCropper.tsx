import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Check, RotateCw, ScanLine, X } from 'lucide-react';
import {
  clampNormalizedPoint,
  type CropAspectPreset,
  type QuadCorners,
} from '@/features/watermark/perspectiveCrop';
import { clearCanvasMemory, type DecodedImage } from '@/features/watermark/renderWatermark';

const CORNER_LABELS = [
  'Sudut kiri atas',
  'Sudut kanan atas',
  'Sudut kanan bawah',
  'Sudut kiri bawah',
] as const;

interface PerspectiveCropperProps {
  image: DecodedImage;
  initialCorners: QuadCorners;
  aspectPreset: CropAspectPreset;
  detectMessage?: string | null;
  onAspectPresetChange: (preset: CropAspectPreset) => void;
  onAutoDetect: () => void;
  onRotate90: () => void;
  onApply: (corners: QuadCorners) => void;
  onCancel: () => void;
  isApplying: boolean;
}

export function PerspectiveCropper({
  image,
  initialCorners,
  aspectPreset,
  detectMessage,
  onAspectPresetChange,
  onAutoDetect,
  onRotate90,
  onApply,
  onCancel,
  isApplying,
}: PerspectiveCropperProps) {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [corners, setCorners] = useState<QuadCorners>(initialCorners);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    setCorners(initialCorners);
  }, [initialCorners, image.width, image.height]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(image.source, 0, 0, image.width, image.height);
    return () => {
      clearCanvasMemory(canvas);
    };
  }, [image]);

  const updateCornerFromClientPos = (index: number, clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const next = clampNormalizedPoint({
      x: (clientX - rect.left) / rect.width,
      y: (clientY - rect.top) / rect.height,
    });

    setCorners((prev) => {
      const copy: QuadCorners = [prev[0], prev[1], prev[2], prev[3]];
      copy[index] = next;
      return copy;
    });
  };

  const handlePointerDown = (index: number, e: PointerEvent<SVGGElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setActiveIndex(index);
    e.currentTarget.setPointerCapture(e.pointerId);
    updateCornerFromClientPos(index, e.clientX, e.clientY);
  };

  const handlePointerMove = (index: number, e: PointerEvent<SVGGElement>) => {
    if (activeIndex !== index) return;
    e.preventDefault();
    updateCornerFromClientPos(index, e.clientX, e.clientY);
  };

  const handlePointerUp = (index: number, e: PointerEvent<SVGGElement>) => {
    if (activeIndex === index) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setActiveIndex(null);
    }
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<SVGGElement>) => {
    const step = e.shiftKey ? 0.04 : 0.01;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else return;

    e.preventDefault();
    setCorners((prev) => {
      const copy: QuadCorners = [prev[0], prev[1], prev[2], prev[3]];
      copy[index] = clampNormalizedPoint({
        x: copy[index].x + dx,
        y: copy[index].y + dy,
      });
      return copy;
    });
  };

  // Koordinat dalam sistem viewBox 0..1000 x 0..1000 (preserveAspectRatio="none")
  const pts = corners.map((p) => ({ x: p.x * 1000, y: p.y * 1000 }));
  const polygonPoints = pts.map((p) => `${p.x},${p.y}`).join(' ');
  const overlayMaskPath = `M0,0 H1000 V1000 H0 Z M${pts[0].x},${pts[0].y} L${pts[1].x},${pts[1].y} L${pts[2].x},${pts[2].y} L${pts[3].x},${pts[3].y} Z`;
  const handleRadius = Math.max(18, Math.round(1000 * 0.028));
  const hitRadius = Math.max(52, Math.round(1000 * 0.07));

  return (
    <div className="p-3 sm:p-4 space-y-3">
      <div className="space-y-1">
        <p className="text-sm font-semibold">Geser 4 titik ke pojok KTP</p>
        <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
          {detectMessage ??
            'Tarik setiap lingkaran biru ke sudut dokumen agar hasil menjadi lurus dan fokus ke KTP.'}
        </p>
      </div>

      <div className="flex justify-center rounded-lg bg-[#111111] border border-[#E9E9E7] dark:border-[#2F2F2F] overflow-hidden p-2">
        <div
          className="relative select-none touch-none max-w-full"
          style={{ aspectRatio: `${image.width} / ${image.height}` }}
        >
          <canvas
            ref={previewCanvasRef}
            aria-label="Foto asli untuk pemotongan KTP"
            className="block max-w-full max-h-[62vh] w-full h-full object-contain"
          />

          <svg
            ref={svgRef}
            viewBox="0 0 1000 1000"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full touch-none"
          >
            <path
              d={overlayMaskPath}
              fill="rgba(0, 0, 0, 0.56)"
              fillRule="evenodd"
              pointerEvents="none"
            />
            <polygon
              points={polygonPoints}
              fill="none"
              stroke="#60A5FA"
              strokeWidth="4"
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />

            {pts.map((p, index) => {
              const isActive = activeIndex === index;
              return (
                <g
                  key={CORNER_LABELS[index]}
                  role="slider"
                  tabIndex={0}
                  aria-label={`${CORNER_LABELS[index]} (${Math.round(corners[index].x * 100)}%, ${Math.round(corners[index].y * 100)}%)`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(corners[index].x * 100)}
                  onPointerDown={(e) => handlePointerDown(index, e)}
                  onPointerMove={(e) => handlePointerMove(index, e)}
                  onPointerUp={(e) => handlePointerUp(index, e)}
                  onPointerCancel={(e) => handlePointerUp(index, e)}
                  onKeyDown={(e) => handleKeyDown(index, e)}
                  className="cursor-grab active:cursor-grabbing focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2563EB]"
                >
                  <circle cx={p.x} cy={p.y} r={hitRadius} fill="transparent" />
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={isActive ? handleRadius * 1.25 : handleRadius}
                    fill={isActive ? '#2563EB' : '#FFFFFF'}
                    stroke="#2563EB"
                    strokeWidth="6"
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onAspectPresetChange('ktp')}
            aria-pressed={aspectPreset === 'ktp'}
            className={`min-h-[40px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              aspectPreset === 'ktp'
                ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:border-[#60A5FA] dark:bg-[#60A5FA]/15 dark:text-[#60A5FA]'
                : 'border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#252525] text-[#1F1F1F] dark:text-[#ECECEC]'
            }`}
          >
            Rasio KTP (1.59:1)
          </button>
          <button
            type="button"
            onClick={() => onAspectPresetChange('auto')}
            aria-pressed={aspectPreset === 'auto'}
            className={`min-h-[40px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              aspectPreset === 'auto'
                ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:border-[#60A5FA] dark:bg-[#60A5FA]/15 dark:text-[#60A5FA]'
                : 'border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#252525] text-[#1F1F1F] dark:text-[#ECECEC]'
            }`}
          >
            Sesuai area
          </button>
          <button
            type="button"
            onClick={onAutoDetect}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#2563EB]/40 dark:border-[#60A5FA]/40 bg-[#2563EB]/5 dark:bg-[#60A5FA]/10 px-3 py-1.5 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#2563EB]/10 transition-colors"
          >
            <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
            Deteksi Otomatis
          </button>
          <button
            type="button"
            onClick={onRotate90}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-3 py-1.5 text-xs font-medium text-[#1F1F1F] dark:text-[#ECECEC] hover:border-[#2563EB] dark:hover:border-[#60A5FA] transition-colors"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            Putar 90°
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isApplying}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-3.5 py-2 text-xs font-medium text-[#1F1F1F] dark:text-[#ECECEC] disabled:opacity-50 transition-colors"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Batal
          </button>
          <button
            type="button"
            onClick={() => onApply(corners)}
            disabled={isApplying}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] active:bg-[#1E40AF] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            {isApplying ? 'Merapikan...' : 'Terapkan Crop'}
          </button>
        </div>
      </div>
    </div>
  );
}
