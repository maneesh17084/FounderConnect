"""Small in-memory sliding-window rate limiter, keyed by client IP and bucket.

Enough for a single-instance demo and for each Vercel function instance; a
multi-instance production deployment would move the counters to Redis.
"""
import time
from collections import defaultdict, deque

from fastapi import Depends, HTTPException, Request

from . import config

_hits: dict[tuple[str, str], deque] = defaultdict(deque)


def client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    return fwd.split(",")[0].strip() or (request.client.host if request.client else "unknown")


def check(bucket: str, key: str, limit: int, window: float) -> None:
    now = time.monotonic()
    q = _hits[(bucket, key)]
    while q and now - q[0] > window:
        q.popleft()
    if len(q) >= limit:
        wait = int(window - (now - q[0])) + 1
        when = f"{wait} seconds" if wait < 90 else f"about {round(wait / 60)} minutes"
        raise HTTPException(429, f"Too many requests from this network. Please try again in {when}.",
                            headers={"Retry-After": str(wait)})
    q.append(now)


def limit(bucket: str, n: int, window: float):
    """FastAPI dependency: at most n calls per `window` seconds per client IP."""
    def dep(request: Request):
        if config.RATE_LIMITS:
            check(bucket, client_ip(request), n, window)
    return Depends(dep)
