import threading
import time
from collections import deque

from fastapi import HTTPException, Request, status

_lock = threading.Lock()
_buckets: dict[str, deque[float]] = {}


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip() or "unknown"
    real_ip = request.headers.get("x-real-ip")
    if real_ip:
        return real_ip.strip()
    return request.client.host if request.client else "unknown"


def enforce_rate_limit(bucket_key: str, max_attempts: int, window_seconds: int) -> None:
    """Sliding-window rate limiter; raises HTTP 429 when attempts exceed max_attempts in window."""
    now = time.monotonic()
    cutoff = now - window_seconds
    with _lock:
        dq = _buckets.get(bucket_key)
        if dq is None:
            dq = deque()
            _buckets[bucket_key] = dq
        while dq and dq[0] <= cutoff:
            dq.popleft()
        if len(dq) >= max_attempts:
            retry_after = max(1, int(window_seconds - (now - dq[0])))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Terlalu banyak percobaan. Silakan coba lagi dalam {retry_after} detik.",
                headers={"Retry-After": str(retry_after)},
            )
        dq.append(now)


def check_rate_limit_only(bucket_key: str, max_attempts: int, window_seconds: int) -> None:
    """Check if bucket is currently locked out without recording a new attempt."""
    now = time.monotonic()
    cutoff = now - window_seconds
    with _lock:
        dq = _buckets.get(bucket_key)
        if not dq:
            return
        while dq and dq[0] <= cutoff:
            dq.popleft()
        if len(dq) >= max_attempts:
            retry_after = max(1, int(window_seconds - (now - dq[0])))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Terlalu banyak percobaan gagal. Coba lagi dalam {retry_after} detik.",
                headers={"Retry-After": str(retry_after)},
            )


def record_failure(bucket_key: str, window_seconds: int) -> None:
    now = time.monotonic()
    cutoff = now - window_seconds
    with _lock:
        dq = _buckets.setdefault(bucket_key, deque())
        while dq and dq[0] <= cutoff:
            dq.popleft()
        dq.append(now)


def reset_rate_limit(bucket_key: str) -> None:
    with _lock:
        _buckets.pop(bucket_key, None)
