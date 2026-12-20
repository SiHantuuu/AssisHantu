import ipaddress
import re
import socket
import uuid
from io import BytesIO
from pathlib import Path
from urllib.parse import urlparse

from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError

ALLOWED_IMAGE_MIME = {"image/jpeg", "image/png", "image/webp"}
SAFE_UPLOAD_URL_RE = re.compile(r"^/(?:api/v1/)?uploads/(?:u\d+/)?[A-Za-z0-9._-]+$")
STOCK_SYMBOL_RE = re.compile(r"^[A-Z0-9^.=_-]{1,20}$")

WEB_PUSH_HOST_SUFFIXES: tuple[str, ...] = (
    "fcm.googleapis.com",
    "android.googleapis.com",
    "updates.push.services.mozilla.com",
    "push.services.mozilla.com",
    "web.push.apple.com",
    "push.apple.com",
    "notify.windows.com",
    "push.samsungosp.com",
    "push.opera.com",
)


def _is_forbidden_ip(ip_str: str) -> bool:
    ip = ipaddress.ip_address(ip_str)
    return (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def validate_outbound_https_url(
    url: str,
    *,
    allowed_host_suffixes: tuple[str, ...] | None = None,
    field_label: str = "URL",
) -> str:
    """Validate an outbound HTTPS URL against SSRF (no non-HTTPS, no private/loopback IPs)."""
    cleaned = (url or "").strip()
    parsed = urlparse(cleaned)

    if parsed.scheme.lower() != "https":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{field_label} wajib menggunakan protokol HTTPS",
        )
    if parsed.username is not None or parsed.password is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{field_label} tidak boleh mengandung kredensial",
        )
    hostname = (parsed.hostname or "").strip().lower().rstrip(".")
    if not hostname or hostname in {"localhost", "ip6-localhost", "ip6-loopback"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Host {field_label} tidak diizinkan",
        )

    if allowed_host_suffixes:
        matched = any(
            hostname == suf or hostname.endswith(f".{suf}")
            for suf in allowed_host_suffixes
        )
        if not matched:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Domain {field_label} tidak termasuk daftar penyedia yang diizinkan",
            )

    # Direct IP literal check
    try:
        if _is_forbidden_ip(hostname):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Alamat IP privat tidak diizinkan untuk {field_label}",
            )
    except ValueError:
        # Hostname, resolve DNS and ensure every resolved address is public
        try:
            infos = socket.getaddrinfo(hostname, parsed.port or 443, type=socket.SOCK_STREAM)
        except socket.gaierror as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Host {field_label} tidak dapat ditemukan",
            ) from exc

        if not infos:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Host {field_label} tidak valid",
            )
        for info in infos:
            ip_str = str(info[4][0])
            if _is_forbidden_ip(ip_str):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Host {field_label} mengarah ke jaringan internal yang dilarang",
                )

    return cleaned


def validate_safe_external_href(url: str | None) -> str | None:
    """Allow only http:// or https:// URLs for user-provided links (prevents javascript:/data: XSS)."""
    if url is None:
        return None
    cleaned = str(url).strip()
    if not cleaned:
        return None
    lower = cleaned.lower()
    if lower.startswith(("javascript:", "data:", "vbscript:", "file:")):
        raise ValueError("Skema URL tidak diizinkan")
    if not lower.startswith(("http://", "https://")):
        cleaned = f"https://{cleaned}"
    parsed = urlparse(cleaned)
    if parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc:
        raise ValueError("Format URL tidak valid")
    return cleaned


def validate_safe_upload_url(url: str | None) -> str | None:
    """Allow only safe internal upload paths for receipt_image_url / screenshot_url."""
    if url is None:
        return None
    cleaned = str(url).strip()
    if not cleaned:
        return None
    if ".." in cleaned or not SAFE_UPLOAD_URL_RE.fullmatch(cleaned):
        raise ValueError("Path file upload tidak valid")
    return cleaned


def validate_stock_symbol(symbol: str) -> str:
    cleaned = (symbol or "").strip().upper()
    if not STOCK_SYMBOL_RE.fullmatch(cleaned):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Simbol saham tidak valid",
        )
    return cleaned


async def read_upload_bounded(file: UploadFile, max_bytes: int, chunk_size: int = 256 * 1024) -> bytes:
    """Read an UploadFile in chunks and abort immediately if size exceeds max_bytes."""
    buf = bytearray()
    while True:
        chunk = await file.read(chunk_size)
        if not chunk:
            break
        buf.extend(chunk)
        if len(buf) > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Ukuran file maksimal {max_bytes // (1024 * 1024)} MB",
            )
    return bytes(buf)


async def read_and_sanitize_image_upload(
    file: UploadFile,
    max_bytes: int = 10 * 1024 * 1024,
) -> tuple[bytes, str, str]:
    """Validate uploaded image bytes via Pillow and re-encode cleanly (strips EXIF/polyglot data)."""
    if file.content_type and file.content_type not in ALLOWED_IMAGE_MIME:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Format gambar harus JPEG, PNG, atau WebP",
        )

    raw = await read_upload_bounded(file, max_bytes=max_bytes)
    if not raw:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File gambar kosong",
        )

    try:
        with Image.open(BytesIO(raw)) as probe:
            probe.verify()
        with Image.open(BytesIO(raw)) as img:
            fmt = (img.format or "").upper()
            if fmt not in {"JPEG", "PNG", "WEBP"}:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Konten file bukan gambar JPEG, PNG, atau WebP yang valid",
                )
            width, height = img.size
            if width * height > 25_000_000:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Resolusi gambar terlalu besar",
                )
            normalized = ImageOps.exif_transpose(img)
            out = BytesIO()
            if fmt == "PNG":
                normalized.convert("RGBA").save(out, format="PNG", optimize=True)
                return out.getvalue(), ".png", "image/png"
            if fmt == "WEBP":
                normalized.convert("RGB").save(out, format="WEBP", quality=88)
                return out.getvalue(), ".webp", "image/webp"
            normalized.convert("RGB").save(out, format="JPEG", quality=88, optimize=True)
            return out.getvalue(), ".jpg", "image/jpeg"
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File gambar rusak atau format tidak valid",
        ) from exc


def save_user_upload(
    upload_dir: str,
    user_id: int,
    prefix: str,
    image_bytes: bytes,
    ext: str,
) -> str:
    """Persist sanitized image into a per-user subdirectory and return authenticated API URL."""
    base = Path(upload_dir)
    user_dir = base / f"u{user_id}"
    user_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{prefix}{uuid.uuid4().hex}{ext}"
    (user_dir / filename).write_bytes(image_bytes)
    return f"/api/v1/uploads/u{user_id}/{filename}"
