import { useAuthStore } from '@/stores/authStore';

const SAFE_UPLOAD_PATH_RE = /^\/(?:api\/v1\/)?uploads\/(?:u\d+\/)?[A-Za-z0-9._-]+$/;

/**
 * Validate external link URLs so dangerous protocols like javascript: or data: can never render in href.
 */
export function safeExternalHref(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
    return null;
  }
  const normalized =
    lower.startsWith('http://') || lower.startsWith('https://') ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Convert legacy `/uploads/...` or `/api/v1/uploads/...` into a safe authenticated API endpoint path.
 */
export function toPrivateUploadApiUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('..') || !SAFE_UPLOAD_PATH_RE.test(trimmed)) {
    return null;
  }
  if (trimmed.startsWith('/api/v1/uploads/')) {
    return trimmed;
  }
  if (trimmed.startsWith('/uploads/')) {
    return `/api/v1${trimmed}`;
  }
  return null;
}

/**
 * Fetch a private upload image using the Bearer token and return a temporary Blob object URL.
 */
export async function fetchPrivateUploadBlobUrl(rawUrl: string): Promise<string> {
  const apiUrl = toPrivateUploadApiUrl(rawUrl);
  if (!apiUrl) {
    throw new Error('URL foto tidak valid');
  }
  const token = useAuthStore.getState().token;
  const headers = new Headers();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(apiUrl, { headers });
  if (!res.ok) {
    throw new Error('Gagal memuat foto struk');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
