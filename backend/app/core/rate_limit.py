import threading
import time
from collections import defaultdict, deque
from typing import Deque, Dict, Optional
from fastapi import HTTPException, Request, status
from backend.app.config import settings


class SlidingWindowRateLimiter:
    """
    Thread-safe sliding-window rate limiter enforcing a maximum number of
    authentication attempts per minute per client IP and per account identifier.
    """

    def __init__(self, max_attempts: int = 5, window_seconds: int = 60):
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self._buckets: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _prune(self, bucket: Deque[float], now: float) -> None:
        cutoff = now - self.window_seconds
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()

    def check_and_record(
        self,
        key: str,
        max_attempts: Optional[int] = None,
        window_seconds: Optional[int] = None,
        detail: str = "Too many authentication attempts. Please wait a minute before trying again.",
    ) -> int:
        """
        Records an attempt for `key`. Raises HTTP 429 with `detail` if limit exceeded.
        Returns remaining attempts.
        """
        limit = max_attempts if max_attempts is not None else self.max_attempts
        win = window_seconds if window_seconds is not None else self.window_seconds
        now = time.monotonic()

        with self._lock:
            bucket = self._buckets[key]
            cutoff = now - win
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= limit:
                retry_after = max(1, int(win - (now - bucket[0])) + 1)
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=detail,
                    headers={"Retry-After": str(retry_after)}
                )

            bucket.append(now)
            return max(0, limit - len(bucket))

    def clear(self) -> None:
        with self._lock:
            self._buckets.clear()


auth_rate_limiter = SlidingWindowRateLimiter(
    max_attempts=settings.LOGIN_RATE_LIMIT_ATTEMPTS,
    window_seconds=settings.LOGIN_RATE_LIMIT_WINDOW_SECONDS,
)


def extract_client_ip(request: Optional[Request]) -> str:
    if not request:
        return "unknown"
    forwarded = request.headers.get("x-forwarded-for") if settings.TRUST_PROXY_HEADERS else None
    if forwarded:
        return forwarded.split(",")[-1].strip()  # the last one is added by the proxy, the others by the caller
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def enforce_login_rate_limit(request: Optional[Request], identifier: str, scope: str = "login") -> None:
    """Enforces 5 attempts/minute per IP AND 5 attempts/minute per normalized identifier."""
    ip = extract_client_ip(request)
    norm_id = (identifier or "").strip().lower()
    auth_rate_limiter.check_and_record(f"{scope}:ip:{ip}")
    if norm_id:
        auth_rate_limiter.check_and_record(f"{scope}:id:{norm_id}")
