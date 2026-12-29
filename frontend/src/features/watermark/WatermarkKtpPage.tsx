import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  Camera,
  ChevronDown,
  Crop,
  Download,
  ImagePlus,
  RotateCcw,
  RotateCw,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { ToggleSwitch } from '@/components/FormControls';
import { PerspectiveCropper } from '@/features/watermark/PerspectiveCropper';
import { detectDocumentCorners } from '@/features/watermark/autoDetectKtp';
import {
  DEFAULT_CORNERS,
  rotateDecodedImage90,
  warpPerspectiveFromImage,
  type CropAspectPreset,
  type QuadCorners,
} from '@/features/watermark/perspectiveCrop';
import {
  buildOutputFilename,
  buildWatermarkText,
  canvasToJpegBlob,
  clearCanvasMemory,
  decodeImageFile,
  formatDateDDMMYYYY,
  renderWatermarkToCanvas,
  type DecodedImage,
  type WatermarkColor,
  type WatermarkMode,
} from '@/features/watermark/renderWatermark';

const COLOR_OPTIONS: Array<{
  id: WatermarkColor;
  label: string;
  swatchClass: string;
}> = [
  { id: 'white', label: 'Putih', swatchClass: 'bg-white border border-[#D4D4D0]' },
  { id: 'black', label: 'Hitam', swatchClass: 'bg-[#111111] border border-[#404040]' },
  { id: 'red', label: 'Merah', swatchClass: 'bg-[#DC2626] border border-[#B91C1C]' },
];

const MODE_OPTIONS: Array<{ id: WatermarkMode; label: string }> = [
  { id: 'tiled', label: 'Berulang diagonal' },
  { id: 'single', label: 'Satu teks di tengah' },
];

export function WatermarkKtpPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const originalRef = useRef<DecodedImage | null>(null);
  const croppedRef = useRef<DecodedImage | null>(null);

  const [imageMeta, setImageMeta] = useState<{
    name: string;
    width: number;
    height: number;
  } | null>(null);
  const [renderVersion, setRenderVersion] = useState(0);
  const [isCropping, setIsCropping] = useState(false);
  const [isCropped, setIsCropped] = useState(false);
  const [isApplyingCrop, setIsApplyingCrop] = useState(false);
  const [cropCorners, setCropCorners] = useState<QuadCorners>(DEFAULT_CORNERS);
  const [hasAutoDetectedOnce, setHasAutoDetectedOnce] = useState(false);
  const [detectMessage, setDetectMessage] = useState<string | null>(null);
  const [cropAspectPreset, setCropAspectPreset] = useState<CropAspectPreset>('ktp');
  const [text, setText] = useState('');
  const [includeDate, setIncludeDate] = useState(true);
  const [mode, setMode] = useState<WatermarkMode>('tiled');
  const [color, setColor] = useState<WatermarkColor>('white');
  const [opacity, setOpacity] = useState(40);
  const [fontScale, setFontScale] = useState(100);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const [isDragging, setIsDragging] = useState(false);
  const [isDecoding, setIsDecoding] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const todayStr = useMemo(() => formatDateDDMMYYYY(), []);
  const previewLabel = useMemo(
    () => buildWatermarkText(text, includeDate, todayStr),
    [text, includeDate, todayStr],
  );
  const outputFilename = useMemo(
    () => buildOutputFilename(text, todayStr),
    [text, todayStr],
  );

  // Bersihkan seluruh resource gambar & canvas dari memori saat halaman ditutup
  useEffect(() => {
    const canvas = canvasRef.current;
    return () => {
      if (croppedRef.current) {
        croppedRef.current.dispose();
        croppedRef.current = null;
      }
      if (originalRef.current) {
        originalRef.current.dispose();
        originalRef.current = null;
      }
      clearCanvasMemory(canvas);
    };
  }, []);

  // Live preview setiap kali gambar atau opsi berubah
  useEffect(() => {
    if (isCropping) return;
    const activeImage = croppedRef.current ?? originalRef.current;
    const canvas = canvasRef.current;
    if (!activeImage || !canvas || !imageMeta) return;

    const frameId = window.requestAnimationFrame(() => {
      try {
        renderWatermarkToCanvas(
          canvas,
          activeImage,
          { text, includeDate, mode, color, opacity, fontScale },
          todayStr,
        );
        setErrorMessage(null);
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Gagal merender watermark pada gambar ini.',
        );
      }
    });

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [imageMeta, renderVersion, isCropping, text, includeDate, mode, color, opacity, fontScale, todayStr]);

  const handleFileSelected = async (file: File | null | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMessage('File harus berupa gambar (JPG, PNG, WebP, atau HEIC yang didukung browser).');
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);
    setIsDecoding(true);

    try {
      const nextDecoded = await decodeImageFile(file);
      if (croppedRef.current) {
        croppedRef.current.dispose();
        croppedRef.current = null;
      }
      if (originalRef.current) {
        originalRef.current.dispose();
      }
      originalRef.current = nextDecoded;
      setIsCropped(false);
      setIsCropping(false);
      setCropCorners(DEFAULT_CORNERS);
      setHasAutoDetectedOnce(false);
      setDetectMessage(null);
      setImageMeta({
        name: file.name,
        width: nextDecoded.width,
        height: nextDecoded.height,
      });
      setRenderVersion((v) => v + 1);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Foto gagal dimuat. Coba pilih foto lain.',
      );
    } finally {
      setIsDecoding(false);
    }
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    void handleFileSelected(file);
    // Kosongkan value agar user bisa memilih ulang file yang sama jika diperlukan
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    void handleFileSelected(file);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDragging(false);
  };

  const handleReset = () => {
    if (croppedRef.current) {
      croppedRef.current.dispose();
      croppedRef.current = null;
    }
    if (originalRef.current) {
      originalRef.current.dispose();
      originalRef.current = null;
    }
    clearCanvasMemory(canvasRef.current);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    setImageMeta(null);
    setIsCropping(false);
    setIsCropped(false);
    setCropCorners(DEFAULT_CORNERS);
    setHasAutoDetectedOnce(false);
    setDetectMessage(null);
    setText('');
    setErrorMessage(null);
    setStatusMessage('Foto dan preview telah dihapus dari memori.');
  };

  const runAutoDetect = (source: DecodedImage) => {
    const detected = detectDocumentCorners(source);
    if (detected) {
      setCropCorners(detected);
      setDetectMessage('Tepi KTP terdeteksi otomatis. Anda masih bisa menyesuaikan 4 titiknya.');
    } else {
      setCropCorners(DEFAULT_CORNERS);
      setDetectMessage(
        'Tepi KTP belum terdeteksi otomatis (coba background yang lebih kontras). Geser 4 titik secara manual.',
      );
    }
    setHasAutoDetectedOnce(true);
  };

  const handleOpenCrop = () => {
    const orig = originalRef.current;
    if (!orig) return;
    if (!hasAutoDetectedOnce && !isCropped) {
      runAutoDetect(orig);
    }
    setIsCropping(true);
  };

  const handleRotateOriginal = () => {
    const orig = originalRef.current;
    if (!orig || !imageMeta) return;
    try {
      const rotated = rotateDecodedImage90(orig);
      orig.dispose();
      originalRef.current = rotated;
      if (croppedRef.current) {
        croppedRef.current.dispose();
        croppedRef.current = null;
      }
      setIsCropped(false);
      setCropCorners(DEFAULT_CORNERS);
      setHasAutoDetectedOnce(false);
      setDetectMessage(null);
      setImageMeta({
        name: imageMeta.name,
        width: rotated.width,
        height: rotated.height,
      });
      setRenderVersion((v) => v + 1);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal memutar foto.',
      );
    }
  };

  const handleApplyCrop = (corners: QuadCorners) => {
    const orig = originalRef.current;
    if (!orig || !imageMeta) return;
    setIsApplyingCrop(true);
    setErrorMessage(null);
    setStatusMessage(null);

    window.setTimeout(() => {
      try {
        const warped = warpPerspectiveFromImage(orig, corners, cropAspectPreset);
        if (croppedRef.current) {
          croppedRef.current.dispose();
        }
        croppedRef.current = warped;
        setCropCorners(corners);
        setIsCropped(true);
        setIsCropping(false);
        setImageMeta({
          name: imageMeta.name,
          width: warped.width,
          height: warped.height,
        });
        setRenderVersion((v) => v + 1);
        setStatusMessage('Foto berhasil dirapikan ke fokus KTP.');
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Gagal memotong foto. Pastikan keempat sudut tidak saling menyilang.',
        );
      } finally {
        setIsApplyingCrop(false);
      }
    }, 16);
  };

  const handleRestoreOriginal = () => {
    const orig = originalRef.current;
    if (!orig || !imageMeta) return;
    if (croppedRef.current) {
      croppedRef.current.dispose();
      croppedRef.current = null;
    }
    setIsCropped(false);
    setImageMeta({
      name: imageMeta.name,
      width: orig.width,
      height: orig.height,
    });
    setRenderVersion((v) => v + 1);
    setStatusMessage('Foto dikembalikan ke ukuran asli.');
  };

  const handleDownload = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !imageMeta) return;

    setErrorMessage(null);
    setStatusMessage(null);
    setIsExporting(true);

    try {
      const blob = await canvasToJpegBlob(canvas, 0.92);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = outputFilename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1500);
      setStatusMessage(`Berhasil mengunduh ${outputFilename}`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal menyiapkan file JPG untuk diunduh.',
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6 animate-ios-view">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">Watermark KTP</h1>
            <p className="text-sm text-[#5C5C57] dark:text-[#9B9B97]">
              Tambahkan teks tujuan verifikasi dan tanggal ke foto dokumen sebelum dibagikan.
            </p>
          </div>
          {imageMeta && (
            <button
              type="button"
              onClick={handleReset}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#202020] hover:border-rose-500/50 px-3.5 py-2 text-sm font-medium text-[#1F1F1F] dark:text-[#ECECEC] hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reset / Hapus
            </button>
          )}
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-600/25 dark:border-emerald-400/25 bg-emerald-50/70 dark:bg-emerald-950/20 px-3.5 py-2.5 text-xs text-emerald-900 dark:text-emerald-200">
          <ShieldCheck
            className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700 dark:text-emerald-400"
            aria-hidden="true"
          />
          <p>
            Diproses 100% di browser. Foto tidak di-upload atau disimpan di server mana pun.
          </p>
        </div>
      </header>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-600/30 dark:border-rose-400/30 bg-rose-50 dark:bg-rose-950/25 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
        >
          {errorMessage}
        </div>
      )}

      {statusMessage && !errorMessage && (
        <p
          role="status"
          className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#202020] px-4 py-2.5 text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]"
        >
          {statusMessage}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
        <section aria-label="Area foto dan preview" className="space-y-3 min-w-0">
          <input
            ref={fileInputRef}
            id="watermark-ktp-file"
            type="file"
            accept="image/*"
            onChange={handleInputChange}
            className="sr-only"
          />
          <input
            ref={cameraInputRef}
            id="watermark-ktp-camera"
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleInputChange}
            className="sr-only"
          />

          <div
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            className={`rounded-xl border transition-colors ${
              isDragging
                ? 'border-[#2563EB] bg-[#2563EB]/5 dark:border-[#60A5FA] dark:bg-[#60A5FA]/10'
                : imageMeta
                  ? 'border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#202020]'
                  : 'border-dashed border-[#D4D4D0] dark:border-[#404040] bg-[#F7F7F5] dark:bg-[#202020]'
            } overflow-hidden`}
          >
            {isDecoding && (
              <div className="flex flex-col items-center justify-center gap-3 px-6 py-20 text-center">
                <div
                  aria-hidden="true"
                  className="h-8 w-8 rounded-full border-2 border-[#D4D4D0] dark:border-[#404040] border-t-[#2563EB] dark:border-t-[#60A5FA] animate-spin"
                />
                <p className="text-sm font-medium">Memuat foto di memori browser...</p>
              </div>
            )}

            {!isDecoding && !imageMeta && (
              <div className="flex flex-col items-center justify-center gap-4 px-6 py-14 sm:py-20 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#252525]">
                  <ImagePlus
                    className="h-6 w-6 text-[#5C5C57] dark:text-[#9B9B97]"
                    aria-hidden="true"
                  />
                </span>
                <div className="space-y-1 max-w-sm">
                  <p className="text-sm font-semibold">Pilih atau seret foto KTP ke sini</p>
                  <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                    Mendukung foto galeri, kamera HP, dan drag &amp; drop di desktop. Orientasi foto
                    kamera otomatis disesuaikan.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] active:bg-[#1E40AF] px-4 py-2 text-sm font-medium text-white transition-colors"
                  >
                    <ImagePlus className="h-4 w-4" aria-hidden="true" />
                    Pilih Foto
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="min-h-[44px] sm:hidden inline-flex items-center gap-2 rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-4 py-2 text-sm font-medium text-[#1F1F1F] dark:text-[#ECECEC] transition-colors"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    Ambil Foto
                  </button>
                </div>
              </div>
            )}

            {imageMeta && !isDecoding && isCropping && originalRef.current && (
              <PerspectiveCropper
                image={originalRef.current}
                initialCorners={cropCorners}
                aspectPreset={cropAspectPreset}
                detectMessage={detectMessage}
                onAspectPresetChange={setCropAspectPreset}
                onAutoDetect={() => {
                  if (originalRef.current) runAutoDetect(originalRef.current);
                }}
                onRotate90={handleRotateOriginal}
                onApply={handleApplyCrop}
                onCancel={() => setIsCropping(false)}
                isApplying={isApplyingCrop}
              />
            )}

            <div className={imageMeta && !isDecoding && !isCropping ? 'p-3 sm:p-4 space-y-3' : 'hidden'}>
              <div className="flex items-center justify-center rounded-lg bg-[#FFFFFF] dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#2F2F2F] overflow-hidden">
                <canvas
                  ref={canvasRef}
                  aria-label="Preview foto KTP dengan watermark"
                  className="block max-w-full max-h-[68vh] w-auto h-auto"
                />
              </div>

              {imageMeta && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C5C57] dark:text-[#9B9B97]">
                  <p className="truncate max-w-full tabular-nums">
                    {isCropped ? 'Hasil crop' : 'Resolusi asli'}:{' '}
                    <span className="font-medium text-[#1F1F1F] dark:text-[#ECECEC]">
                      {imageMeta.width} x {imageMeta.height} px
                    </span>
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleOpenCrop}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#2563EB]/40 dark:border-[#60A5FA]/40 bg-[#2563EB]/5 dark:bg-[#60A5FA]/10 px-3 py-1.5 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#2563EB]/10 transition-colors"
                    >
                      <Crop className="h-3.5 w-3.5" aria-hidden="true" />
                      {isCropped ? 'Edit Crop KTP' : 'Potong / Scan KTP'}
                    </button>
                    <button
                      type="button"
                      onClick={handleRotateOriginal}
                      aria-label="Putar foto 90 derajat"
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-3 py-1.5 text-xs font-medium text-[#1F1F1F] dark:text-[#ECECEC] hover:border-[#2563EB] dark:hover:border-[#60A5FA] transition-colors"
                    >
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Putar
                    </button>
                    {isCropped && (
                      <button
                        type="button"
                        onClick={handleRestoreOriginal}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-3 py-1.5 text-xs font-medium text-[#1F1F1F] dark:text-[#ECECEC] hover:border-[#2563EB] dark:hover:border-[#60A5FA] transition-colors"
                      >
                        Asli
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-3 py-1.5 text-xs font-medium text-[#1F1F1F] dark:text-[#ECECEC] hover:border-[#2563EB] dark:hover:border-[#60A5FA] transition-colors"
                    >
                      Ganti Foto
                    </button>
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="min-h-[38px] sm:hidden inline-flex items-center gap-1.5 rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-3 py-1.5 text-xs font-medium text-[#1F1F1F] dark:text-[#ECECEC] transition-colors"
                    >
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      Kamera
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        <section
          aria-label="Pengaturan watermark"
          className="rounded-xl border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FFFFFF] dark:bg-[#202020] p-4 sm:p-5 space-y-5"
        >
          <div className="space-y-1.5">
            <label htmlFor="watermark-text-input" className="block text-sm font-semibold">
              Teks Watermark
            </label>
            <input
              id="watermark-text-input"
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Verifikasi Daftar PT ABC"
              maxLength={120}
              className="w-full min-h-[44px] rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] px-3 py-2 text-sm focus:border-[#2563EB] dark:focus:border-[#60A5FA] transition-colors"
            />
            {previewLabel && (
              <p className="text-xs text-[#5C5C57] dark:text-[#9B9B97] truncate">
                Hasil teks: <span className="font-medium text-[#1F1F1F] dark:text-[#ECECEC]">{previewLabel}</span>
              </p>
            )}
          </div>

          <div className="border-t border-[#E9E9E7] dark:border-[#2F2F2F] pt-3">
            <ToggleSwitch
              checked={includeDate}
              onChange={setIncludeDate}
              label="Tambahkan tanggal otomatis"
              description={`Format ${todayStr}`}
            />
          </div>

          <div className="border-t border-[#E9E9E7] dark:border-[#2F2F2F] pt-3">
            <button
              type="button"
              onClick={() => setAdvancedOpen((prev) => !prev)}
              aria-expanded={advancedOpen}
              className="w-full min-h-[44px] flex items-center justify-between gap-2 rounded-lg text-sm font-semibold text-[#1F1F1F] dark:text-[#ECECEC]"
            >
              <span className="inline-flex items-center gap-2">
                <SlidersHorizontal
                  className="h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97]"
                  aria-hidden="true"
                />
                Opsi tampilan
              </span>
              <ChevronDown
                aria-hidden="true"
                className={`h-4 w-4 text-[#5C5C57] dark:text-[#9B9B97] transition-transform ${
                  advancedOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {advancedOpen && (
              <div className="pt-3 space-y-4">
                <fieldset className="space-y-2">
                  <legend className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                    Mode
                  </legend>
                  <div className="grid grid-cols-1 gap-2">
                    {MODE_OPTIONS.map((opt) => {
                      const active = mode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setMode(opt.id)}
                          aria-pressed={active}
                          className={`min-h-[42px] rounded-lg border px-3 py-2 text-left text-sm font-medium transition-colors ${
                            active
                              ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:border-[#60A5FA] dark:bg-[#60A5FA]/15 dark:text-[#60A5FA]'
                              : 'border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] text-[#1F1F1F] dark:text-[#ECECEC] hover:border-[#D4D4D0] dark:hover:border-[#404040]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <fieldset className="space-y-2">
                  <legend className="text-xs font-medium text-[#5C5C57] dark:text-[#9B9B97]">
                    Warna teks
                  </legend>
                  <div className="grid grid-cols-3 gap-2">
                    {COLOR_OPTIONS.map((opt) => {
                      const active = color === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setColor(opt.id)}
                          aria-pressed={active}
                          className={`min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:border-[#60A5FA] dark:bg-[#60A5FA]/15 dark:text-[#60A5FA]'
                              : 'border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] text-[#1F1F1F] dark:text-[#ECECEC] hover:border-[#D4D4D0] dark:hover:border-[#404040]'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`h-3.5 w-3.5 rounded-full shrink-0 ${opt.swatchClass}`}
                          />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label
                      htmlFor="watermark-opacity"
                      className="font-medium text-[#5C5C57] dark:text-[#9B9B97]"
                    >
                      Opacity
                    </label>
                    <span className="font-semibold tabular-nums">{opacity}%</span>
                  </div>
                  <input
                    id="watermark-opacity"
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={opacity}
                    onChange={(e) => setOpacity(Number(e.target.value))}
                    className="w-full accent-[#2563EB] min-h-[32px]"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label
                      htmlFor="watermark-font-scale"
                      className="font-medium text-[#5C5C57] dark:text-[#9B9B97]"
                    >
                      Ukuran font
                    </label>
                    <span className="font-semibold tabular-nums">{fontScale}%</span>
                  </div>
                  <input
                    id="watermark-font-scale"
                    type="range"
                    min={60}
                    max={160}
                    step={5}
                    value={fontScale}
                    onChange={(e) => setFontScale(Number(e.target.value))}
                    className="w-full accent-[#2563EB] min-h-[32px]"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-[#E9E9E7] dark:border-[#2F2F2F] pt-4 space-y-2.5">
            <button
              type="button"
              disabled={!imageMeta || isDecoding || isExporting || isCropping}
              onClick={() => void handleDownload()}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] active:bg-[#1E40AF] disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-white transition-colors"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {isExporting ? 'Menyiapkan JPG...' : 'Download JPG'}
            </button>

            <button
              type="button"
              disabled={!imageMeta && !text}
              onClick={handleReset}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#D4D4D0] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#191919] hover:border-rose-500/50 disabled:opacity-50 px-4 py-2 text-sm font-medium text-[#1F1F1F] dark:text-[#ECECEC] hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reset / Hapus
            </button>

            {imageMeta && (
              <p className="text-[11px] text-[#5C5C57] dark:text-[#9B9B97] break-all">
                Nama file: <span className="font-medium">{outputFilename}</span>
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
